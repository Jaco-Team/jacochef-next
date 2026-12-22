import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { act, cleanup, fireEvent, renderHook, renderWithProviders, screen, waitFor } from "../../render";
import { server } from "../../network";
import useApi from "@/src/hooks/useApi";
import useContestController from "@/components/bi/cafe_performance/contest/useContestController";
import ContestVersions from "@/components/bi/cafe_performance/contest/ContestVersions";
import { baseUrl, config, details, list, metadata, participant, points, sharedFilters, uiContest } from "./fixtures";

const full = { ...sharedFilters, point_list: [points[0]], date_end: "2026-12-31" };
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
      points: [{ point_id: 1 }],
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

test.each([
  ["2026-12-31T19:59:59Z", full],
  ["2027-01-01T04:00:00Z", { ...full, point_list: points }],
  ["2027-01-01T04:00:00Z", { ...full, date_start: "2026-09-02" }],
])("versions stay disabled before January or outside the full scope %s", async (stamp, filters) => {
  vi.setSystemTime(new Date(stamp));
  const { result } = setup(filters);
  await waitFor(() => expect(result.current.data?.st).toBe(true));
  expect(result.current.versions).toBeNull();
  expect(calls("get_contest_versions")).toHaveLength(0);
});

test("saved version scopes the list, picker, detailed pages, dates and reset to live", async () => {
  const { result, rerender, input } = setup();
  await waitFor(() => expect(result.current.versions?.items).toHaveLength(1));
  expect(calls("get_contest_versions")).toEqual([{ point_id: 1, nomination: "kitchen_load" }]);
  act(() => result.current.changeNomination("quality"));
  await waitFor(() => expect(result.current.versions).toBeNull());
  act(() => { result.current.apply(); });
  await waitFor(() => expect(result.current.versions?.items).toHaveLength(1));
  expect(calls("get_contest_versions").at(-1)).toEqual({ point_id: 1, nomination: "quality" });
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
    point_id: 1, nomination: "kitchen_load", action: "create", previous_version: 1, reason: "Сверили часы",
  });
  await waitFor(() => expect(result.current.data?.meta.version?.id).toBe(19));
  expect(result.current.versions.canApprove).toBe(true);
  history.versions = [{ ...draft, status: "approved", is_current: true, can_approve: false }, first];
  await act(async () => { await result.current.versions.save("approve"); });
  expect(calls("save_contest_version")[1]).toEqual({
    point_id: 1, nomination: "kitchen_load", action: "approve", version_id: 19,
  });
  await waitFor(() => expect(result.current.data?.meta.version?.status).toBe("approved"));
  expect(result.current.versions.canApprove).toBe(false);
  history = { st: true, can_manage: false, versions: [draft, first] };
  await act(async () => { await result.current.versions.reload(); });
  expect(result.current.versions.canApprove).toBe(false);
  expect(result.current.versions.save("approve")).toBe(false);
});

test("version control requires confirmation and explains staff changes", () => {
  const save = vi.fn();
  const contest = uiContest({
    applied: { ...full, nomination: "kitchen_load", employee_id: null },
    versions: { items: [first], canCreate: true, save },
  });
  const { rerender } = renderWithProviders(<ContestVersions contest={contest} />);
  fireEvent.click(screen.getByRole("button", { name: "Создать версию" }));
  const submit = screen.getByRole("button", { name: "Создать" });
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
  expect(screen.getByText(/черновик\. Данные на/)).toBeVisible();
  expect(screen.getByText(/Итоги пока не утверждены/)).toBeVisible();
  expect(screen.getByText("Место · 2 → 1")).toBeVisible();
  expect(screen.getByText(/Изменились основания расчёта/)).toBeVisible();
  expect(screen.getByText(/Сверили часы/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Утвердить версию" }));
  fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
  expect(save).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Утвердить версию" }));
  fireEvent.click(screen.getByRole("button", { name: "Утвердить" }));
  expect(save).toHaveBeenLastCalledWith("approve", "");
});
