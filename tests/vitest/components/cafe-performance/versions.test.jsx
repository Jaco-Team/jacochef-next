import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { act, cleanup, fireEvent, renderHook, renderWithProviders, screen, waitFor } from "../../render";
import { server } from "../../network";
import useApi from "@/src/hooks/useApi";
import useContestController from "@/components/bi/cafe_performance/contest/useContestController";
import ContestVersions from "@/components/bi/cafe_performance/contest/ContestVersions";
import { baseUrl, config, details, list, metadata, participant, points, sharedFilters, uiContest } from "./fixtures";

const full = { ...sharedFilters, point_list: [points[0]], date_end: "2026-12-31" };
const fullDates = { date_start: full.date_start, date_end: full.date_end };
const interval = { date_start: "2026-10-11", date_end: "2026-10-15" };
const first = {
  id: 11,
  version: 1,
  previous_version: 0,
  status: "approved",
  is_current: true,
  can_approve: false,
  rules_version: "v1",
  cutoff_at: "2027-01-02T09:00:00+04:00",
  created_at: "2027-01-02T09:00:01+04:00",
  created_by: 18,
  approved_at: "2027-01-02T09:00:02+04:00",
  approved_by: 19,
  changes: [],
};
const draft = {
  ...first,
  id: 19,
  version: 2,
  previous_version: 1,
  is_current: false,
  status: "draft",
  can_approve: true,
  approved_at: null,
  approved_by: null,
  reason: "Сверили часы",
  changes: [
    { field: "rank", employee_id: 7, employee_name: "Иванов", before: 2, after: 1 },
    { field: "participation_months", employee_id: 7, employee_name: "Иванов", before: "Сентябрь 2026 г. — отработано 167 ч", after: "Сентябрь 2026 г. — отработано 168 ч" },
    { field: "basis", employee_id: 8, employee_name: "Петров", before: null, after: null },
  ],
};
let requests;
let history;
let missing;
const calls = (method) => requests.filter((request) => request.method === method).map((request) => request.data);

beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-31T20:00:00Z"));
  requests = [];
  missing = null;
  history = { st: true, can_manage: true, versions: [first] };
  server.use(http.post(`${baseUrl}/:method`, async ({ request, params }) => {
    const form = new URLSearchParams(await request.text());
    const data = JSON.parse(form.get("data"));
    const method = params.method;
    requests.push({ method, data });
    const version = missing === method ? null : history.versions?.find((item) => item.id === data.version_id);
    const meta = metadata({
      nomination: data.nomination,
      requested_period: { date_start: data.date_start, date_end: data.date_end },
      points: [{ point_id: data.point_id ?? data.point_list?.[0]?.id }],
      ...(version ? { version } : {}),
    });
    let result = history;
    if (method === "get_contest") {
      const row = participant({ employee_name: version ? "Сотрудник версии" : "Текущий сотрудник" });
      result = list({ rows: [row], meta });
    }
    if (method === "get_contest_details") {
      result = details({
        meta,
        pagination: { total: 60, per_page: 50, page: data.page },
      });
    }
    return HttpResponse.json({ data: result });
  }));
});

afterEach(cleanup);

function setup(filters = full) {
  const input = {
    config,
    points,
    active: true,
    bootstrapped: true,
    filters,
    appliedFilters: filters,
  };
  return {
    ...renderHook((props) => {
      const { api_laravel } = useApi("cafe_performance");
      return useContestController({ ...props, api: api_laravel });
    }, { initialProps: input }),
    input,
  };
}

test("versions stay disabled for multiple cafes", async () => {
  const { result } = setup({ ...full, point_list: points });
  await waitFor(() => expect(result.current.data?.st).toBe(true));
  expect(result.current.versions).toBeNull();
  expect(calls("get_contest_versions")).toHaveLength(0);
});

test.each([
  ["2026-12-31T19:59:59Z", fullDates],
  ["2026-12-17T04:00:00Z", interval],
  ["2027-01-01T04:00:00Z", interval],
  ["2026-12-17T04:00:00Z", { date_start: "2026-12-17", date_end: "2026-12-17" }],
])("manual draft keeps its exact period on save and read, with no approval at %s", async (stamp, dates) => {
  vi.setSystemTime(new Date(stamp));
  history = { st: true, can_manage: true, versions: [], period: dates };
  const { result } = setup({ ...full, ...dates });
  const scope = { ...dates, point_id: 1, nomination: "kitchen_load" };
  await waitFor(() => expect(result.current.versions?.canCreate).toBe(true));
  expect(calls("get_contest_versions")).toEqual([scope]);
  expect(calls("save_contest_version")).toHaveLength(0);
  history.versions = [{ ...draft, version: 1, previous_version: 0 }];
  await act(async () => {
    const saved = result.current.versions.save("create", "");
    expect(await result.current.versions.save("create", "")).toBe(false);
    await saved;
  });
  expect(calls("save_contest_version")).toEqual([{ ...scope, action: "create", reason: "", previous_version: 0 }]);
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(draft.id));
  expect(result.current.versions.canApprove).toBe(false);
  expect(result.current.versions.save("approve")).toBe(false);
  act(() => { result.current.apply(); });
  await waitFor(() => expect(calls("get_contest")).toHaveLength(3));
  expect(calls("get_contest").at(-1)).toMatchObject({ ...dates, version_id: draft.id });
  await act(async () => { await result.current.openDetails(participant()); });
  expect(calls("get_contest_details").at(-1)).toMatchObject({ ...dates, version_id: draft.id });
});

test("changing only the period clears a saved selection and loads its own version numbers", async () => {
  history = { ...history, period: interval };
  const { result, rerender, input } = setup({ ...full, ...interval });
  await waitFor(() => expect(result.current.versions?.items).toHaveLength(1));
  act(() => result.current.versions.select(first.id));
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(first.id));
  const updated = { ...interval, date_end: "2026-10-16" };
  const filters = { ...input.filters, ...updated };
  rerender({ ...input, filters });
  expect(result.current.versions).toBeNull();
  history = { ...history, versions: [], period: updated };
  rerender({ ...input, filters, appliedFilters: filters });
  await waitFor(() => expect(result.current.versions?.canCreate).toBe(true));
  expect(result.current.versions.items).toHaveLength(0);
  expect(calls("get_contest_versions").at(-1)).toMatchObject(updated);
  expect(calls("get_contest").at(-1)).not.toHaveProperty("version_id");
  await waitFor(() => expect(result.current.data?.rows[0].employee_name).toBe("Текущий сотрудник"));
});

test.each([undefined, fullDates])("a missing or mismatched period disables saving outside the legacy full period", async (period) => {
  history = { ...history, period };
  const { result } = setup({ ...full, ...interval });
  await waitFor(() => expect(result.current.versions?.error).toMatch(/не подтвердил выбранный период/));
  expect(result.current.versions.canCreate).toBe(false);
  expect(result.current.versions.items).toHaveLength(0);
  expect(result.current.versions.save("create", "Ошибка")).toBe(false);
  expect(calls("save_contest_version")).toHaveLength(0);
});

test("saved version scopes the list, picker, detailed pages, dates and reset to live", async () => {
  const { result, rerender, input } = setup();
  await waitFor(() => expect(result.current.versions?.items).toHaveLength(1));
  expect(calls("get_contest_versions")).toEqual([{ ...fullDates, point_id: 1, nomination: "kitchen_load" }]);
  act(() => result.current.changeNomination("quality"));
  await waitFor(() => expect(result.current.versions).toBeNull());
  act(() => { result.current.apply(); });
  await waitFor(() => expect(result.current.versions?.items).toHaveLength(1));
  expect(calls("get_contest_versions").at(-1)).toEqual({ ...fullDates, point_id: 1, nomination: "quality" });
  act(() => result.current.versions.select("11"));
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(11));
  expect(result.current.participants.options[0].name).toBe("Сотрудник версии");
  act(() => result.current.changeEmployee(7));
  act(() => { result.current.apply(); });
  await waitFor(() => expect(calls("get_contest").at(-1)).toMatchObject({ employee_id: 7, version_id: 11 }));
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(11));
  await act(async () => { await result.current.openDetails(participant()); });
  await act(async () => { await result.current.changeDetailDate("2026-09-01"); });
  await act(async () => { await result.current.changeDetailPage(1, 50); });
  expect(calls("get_contest_details")).toHaveLength(3);
  expect(calls("get_contest_details").every((call) => call.version_id === 11)).toBe(true);
  expect(calls("get_contest_details").at(-1)).toMatchObject({ date: "2026-09-01", page: 2 });
  act(() => result.current.versions.select("live"));
  expect(result.current.detail.open).toBe(false);
  await waitFor(() => expect(result.current.data?.rows[0].employee_name).toBe("Текущий сотрудник"));
  expect(calls("get_contest").at(-1)).not.toHaveProperty("version_id");
  expect(result.current.participants.options[0].name).toBe("Текущий сотрудник");
  rerender({ ...input, config: { ...config, can_view: false } });
  expect(result.current.versions).toBeNull();
  expect(result.current.data).toBeNull();
});

test("a saved period remains isolated when a filtered employee, picker or retry causes fresh reads", async () => {
  history = { ...history, period: interval, versions: [] };
  const { result } = setup({ ...full, ...interval });
  await waitFor(() => expect(result.current.versions?.canCreate).toBe(true));
  act(() => result.current.changeEmployee(7));
  act(() => { result.current.apply(); });
  await waitFor(() => expect(result.current.versions?.canCreate).toBe(true));
  await waitFor(() => expect(calls("get_contest").at(-1)?.employee_id).toBe(7));
  history.versions = [{ ...draft, version: 1, previous_version: 0, can_approve: false }];
  await act(async () => { await result.current.versions.save("create", ""); });
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(draft.id));
  expect(result.current.applied.employee_id).toBeNull();
  expect(calls("save_contest_version")[0]).not.toHaveProperty("employee_id");
  expect(result.current.participants.options[0].name).toBe("Сотрудник версии");
  act(() => result.current.changeEmployee(7));
  act(() => { result.current.apply(); });
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(draft.id));
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(draft.id));
  await act(async () => { await result.current.loadParticipants(); });
  expect(calls("get_contest").at(-1)).toMatchObject({ ...interval, version_id: draft.id, sort_by: "employee_name" });
  expect(result.current.participants.options[0].name).toBe("Сотрудник версии");
  expect(calls("get_contest").slice(-4).every((query) => query.version_id === draft.id)).toBe(true);
});

test("an archive read error never substitutes live data", async () => {
  const { result } = setup();
  await waitFor(() => expect(result.current.versions?.items).toHaveLength(1));
  missing = "get_contest";
  act(() => result.current.versions.select(11));
  await waitFor(() => expect(result.current.error).toMatch(/другой версии/));
  expect(result.current.data).toBeNull();
  expect(result.current.applied.version_id).toBe(11);
  missing = "get_contest_details";
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(11));
  await act(async () => { await result.current.openDetails(participant()); });
  expect(result.current.detail.error).toMatch(/другой версии/);
  expect(result.current.detail.data).toBeNull();
  expect(calls("get_contest").at(-1).version_id).toBe(11);
});

test("creation and approval use exact API actions and require rights and latest draft", async () => {
  const { result } = setup();
  await waitFor(() => expect(result.current.versions?.canCreate).toBe(true));
  expect(result.current.versions.save("create", " ")).toBe(false);
  expect(result.current.versions.save("create", "а".repeat(501))).toBe(false);
  expect(result.current.versions.save("approve")).toBe(false);
  expect(calls("save_contest_version")).toHaveLength(0);
  history.versions = [draft, first];
  await act(async () => { await result.current.versions.save("create", "  Сверили часы "); });
  expect(calls("save_contest_version")[0]).toEqual({
    ...fullDates, point_id: 1, nomination: "kitchen_load", action: "create", previous_version: 1, reason: "Сверили часы",
  });
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(19));
  expect(result.current.versions.canApprove).toBe(true);
  history.versions = [{ ...draft, status: "approved", is_current: true, can_approve: false }, first];
  await act(async () => { await result.current.versions.save("approve"); });
  expect(calls("save_contest_version")[1]).toEqual({
    ...fullDates, point_id: 1, nomination: "kitchen_load", action: "approve", version_id: 19,
  });
  await waitFor(() => expect(result.current.data?.meta.version?.status).toBe("approved"));
  expect(result.current.versions.canApprove).toBe(false);
  history = { st: true, can_manage: false, versions: [draft, first] };
  await act(async () => { await result.current.versions.reload(); });
  expect(result.current.versions.canApprove).toBe(false);
  expect(result.current.versions.save("approve")).toBe(false);
});

test("an empty read-only history stays hidden and a preliminary snapshot states the full scope", () => {
  const save = vi.fn();
  const contest = uiContest({
    applied: { ...full, ...interval, nomination: "courier", employee_id: 7 },
    versions: { items: [], canCreate: false, save },
  });
  const { rerender } = renderWithProviders(<ContestVersions contest={contest} />);
  expect(screen.queryByRole("region", { name: "Версии итогов" })).not.toBeInTheDocument();
  rerender(<ContestVersions contest={{ ...contest, versions: { ...contest.versions, canCreate: true } }} />);
  fireEvent.click(screen.getByRole("button", { name: "Сохранить итоги" }));
  const modal = screen.getByRole("dialog");
  expect(modal).toHaveTextContent("Мастер логистики · 11.10.2026 — 15.10.2026");
  expect(modal).toHaveTextContent("по всем сотрудникам кафе");
  expect(modal).toHaveTextContent("Итоги останутся предварительными");
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  expect(save).toHaveBeenLastCalledWith("create", "");
});

test("version control requires confirmation and explains staff changes", () => {
  const save = vi.fn();
  const contest = uiContest({
    applied: { ...full, nomination: "kitchen_load", employee_id: null },
    versions: { items: [first], canCreate: true, save },
  });
  const { rerender } = renderWithProviders(<ContestVersions contest={contest} />);
  fireEvent.click(screen.getByRole("button", { name: "Сохранить итоги" }));
  const submit = screen.getByRole("button", { name: "Сохранить" });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Проверка" } });
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(submit);
  expect(save).toHaveBeenLastCalledWith("create", "Проверка");
  rerender(<ContestVersions contest={{
    ...contest,
    applied: { ...contest.applied, version_id: draft.id },
    versions: { items: [draft, first], selected: draft, canApprove: true, save },
  }} />);
  fireEvent.click(screen.getByText(/Изменения с версии/));
  expect(screen.getByText(/черновик\. Период 01\.09\.2026 — 31\.12\.2026\. Данные на/)).toBeVisible();
  expect(screen.getByText(/Итоги предварительные/)).toBeVisible();
  expect(screen.getByText("Место · 2 → 1")).toBeVisible();
  expect(screen.getByText(/Часы по графику по месяцам · Сентябрь.*167 ч → Сентябрь.*168 ч/)).toBeVisible();
  expect(screen.getByText(/Изменились основания расчёта/)).toBeVisible();
  expect(screen.getByText(/Сверили часы/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Утвердить версию" }));
  fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
  expect(save).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Утвердить версию" }));
  fireEvent.click(screen.getByRole("button", { name: "Утвердить" }));
  expect(save).toHaveBeenLastCalledWith("approve", "");
});
