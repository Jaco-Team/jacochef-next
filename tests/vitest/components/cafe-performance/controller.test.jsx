import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import useApi from "@/src/hooks/useApi";
import useContestController from "@/components/bi/cafe_performance/contest/useContestController";
import useCafePerformanceController from "@/components/bi/cafe_performance/useCafePerformanceController";
import useCafePerformanceStore from "@/components/bi/cafe_performance/useCafePerformanceStore";
import { server } from "../../network";
import {
  baseUrl,
  bootstrap,
  config,
  deferred,
  details,
  list,
  legacyList,
  participant,
  points,
  sharedFilters,
} from "./fixtures";

let requests;
let respond;
let respondDetails;
let canView;
let respondBootstrap;

beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-07T10:00:00+04:00"));
  useCafePerformanceStore.setState(useCafePerformanceStore.getInitialState(), true);
  requests = [];
  canView = true;
  respond = () => list();
  respondDetails = () => details();
  respondBootstrap = () => bootstrap(canView);
  server.use(
    http.post(`${baseUrl}/:method`, async ({ request, params }) => {
      const form = new URLSearchParams(await request.text());
      const data = JSON.parse(form.get("data"));
      const call = { method: params.method, data };
      requests.push(call);
      let response;
      if (params.method === "get_all") response = await respondBootstrap();
      else if (params.method === "get_contest") response = await respond(data);
      else if (params.method === "get_contest_details") response = await respondDetails(data);
      else response = { st: true, rows: [], meta: {} };
      return response instanceof HttpResponse ? response : HttpResponse.json({ data: response });
    }),
  );
});

afterEach(() => {
  cleanup();
  useCafePerformanceStore.setState(useCafePerformanceStore.getInitialState(), true);
});

function renderContest(overrides = {}) {
  const props = {
    config,
    points,
    active: true,
    bootstrapped: true,
    filters: sharedFilters,
    appliedFilters: sharedFilters,
    onApplyFilters: vi.fn(),
    ...overrides,
  };
  return {
    ...renderHook(
      (input) => {
        const { api_laravel } = useApi("cafe_performance");
        return useContestController({ ...input, api: api_laravel });
      },
      { initialProps: props },
    ),
    props,
  };
}
async function renderCatalog(overrides = {}) {
  const hook = renderContest(overrides);
  await ready(hook.result);
  const props = { ...hook.props, filters: { ...hook.props.filters, date_end: "2026-09-03" } };
  hook.rerender(props);
  return { ...hook, props };
}
const calls = (method = "get_contest") => requests.filter((request) => request.method === method);
const ready = async (result) => waitFor(() => expect(result.current.data?.st).toBe(true));

test("CON-C05 full unfiltered current rating supplies the picker without another request or loading", async () => {
  const rows = Array.from({ length: 8 }, (_, index) =>
    participant({ employee_id: index + 10, employee_name: `Участник ${index + 10}` }),
  );
  respond = () => list({ rows });
  const { result } = renderContest();
  await ready(result);
  await act(async () => {
    await result.current.loadParticipants();
  });
  expect(calls()).toHaveLength(1);
  expect(result.current.participants.loading).toBe(false);
  expect(result.current.participants.options.map((item) => item.name)).toEqual(
    rows.map((row) => row.employee_name),
  );
  await act(async () => {
    await result.current.loadParticipants();
  });
  expect(calls()).toHaveLength(1);
});

test.each(["same-scope", "new-draft"])(
  "CON-C17 %s employee Apply retains the complete scoped catalog through pending, filtered refresh and clear",
  async (kind) => {
    const rows = [
      participant(),
      participant({ employee_id: 8, employee_name: "Петров Пётр", rank: 3 }),
    ];
    respond = () => list({ rows });
    const { result, rerender, props } = renderContest();
    await ready(result);
    if (kind === "new-draft") {
      rerender({ ...props, filters: { ...sharedFilters, date_end: "2026-09-03" } });
      respond = () => legacyList({ rows });
      await act(async () => {
        await result.current.loadParticipants();
      });
      expect(calls().at(-1).data).toMatchObject({ date_end: "2026-09-03", page: 1, per_page: 200 });
      expect(calls().at(-1).data).not.toHaveProperty("all_participants");
    }
    const expectedEnd = kind === "new-draft" ? "2026-09-03" : "2026-09-02";
    const before = calls().length;
    const catalogRequests = calls().filter((call) => !call.data.all_participants).length;
    const expectFullCatalog = async () => {
      await act(async () => {
        await result.current.loadParticipants();
      });
      expect(result.current.participants.loading).toBe(false);
      expect(result.current.participants.loaded).toBe(true);
      expect(result.current.participants.options.map((option) => option.id)).toEqual([7, 8]);
      expect(calls().filter((call) => !call.data.all_participants)).toHaveLength(catalogRequests);
    };
    const narrow = deferred();
    respond = () => narrow.promise;
    act(() => result.current.changeEmployee(8));
    act(() => result.current.apply());
    await waitFor(() => expect(calls()).toHaveLength(before + 1));
    expect(calls().at(-1).data).toMatchObject({
      employee_id: 8,
      date_end: expectedEnd,
      all_participants: true,
    });
    await expectFullCatalog();
    expect(calls()).toHaveLength(before + 1);
    await act(async () => {
      narrow.resolve(list({ rows: [rows[1]] }));
    });
    await ready(result);
    expect(result.current.data.rows).toHaveLength(1);
    expect(result.current.data.rows[0].rank).toBe(3);
    await expectFullCatalog();
    expect(calls()).toHaveLength(before + 1);

    const filteredRefresh = deferred();
    respond = () => filteredRefresh.promise;
    act(() => result.current.apply());
    await waitFor(() => expect(calls()).toHaveLength(before + 2));
    await expectFullCatalog();
    expect(calls()).toHaveLength(before + 2);
    await act(async () => {
      filteredRefresh.resolve(list({ rows: [rows[1]] }));
    });
    await ready(result);

    const complete = deferred();
    respond = () => complete.promise;
    act(() => result.current.changeEmployee(null));
    act(() => result.current.apply());
    await waitFor(() => expect(calls()).toHaveLength(before + 3));
    expect(calls().at(-1).data).toMatchObject({ date_end: expectedEnd, all_participants: true });
    expect(calls().at(-1).data).not.toHaveProperty("employee_id");
    await expectFullCatalog();
    expect(calls()).toHaveLength(before + 3);
    const freshRows = [
      ...rows,
      participant({ employee_id: 9, employee_name: "Сидоров Сидор", rank: 5 }),
    ];
    await act(async () => {
      complete.resolve(list({ rows: freshRows }));
    });
    await ready(result);
    expect(result.current.participants.options.map((option) => option.id)).toEqual([7, 8, 9]);
    expect(calls()).toHaveLength(before + 3);
  },
);

test("CON-C10 refreshing a full rating refreshes the complete employee catalog without a second request", async () => {
  const oldRows = Array.from({ length: 8 }, (_, index) =>
    participant({ employee_id: index + 10, employee_name: `Прежний ${index + 10}` }),
  );
  respond = () => list({ rows: oldRows });
  const { result } = renderContest();
  await ready(result);
  await act(async () => {
    await result.current.loadParticipants();
  });
  expect(result.current.participants.options).toHaveLength(8);
  const freshRows = Array.from({ length: 60 }, (_, index) =>
    participant({ employee_id: index + 100, employee_name: `Новый ${index + 100}` }),
  );
  respond = () => list({ rows: freshRows });
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.data?.rows).toHaveLength(60));
  await act(async () => {
    await result.current.loadParticipants();
  });
  expect(calls()).toHaveLength(2);
  expect(calls().every((call) => call.data.all_participants === true)).toBe(true);
  expect(result.current.participants.options).toHaveLength(60);
  expect(result.current.participants.options.some((item) => item.id === 159)).toBe(true);
  expect(result.current.participants.options.some((item) => item.id === 10)).toBe(false);
});

test.each(["sort", "retry"])(
  "CON-C15 explicit full refresh after %s replaces the old employee catalog beyond the legacy cap",
  async (action) => {
    const oldRows = Array.from({ length: 203 }, (_, index) =>
      participant({ employee_id: index + 10, employee_name: `Участник ${index + 10}` }),
    );
    const freshRows = [
      ...oldRows,
      participant({ employee_id: 999, employee_name: "Новый участник" }),
    ];
    respond = () => list({ rows: oldRows });
    const { result } = renderContest();
    await ready(result);
    act(() => result.current.changeNomination("courier"));
    act(() => result.current.apply());
    await waitFor(() => expect(calls()).toHaveLength(2));
    await ready(result);
    await act(async () => {
      await result.current.loadParticipants();
    });
    expect(result.current.participants.options).toHaveLength(203);
    respond = () => list({ rows: freshRows });
    if (action === "sort") {
      act(() => result.current.changeSort("employee_name", "desc"));
      expect(calls()).toHaveLength(2);
      expect(result.current.loading).toBe(false);
      expect(result.current.data.rows).toHaveLength(203);
    }
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.data?.rows).toHaveLength(204));
    await act(async () => {
      await result.current.loadParticipants();
    });
    expect(result.current.participants.options).toHaveLength(204);
    expect(result.current.participants.options.find((item) => item.id === 999)?.name).toBe(
      "Новый участник",
    );
    expect(calls()).toHaveLength(3);
    expect(
      calls().every(
        (call) => call.data.all_participants === true && !Object.hasOwn(call.data, "per_page"),
      ),
    ).toBe(true);
  },
);

test("CON-C16 a fresh full main response supersedes an already open old pending catalog", async () => {
  const oldRows = Array.from({ length: 166 }, (_, index) =>
    participant({ employee_id: index + 10 }),
  );
  const freshRows = [
    ...oldRows,
    participant({ employee_id: 999, employee_name: "Новый участник" }),
  ];
  const main = deferred();
  const catalog = deferred();
  respond = (payload) => (payload.all_participants ? main.promise : catalog.promise);
  const { result } = renderContest();
  await waitFor(() => expect(calls()).toHaveLength(1));
  let opening;
  act(() => {
    opening = result.current.loadParticipants();
  });
  await waitFor(() => expect(calls()).toHaveLength(2));
  await act(async () => {
    main.resolve(list({ rows: freshRows }));
  });
  await waitFor(() => expect(result.current.data?.rows).toHaveLength(167));
  await act(async () => {
    catalog.resolve(legacyList({ rows: oldRows }));
    await opening;
  });
  expect(result.current.participants.options).toHaveLength(167);
  expect(result.current.participants.options.find((item) => item.id === 999)?.name).toBe(
    "Новый участник",
  );
  expect(result.current.participants.loading).toBe(false);
  expect(result.current.participants.error).toBe("");
  expect(calls()).toHaveLength(2);
});

test.each(["pending-rating", "period", "nomination", "employee-filtered"])(
  "CON-C06 %s cannot substitute a full catalog for a different or filtered context",
  async (kind) => {
    const catalogRows = [
      participant(),
      participant({ employee_id: 8, employee_name: "Другой участник" }),
    ];
    const pending = ["pending-rating", "employee-filtered"].includes(kind) ? deferred() : null;
    respond = (payload) =>
      !payload.all_participants
        ? legacyList({ rows: catalogRows })
        : pending && !payload.employee_id
          ? pending.promise
          : list();
    const { result, props, rerender } = renderContest();
    if (pending) await waitFor(() => expect(calls()).toHaveLength(1));
    else await ready(result);
    if (kind === "period")
      rerender({ ...props, filters: { ...sharedFilters, date_end: "2026-09-03" } });
    if (kind === "nomination") act(() => result.current.changeNomination("courier"));
    if (kind === "employee-filtered") {
      act(() => result.current.changeEmployee(7));
      await act(async () => {
        await result.current.apply(sharedFilters);
      });
      await ready(result);
      expect(calls()[1].data.employee_id).toBe(7);
    }
    await act(async () => {
      await result.current.loadParticipants();
    });
    const catalogCalls = calls().filter((call) => !call.data.all_participants);
    expect(catalogCalls).toHaveLength(1);
    expect(catalogCalls[0].data).not.toHaveProperty("employee_id");
    expect(catalogCalls[0].data).not.toHaveProperty("all_participants");
    expect(catalogCalls[0].data.date_end).toBe(kind === "period" ? "2026-09-03" : "2026-09-02");
    expect(catalogCalls[0].data.nomination).toBe(
      kind === "nomination" ? "courier" : "kitchen_load",
    );
    expect(result.current.participants.options.map((item) => item.id)).toEqual([7, 8]);
    await act(async () => {
      await result.current.loadParticipants();
    });
    expect(calls().filter((call) => !call.data.all_participants)).toHaveLength(1);
    if (pending)
      await act(async () => {
        pending.resolve(list());
      });
  },
);

test.each(["period", "tab", "permission"])(
  "CON-C07 late full catalog cannot return after %s invalidates the context",
  async (kind) => {
    const { result, props, rerender } = await renderCatalog();
    const pending = deferred();
    respond = () => pending.promise;
    let loading;
    act(() => {
      loading = result.current.loadParticipants();
    });
    await waitFor(() => expect(calls()).toHaveLength(2));
    if (kind === "period")
      rerender({ ...props, filters: { ...sharedFilters, date_end: "2026-09-04" } });
    if (kind === "tab") rerender({ ...props, active: false });
    if (kind === "permission") rerender({ ...props, config: { ...config, can_view: false } });
    await act(async () => {
      pending.resolve(legacyList({ pagination: { page: 1, per_page: 200, total: 1 } }));
      await loading;
    });
    expect(result.current.participants.options).toEqual([]);
    expect(result.current.participants.loading).toBe(false);
  },
);

test.each([
  ["HTTP", () => new HttpResponse(null, { status: 500 })],
  ["malformed", () => ({ st: true })],
])(
  "CON-C08 %s catalog failure remains retryable without replacing the rating",
  async (kind, failure) => {
    const { result } = await renderCatalog();
    respond = failure;
    await act(async () => {
      await result.current.loadParticipants();
    });
    expect(result.current.participants.error).not.toBe("");
    if (kind === "HTTP")
      expect(result.current.participants.error).toBe("Не удалось загрузить участников.");
    expect(result.current.participants.error).not.toContain("Request failed with status code 500");
    expect(result.current.participants.loading).toBe(false);
    expect(result.current.participants.options).toEqual([]);
    expect(result.current.data.rows[0].rank).toBe(8);
    respond = () => legacyList();
    await act(async () => {
      await result.current.loadParticipants();
    });
    expect(result.current.participants.error).toBe("");
    expect(result.current.participants.options).toHaveLength(1);
    expect(calls()).toHaveLength(3);
  },
);

test.each([undefined, null, false, 1, "true"])(
  "CON-H01 permission %s never starts contest reads",
  async (permission) => {
    const { result } = renderContest({ config: { ...config, can_view: permission } });
    await act(async () => {});
    expect(result.current.canView).toBe(false);
    expect(calls()).toEqual([]);
    await act(async () => {
      await result.current.loadParticipants();
      await result.current.openDetails(participant());
    });
    expect(requests).toEqual([]);
  },
);

test("CON-H02 opening module keeps old first tab and loads contest only after its tab opens", async () => {
  const { result } = renderHook(() => useCafePerformanceController());
  await waitFor(() => expect(useCafePerformanceStore.getState().bootstrapped).toBe(true));
  expect(requests.map((request) => request.method)).toEqual(["get_all", "get_dashboard"]);
  expect(result.current.tabs.map((tab) => tab.label)).toEqual([
    "Дашборд",
    "Кухня",
    "Лидеры",
    "Качество",
    "Доставка",
    "Конкурс",
  ]);
  act(() => result.current.setTab(1));
  await waitFor(() =>
    expect(requests.some((request) => request.method === "get_kitchen")).toBe(true),
  );
  expect(calls()).toEqual([]);
  act(() => result.current.setTab(5));
  await waitFor(() => expect(calls()).toHaveLength(1));
  await ready({
    get current() {
      return result.current.contest;
    },
  });
});

test("CON-H03 ordinary module permission cannot expose contest or trigger it through forced tab selection", async () => {
  canView = false;
  const { result } = renderHook(() => useCafePerformanceController());
  await waitFor(() => expect(useCafePerformanceStore.getState().bootstrapped).toBe(true));
  expect(result.current.tabs.some((tab) => tab.key === "contest")).toBe(false);
  act(() => result.current.setTab(5));
  await act(async () => {});
  expect(calls()).toEqual([]);
  expect(result.current.contest.canView).toBe(false);
});

test("CON-H04 request sends selected IDs and dates without inherited kitchen category or base fields", async () => {
  const { result } = renderContest();
  await ready(result);
  expect(calls()[0].data).toEqual({
    date_start: "2026-09-01",
    date_end: "2026-09-02",
    point_list: [{ id: 1 }, { id: 2 }],
    nomination: "kitchen_load",
    sort_by: "rank",
    sort_dir: "asc",
    all_participants: true,
  });
  expect(result.current.data.rows[0].rank).toBe(8);
});

test("CON-H05 nomination and employee remain a draft until apply then become server payload", async () => {
  const { result } = renderContest();
  await ready(result);
  act(() => {
    result.current.changeNomination("courier");
    result.current.changeEmployee(7);
  });
  expect(result.current.dirty).toBe(true);
  expect(calls()).toHaveLength(1);
  await act(async () => {
    await result.current.apply(sharedFilters);
  });
  await waitFor(() => expect(calls()).toHaveLength(2));
  expect(calls()[1].data).toMatchObject({
    nomination: "courier",
    employee_id: 7,
    all_participants: true,
  });
  expect(result.current.applied.nomination).toBe("courier");
  expect(result.current.dirty).toBe(false);
});

test.each([
  { date_start: "2026-02-30" },
  { date_end: "2026-08-31" },
  { point_list: [] },
  { date_start: "2025-01-01", date_end: "2026-09-01" },
])("CON-H06 invalid shared filters %j do not query or replace applied values", async (extra) => {
  const { result } = renderContest();
  await ready(result);
  const previous = result.current.applied;
  await act(async () => {
    await result.current.apply({ ...sharedFilters, ...extra });
  });
  expect(calls()).toHaveLength(1);
  expect(result.current.applied).toEqual(previous);
  expect(result.current.validationError).not.toBe("");
  expect(result.current.error).toBe("");
});

test.each(["kitchen_load", "quality", "manager_speed", "courier"])(
  "CON-H07A %s sort is local, retains the loaded result, server rank and scoped catalog",
  async (nomination) => {
    const rows = [
      participant({ employee_id: 7, employee_name: "Alpha", rank: 8 }),
      participant({ employee_id: 8, employee_name: "Zulu", rank: 3 }),
    ];
    respond = (payload) => list({ rows, meta: { nomination: payload.nomination } });
    const { result } = renderContest();
    await ready(result);
    if (nomination !== "kitchen_load") {
      act(() => result.current.changeNomination(nomination));
      act(() => result.current.apply());
      await waitFor(() => expect(calls()).toHaveLength(2));
      await ready(result);
    }
    const count = calls().length;
    const catalog = result.current.participants.options;
    act(() => result.current.changeSort("employee_name", "desc"));
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.data.rows.map((row) => [row.employee_id, row.rank])).toEqual([
      [8, 3],
      [7, 8],
    ]);
    expect(result.current.participants.options).toBe(catalog);
    await act(async () => {
      await result.current.loadParticipants();
    });
    expect(calls()).toHaveLength(count);
    expect(rows.map((row) => row.employee_id)).toEqual([7, 8]);
    expect(result.current).not.toHaveProperty("changePage");
  },
);

test("CON-H07B explicit courier refresh keeps the selected local sort while fetching a new complete response", async () => {
  const rows = [
    participant({ employee_id: 7, employee_name: "Alpha", rank: 8 }),
    participant({ employee_id: 8, employee_name: "Zulu", rank: 3 }),
  ];
  respond = () => list({ rows });
  const { result } = renderContest();
  await ready(result);
  act(() => result.current.changeNomination("courier"));
  act(() => result.current.apply());
  await waitFor(() => expect(calls()).toHaveLength(2));
  await ready(result);
  act(() => result.current.changeSort("employee_name", "desc"));
  expect(result.current.loading).toBe(false);
  expect(calls()).toHaveLength(2);
  const pending = deferred();
  respond = () => pending.promise;
  act(() => result.current.retry());
  await waitFor(() => expect(calls()).toHaveLength(3));
  expect(calls()[2].data).toMatchObject({
    nomination: "courier",
    sort_by: "rank",
    sort_dir: "asc",
    all_participants: true,
  });
  await act(async () => {
    pending.resolve(list({ rows }));
  });
  await ready(result);
  expect(result.current.sortBy).toBe("employee_name");
  expect(result.current.sortDir).toBe("desc");
  expect(result.current.data.rows.map((row) => [row.employee_id, row.rank])).toEqual([
    [8, 3],
    [7, 8],
  ]);
});

test.each([
  ...["confirmed_errors", "confirmed_remarks", "worked_days"].map((field) => ({
    nomination: "quality",
    field,
    value: 2,
  })),
  ...["delivered_orders", "confirmed_errors", "waiting_remarks"].map((field) => ({
    nomination: "courier",
    field,
    value: 12,
  })),
  ...["responsible_days", "measured_orders", "orders_over_40", "handoff_avg_seconds"].map(
    (field) => ({
      nomination: "manager_speed",
      field,
      value: field === "handoff_avg_seconds" ? 98100 : 12,
    }),
  ),
])(
  "CON-H07C $nomination $field sorts the complete loaded rating locally without losing zero, unknown, ranks or eligibility",
  async ({ nomination, field, value }) => {
    const rows = [
      participant({
        employee_id: 7,
        employee_name: "Alpha",
        rank: 3,
        eligibility: "ineligible",
        metrics: { [field]: value },
      }),
      participant({ employee_id: 8, employee_name: "Beta", rank: 1, metrics: { [field]: 0 } }),
      participant({
        employee_id: 9,
        employee_name: "Gamma",
        rank: null,
        eligibility: "pending",
        metrics: { [field]: null },
      }),
    ];
    respond = (payload) => list({ rows, meta: { nomination: payload.nomination } });
    const { result } = renderContest();
    await ready(result);
    act(() => result.current.changeNomination(nomination));
    act(() => result.current.apply());
    await waitFor(() => expect(calls()).toHaveLength(2));
    await ready(result);
    const catalog = result.current.participants.options;
    const applied = result.current.applied;
    const expectedStates = new Map(
      rows.map((row) => [row.employee_id, [row.rank, row.eligibility]]),
    );
    for (const [direction, expected] of [
      ["asc", [8, 7, 9]],
      ["desc", [7, 8, 9]],
    ]) {
      act(() => result.current.changeSort(field, direction));
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe("");
      expect(result.current.data.rows.map((row) => row.employee_id)).toEqual(expected);
      expect(result.current.data.rows.map((row) => [row.rank, row.eligibility])).toEqual(
        expected.map((id) => expectedStates.get(id)),
      );
      expect(result.current.sortBy).toBe(field);
      expect(result.current.sortDir).toBe(direction);
      expect(result.current.applied).toBe(applied);
      expect(result.current.dirty).toBe(false);
      expect(result.current.participants.options).toBe(catalog);
      await act(async () => {
        await result.current.loadParticipants();
      });
      expect(calls()).toHaveLength(2);
    }
    expect(calls()[1].data).toMatchObject({
      nomination,
      all_participants: true,
      sort_by: "rank",
      sort_dir: "asc",
    });
    expect(calls()[1].data).not.toHaveProperty("page");
    expect(rows.map((row) => row.employee_id)).toEqual([7, 8, 9]);
  },
);

test("CON-H08 participant picker traverses legacy pages in a new draft context and includes transferred employees", async () => {
  const { result } = await renderCatalog();
  respond = (payload) => {
    const rows =
      payload.page === 1
        ? Array.from({ length: 200 }, (_, index) =>
            participant({ employee_id: index + 10, employee_name: `Сотрудник ${index + 10}` }),
          )
        : [
            participant({ employee_id: 7 }),
            participant({
              employee_id: 7,
              point_id: 2,
              point_name: points[1].name,
              role: "Кассир",
            }),
            participant({ employee_id: 999, employee_name: "Уволенный сотрудник" }),
          ];
    return legacyList({ rows, pagination: { page: payload.page, per_page: 200, total: 203 } });
  };
  await act(async () => {
    await result.current.loadParticipants();
  });
  const catalogCalls = calls().filter((call) => !call.data.all_participants);
  expect(catalogCalls.map((call) => call.data.page)).toEqual([1, 2]);
  expect(
    catalogCalls.every(
      (call) =>
        !Object.hasOwn(call.data, "all_participants") &&
        call.data.per_page === 200 &&
        !Object.hasOwn(call.data, "employee_id"),
    ),
  ).toBe(true);
  expect(result.current.participants.options).toHaveLength(202);
  expect(result.current.participants.options.filter((item) => item.id === 7)).toHaveLength(1);
  expect(result.current.participants.options.find((item) => item.id === 7)?.name).toBe(
    "Иванов Иван",
  );
  expect(result.current.participants.options.some((item) => item.id === 999)).toBe(true);
});

test.each([
  ["HTTP", () => new HttpResponse(null, { status: 500 })],
  ["business", () => ({ st: false, text: "Нет доступа к конкурсу" })],
  ["malformed", () => ({ st: true })],
])(
  "CON-H09 %s failure has an error and retry loads data instead of confirmed empty results",
  async (kind, failure) => {
    respond = failure;
    const { result } = renderContest();
    await waitFor(() => expect(result.current.error).not.toBe(""));
    if (kind === "HTTP") expect(result.current.error).toBe("Не удалось загрузить конкурс.");
    if (kind === "business") expect(result.current.error).toBe("Нет доступа к конкурсу");
    expect(result.current.error).not.toContain("Request failed with status code 500");
    expect(result.current.data).toBeNull();
    respond = () => list();
    await act(async () => {
      await result.current.retry();
    });
    await ready(result);
    expect(result.current.error).toBe("");
  },
);

test("CON-H10 late previous-period list cannot replace the last applied period", async () => {
  const pending = deferred();
  respond = (payload) =>
    payload.date_end === "2026-09-02"
      ? pending.promise
      : list({ rows: [participant({ employee_name: "Актуальный результат" })] });
  const { result, rerender, props } = renderContest();
  await waitFor(() => expect(calls()).toHaveLength(1));
  rerender({ ...props, filters: { ...sharedFilters, date_end: "2026-09-03" } });
  await act(async () => {
    await result.current.apply({ ...sharedFilters, date_end: "2026-09-03" });
  });
  await ready(result);
  await act(async () => {
    pending.resolve(list({ rows: [participant({ employee_name: "Устаревший результат" })] }));
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.data.rows[0].employee_name).toBe("Актуальный результат");
});

test("CON-H11 old participant response is ignored after nomination draft changes", async () => {
  const pending = deferred();
  const { result } = await renderCatalog();
  respond = () => pending.promise;
  let loading;
  act(() => {
    loading = result.current.loadParticipants();
  });
  await waitFor(() => expect(calls()).toHaveLength(2));
  act(() => result.current.changeNomination("courier"));
  await act(async () => {
    pending.resolve(legacyList());
    await loading;
  });
  expect(result.current.participants.options).toEqual([]);
});

test("CON-H12 permission revocation clears list, catalog and details and ignores an in-flight reply", async () => {
  const { result, rerender, props } = renderContest();
  await ready(result);
  await act(async () => {
    await result.current.openDetails(participant());
  });
  expect(result.current.detail.open).toBe(true);
  const pending = deferred();
  respond = () => pending.promise;
  let loading;
  act(() => {
    loading = result.current.retry();
  });
  await waitFor(() => expect(calls()).toHaveLength(2));
  rerender({ ...props, config: { ...config, can_view: false } });
  await act(async () => {
    pending.resolve(list());
    await loading;
  });
  expect(result.current.data).toBeNull();
  expect(result.current.detail.open).toBe(false);
  expect(result.current.participants.options).toEqual([]);
});

test("CON-H13 kitchen day changes reuse the full response without requests/loading and retry requests the whole period", async () => {
  const { result } = renderContest();
  await ready(result);
  act(() => result.current.changeSort("employee_name", "desc"));
  const applied = result.current.applied;
  await act(async () => {
    await result.current.openDetails(participant());
  });
  expect(calls("get_contest_details")[0].data).toEqual({
    date_start: "2026-09-01",
    date_end: "2026-09-02",
    point_id: 1,
    employee_id: 7,
    nomination: "kitchen_load",
    sort_by: "date",
    sort_dir: "asc",
    page: 1,
    per_page: 50,
  });
  const response = result.current.detail.data;
  act(() => result.current.changeDetailDate("2026-09-01"));
  expect(result.current.detail.date).toBe("2026-09-01");
  expect(result.current.detail.data).toBe(response);
  expect(result.current.detail.loading).toBe(false);
  act(() => {
    result.current.changeDetailDate("2026-09-02");
    result.current.changeDetailDate("2026-09-01");
    result.current.changeDetailDate(null);
  });
  expect(result.current.detail.date).toBeNull();
  act(() => result.current.changeDetailDate("2026-09-02"));
  act(() => {
    result.current.changeDetailDate("2026-09-03");
    result.current.changeDetailDate("2026-09-31");
  });
  expect(result.current.detail.date).toBe("2026-09-02");
  expect(calls("get_contest_details")).toHaveLength(1);
  expect(result.current.detail.data).toBe(response);
  expect(result.current.detail.loading).toBe(false);
  expect(result.current.detail.data.summary.metrics.cook_seconds).toBe(98100);
  await act(async () => {
    await result.current.retryDetails();
  });
  expect(calls("get_contest_details")).toHaveLength(2);
  expect(calls("get_contest_details")[1].data).not.toHaveProperty("date");
  expect(result.current.detail.date).toBe("2026-09-02");
  expect(result.current.detail.data.summary.rank).toBe(8);
  expect(result.current.applied).toEqual(applied);
  expect(result.current.sortBy).toBe("employee_name");
  expect(result.current.sortDir).toBe("desc");
});

test("CON-H13B kitchen day selector cannot start requests while the initial response is pending or absent after failure", async () => {
  const { result } = renderContest();
  await ready(result);
  const pending = deferred();
  respondDetails = () => pending.promise;
  let loading;
  act(() => {
    loading = result.current.openDetails(participant());
  });
  await waitFor(() => expect(calls("get_contest_details")).toHaveLength(1));
  act(() => result.current.changeDetailDate("2026-09-01"));
  expect(calls("get_contest_details")).toHaveLength(1);
  expect(result.current.detail.date).toBeNull();
  expect(result.current.detail.loading).toBe(true);
  await act(async () => {
    pending.resolve(details());
    await loading;
  });
  act(() => result.current.changeDetailDate("2026-09-01"));
  respondDetails = () => ({ st: false, text: "Детализация недоступна" });
  await act(async () => {
    await result.current.retryDetails();
  });
  expect(result.current.detail.data).toBeNull();
  const count = calls("get_contest_details").length;
  act(() => result.current.changeDetailDate("2026-09-02"));
  expect(calls("get_contest_details")).toHaveLength(count);
  expect(result.current.detail.date).toBe("2026-09-01");
  expect(result.current.detail.error).toContain("Детализация недоступна");
});

test.each(["quality", "manager_speed", "courier"])(
  "CON-H13C %s day selection keeps the existing server request",
  async (nomination) => {
    const { result } = renderContest();
    await ready(result);
    act(() => result.current.changeNomination(nomination));
    act(() => result.current.apply());
    await waitFor(() => expect(calls()).toHaveLength(2));
    await ready(result);
    await act(async () => {
      await result.current.openDetails(participant());
    });
    await act(async () => {
      await result.current.changeDetailDate("2026-09-01");
    });
    expect(calls("get_contest_details")).toHaveLength(2);
    expect(calls("get_contest_details")[1].data).toMatchObject({
      nomination,
      date: "2026-09-01",
      page: 1,
    });
    expect(calls("get_contest_details")[1].data).not.toHaveProperty("all_orders");
  },
);

test("CON-H14 closed detail cannot reopen itself when its delayed response arrives", async () => {
  const { result } = renderContest();
  await ready(result);
  const pending = deferred();
  respondDetails = () => pending.promise;
  let loading;
  act(() => {
    loading = result.current.openDetails(participant());
  });
  await waitFor(() => expect(calls("get_contest_details")).toHaveLength(1));
  act(() => result.current.closeDetails());
  await act(async () => {
    pending.resolve(details());
    await loading;
  });
  expect(result.current.detail.open).toBe(false);
  expect(result.current.detail.data).toBeNull();
});

test("CON-H15 detail failure clears previous rows and retry preserves parent applied filters and sort", async () => {
  const { result } = renderContest();
  await ready(result);
  act(() => result.current.changeSort("employee_name", "desc"));
  await ready(result);
  const applied = result.current.applied;
  const pageDetails = (payload) =>
    details({ pagination: { page: payload.page, per_page: payload.per_page, total: 60 } });
  respondDetails = pageDetails;
  await act(async () => {
    await result.current.openDetails(participant());
  });
  expect(calls("get_contest_details").at(-1).data).toMatchObject({ page: 1, per_page: 50 });
  await act(async () => {
    await result.current.changeDetailPage(1, 25);
  });
  expect(calls("get_contest_details").at(-1).data).toMatchObject({ page: 1, per_page: 25 });
  expect(result.current.detail.page).toBe(0);
  expect(result.current.detail.perPage).toBe(25);
  expect(result.current.detail.data.pagination).toMatchObject({ page: 1, per_page: 25, total: 60 });
  respondDetails = () => ({ st: false, text: "Детализация недоступна" });
  await act(async () => {
    await result.current.changeDetailPage(1, 25);
  });
  expect(calls("get_contest_details").at(-1).data).toMatchObject({ page: 2, per_page: 25 });
  expect(result.current.detail.data).toBeNull();
  expect(result.current.detail.error).toContain("Детализация недоступна");
  respondDetails = pageDetails;
  await act(async () => {
    await result.current.retryDetails();
  });
  expect(calls("get_contest_details").at(-1).data).toMatchObject({ page: 2, per_page: 25 });
  expect(result.current.detail.page).toBe(1);
  expect(result.current.detail.perPage).toBe(25);
  expect(result.current.detail.data.pagination).toMatchObject({ page: 2, per_page: 25, total: 60 });
  act(() => result.current.closeDetails());
  expect(result.current.applied).toEqual(applied);
  expect(result.current.sortBy).toBe("employee_name");
  expect(result.current.sortDir).toBe("desc");
});

const managerPage = (payload) =>
  details({
    summary: participant({ employee_id: payload.employee_id }),
    rows: [{ order_id: payload.page * 100 + payload.per_page, date: payload.date || "2026-09-01" }],
    pagination: { page: payload.page, per_page: payload.per_page, total: 130 },
  });
async function openOrderDetails(response = managerPage, nomination = "manager_speed") {
  const hook = renderContest();
  await ready(hook.result);
  act(() => hook.result.current.changeNomination(nomination));
  act(() => hook.result.current.apply());
  await waitFor(() => expect(calls()).toHaveLength(2));
  await ready(hook.result);
  respondDetails = response;
  await act(async () => {
    await hook.result.current.openDetails(participant());
  });
  return hook;
}

const allManagerDetails = () => {
  const rows = Array.from({ length: 251 }, (_, index) => ({
    order_id: index + 1,
    date: index < 210 ? "2026-09-01" : "2026-09-02",
  }));
  return details({
    rows,
    summary: participant({ metrics: { orders_over_40: 3, handoff_avg_seconds: 1200 } }),
    days: [
      { date: "2026-09-01", orders_over_40: 2 },
      { date: "2026-09-02", orders_over_40: 1 },
    ],
    shifts: [{ date: "2026-09-01" }, { date: "2026-09-02" }],
    events: [{ event_date: "2026-09-01" }, { event_date: "2026-09-02" }],
    unclassified_events: [{ event_date: "2026-09-02", name: "Основание" }],
    meta: { ...list().meta, nomination: "manager_speed", all_orders: true },
    pagination: { page: 1, per_page: rows.length, total: rows.length },
  });
};

test("manager violations use every order in the selected date range independently of the visible page", async () => {
  const response = allManagerDetails();
  for (const index of [0, 130, 212]) response.rows[index].over_40 = true;
  Object.assign(response.rows[1], { preorder: true, handoff_seconds: 2640, over_40: false });
  const { result } = await openOrderDetails(() => response);
  const violations = () => result.current.detail.violations.map((order) => order.order_id);
  expect(violations()).toEqual([1, 131, 213]);
  act(() => result.current.changeDetailPage(3));
  expect(violations()).toEqual([1, 131, 213]);
  act(() => result.current.changeDetailDate("2026-09-02"));
  expect(violations()).toEqual([213]);
  act(() => result.current.changeDetailDate(null));
  expect(violations()).toEqual([1, 131, 213]);
  expect(calls("get_contest_details")).toHaveLength(1);
});

const allCourierDetails = () => {
  const source = allManagerDetails();
  return {
    ...source,
    summary: participant({
      role: "Курьер",
      role_ids: [8],
      metrics: {
        delivered_orders: 251,
        confirmed_errors: 0,
        confirmed_remarks: 0,
        waiting_remarks: 0,
        worked_days: 2,
      },
    }),
    rows: source.rows.map((row, index) => ({
      ...row,
      order_number: String(row.order_id).padStart(5, "0"),
      kind: "delivery",
      given_time_present: index % 2 === 0,
    })),
    days: [
      { date: "2026-09-01", delivered_orders: 210 },
      { date: "2026-09-02", delivered_orders: 41 },
    ],
    events: [],
    unclassified_events: [],
    meta: { ...source.meta, nomination: "courier" },
  };
};

test.each(["manager_speed", "courier"])(
  "CON-H15L complete %s orders beyond 200 support local all/day/all and paging without requests or loaders",
  async (nomination) => {
    const response = nomination === "courier" ? allCourierDetails : allManagerDetails;
    const { result } = await openOrderDetails(response, nomination);
    expect(calls("get_contest_details")).toHaveLength(1);
    expect(calls("get_contest_details")[0].data).toMatchObject({
      all_orders: true,
      page: 1,
      per_page: 50,
    });
    expect(calls("get_contest_details")[0].data).not.toHaveProperty("date");
    const summary = result.current.detail.data.summary;
    const firstRow = result.current.detail.data.rows[0];
    const periodDays = result.current.detail.periodDays;
    if (nomination === "courier") expect(periodDays).toHaveLength(2);
    expect(result.current.detail.data.pagination).toEqual({ page: 1, per_page: 50, total: 251 });
    act(() => result.current.changeDetailPage(4));
    expect(result.current.detail.data.rows[0].order_id).toBe(201);
    act(() => result.current.changeDetailDate("2026-09-02"));
    expect(result.current.detail).toMatchObject({
      date: "2026-09-02",
      page: 0,
      loading: false,
      pageLoading: false,
    });
    expect(result.current.detail.data.rows).toHaveLength(41);
    expect(result.current.detail.data.rows[0].order_id).toBe(211);
    expect(result.current.detail.data.pagination.total).toBe(41);
    expect(result.current.detail.data.days.map((row) => row.date)).toEqual(["2026-09-02"]);
    if (nomination === "courier") {
      expect(result.current.detail.periodDays).toBe(periodDays);
      expect(periodDays).toHaveLength(2);
    }
    expect(result.current.detail.data.shifts.map((row) => row.date)).toEqual(["2026-09-02"]);
    expect(result.current.detail.data.events.map((row) => row.event_date)).toEqual(
      nomination === "courier" ? [] : ["2026-09-02"],
    );
    expect(result.current.detail.data.unclassified_events).toHaveLength(
      nomination === "courier" ? 0 : 1,
    );
    act(() => result.current.changeDetailPage(0, 25));
    act(() => result.current.changeDetailPage(1, 25));
    expect(result.current.detail.data.rows[0].order_id).toBe(236);
    expect(result.current.detail.data.rows).toHaveLength(16);
    act(() => result.current.changeDetailDate(null));
    expect(result.current.detail).toMatchObject({
      date: null,
      page: 0,
      perPage: 25,
      loading: false,
      pageLoading: false,
    });
    expect(result.current.detail.data.rows[0]).toBe(firstRow);
    expect(result.current.detail.data.pagination.total).toBe(251);
    expect(result.current.detail.data.days).toHaveLength(2);
    if (nomination === "courier") expect(result.current.detail.periodDays).toBe(periodDays);
    act(() => result.current.changeDetailPage(0, 200));
    act(() => result.current.changeDetailPage(1, 200));
    expect(result.current.detail.data.rows[0].order_id).toBe(201);
    expect(result.current.detail.data.rows).toHaveLength(51);
    expect(result.current.detail.data.summary).toBe(summary);
    expect(result.current.detail.data.summary.metrics).toEqual(response().summary.metrics);
    expect(result.current.detail.data.summary.rank).toBe(summary.rank);
    expect(result.current.detail.data.summary.eligibility).toBe(summary.eligibility);
    expect(calls("get_contest_details")).toHaveLength(1);
  },
);

test.each(["manager_speed", "courier"])(
  "CON-H15Q %s day selection cannot duplicate the initial full-period request before its snapshot arrives",
  async (nomination) => {
    const { result } = renderContest();
    await ready(result);
    act(() => result.current.changeNomination(nomination));
    act(() => result.current.apply());
    await waitFor(() => expect(calls()).toHaveLength(2));
    await ready(result);
    const pending = deferred();
    respondDetails = () => pending.promise;
    let opening;
    act(() => {
      opening = result.current.openDetails(participant());
    });
    await waitFor(() => expect(calls("get_contest_details")).toHaveLength(1));
    expect(result.current.detail.loading).toBe(true);
    expect(result.current.detail.data).toBeNull();
    await act(async () => {
      await result.current.changeDetailDate("2026-09-02");
    });
    expect(calls("get_contest_details")).toHaveLength(1);
    expect(result.current.detail.date).toBeNull();
    await act(async () => {
      pending.resolve(nomination === "courier" ? allCourierDetails() : allManagerDetails());
      await opening;
    });
    act(() => result.current.changeDetailDate("2026-09-02"));
    expect(result.current.detail.data.rows[0].order_id).toBe(211);
    expect(result.current.detail.loading).toBe(false);
    expect(calls("get_contest_details")).toHaveLength(1);
  },
);

test.each(
  ["manager_speed", "courier"].flatMap((nomination) =>
    ["truncated", "page", "size"].map((kind) => ({ nomination, kind })),
  ),
)(
  "CON-H15K $nomination malformed all_orders $kind is retryable rather than treated as the whole period",
  async ({ nomination, kind }) => {
    const response = nomination === "courier" ? allCourierDetails : allManagerDetails;
    const invalid = response();
    if (kind === "truncated") invalid.rows = invalid.rows.slice(0, 50);
    if (kind === "page") invalid.pagination.page = 2;
    if (kind === "size") invalid.pagination.per_page = 200;
    const { result } = await openOrderDetails(() => invalid, nomination);
    expect(result.current.detail.data).toBeNull();
    expect(result.current.detail.error).toContain("Сервер вернул неполные данные");
    respondDetails = response;
    await act(async () => {
      await result.current.retryDetails();
    });
    expect(calls("get_contest_details").at(-1).data).toMatchObject({ all_orders: true, page: 1 });
    expect(result.current.detail.error).toBe("");
    expect(result.current.detail.data.pagination.total).toBe(251);
  },
);

test("CON-H15R courier full orders clear on close and reject a late period reload before reopening", async () => {
  const { result } = await openOrderDetails(allCourierDetails, "courier");
  const pending = deferred();
  respondDetails = () => pending.promise;
  let loading;
  act(() => {
    loading = result.current.retryDetails();
  });
  await waitFor(() => expect(calls("get_contest_details")).toHaveLength(2));
  act(() => result.current.closeDetails());
  await act(async () => {
    pending.resolve(allCourierDetails());
    await loading;
  });
  expect(result.current.detail.open).toBe(false);
  expect(result.current.detail.data).toBeNull();
  respondDetails = allCourierDetails;
  await act(async () => {
    await result.current.openDetails(participant());
  });
  expect(calls("get_contest_details")).toHaveLength(3);
  expect(calls("get_contest_details").at(-1).data).toMatchObject({
    all_orders: true,
    nomination: "courier",
    page: 1,
  });
  expect(result.current.detail.data.pagination.total).toBe(251);
});

test.each(["pending", "loaded", "failed"])(
  "CON-H15S legacy courier preserves all period days and closes a %s day without another request",
  async (outcome) => {
    const legacy = allCourierDetails();
    delete legacy.meta.all_orders;
    legacy.rows = legacy.rows.slice(0, 50);
    legacy.pagination = { page: 1, per_page: 50, total: 251 };
    const { result } = await openOrderDetails(() => legacy, "courier");
    const period = result.current.detail.data;
    const periodDays = result.current.detail.periodDays;
    expect(periodDays).toBe(period.days);
    expect(periodDays).toHaveLength(2);
    const day = {
      ...legacy,
      rows: allCourierDetails().rows.filter((row) => row.date === "2026-09-02"),
      days: [legacy.days[1]],
      shifts: [legacy.shifts[1]],
      pagination: { page: 1, per_page: 50, total: 41 },
    };
    const pending = deferred();
    respondDetails = () => pending.promise;
    let opening;
    act(() => {
      opening = result.current.changeDetailDate("2026-09-02");
    });
    await waitFor(() => expect(calls("get_contest_details")).toHaveLength(2));
    expect(result.current.detail.data).toBeNull();
    expect(result.current.detail).toMatchObject({ date: "2026-09-02", loading: true });
    expect(result.current.detail.periodDays).toBe(periodDays);
    if (outcome !== "pending") {
      await act(async () => {
        pending.resolve(outcome === "failed" ? { st: false, text: "Детализация недоступна" } : day);
        await opening;
      });
      expect(result.current.detail.periodDays).toBe(periodDays);
      if (outcome === "loaded") expect(result.current.detail.data.days).toHaveLength(1);
      else expect(result.current.detail.error).not.toBe("");
    }
    act(() => result.current.changeDetailDate(null));
    expect(result.current.detail).toMatchObject({ date: null, loading: false, error: "" });
    expect(result.current.detail.data).toBe(period);
    expect(result.current.detail.periodDays).toBe(periodDays);
    expect(calls("get_contest_details")).toHaveLength(2);
    if (outcome === "pending")
      await act(async () => {
        pending.resolve(day);
        await opening;
      });
    expect(result.current.detail.date).toBeNull();
    expect(result.current.detail.data).toBe(period);
    act(() => result.current.closeDetails());
    expect(result.current.detail.periodDays).toEqual([]);
    expect(result.current.detail.data).toBeNull();
  },
);

test("CON-H15M manager pagination keeps the shown page and size until a new page or size succeeds", async () => {
  const { result } = await openOrderDetails();
  expect(calls("get_contest_details")[0].data.all_orders).toBe(true);
  for (const [page, perPage, requestedPage] of [
    [1, 50, 1],
    [1, 25, 0],
  ]) {
    const shown = result.current.detail.data;
    const shownPage = result.current.detail.page;
    const shownSize = result.current.detail.perPage;
    const pending = deferred();
    let payload;
    respondDetails = (input) => {
      payload = input;
      return pending.promise;
    };
    let loading;
    act(() => {
      loading = result.current.changeDetailPage(page, perPage);
    });
    await waitFor(() =>
      expect(payload).toMatchObject({ page: requestedPage + 1, per_page: perPage }),
    );
    expect(payload).not.toHaveProperty("all_orders");
    expect(result.current.detail).toMatchObject({
      page: shownPage,
      perPage: shownSize,
      loading: false,
      pageLoading: true,
      pageError: "",
      requestedPage,
      requestedPerPage: perPage,
    });
    expect(result.current.detail.data).toBe(shown);
    await act(async () => {
      pending.resolve(managerPage(payload));
      await loading;
    });
    expect(result.current.detail).toMatchObject({
      page: requestedPage,
      perPage,
      loading: false,
      pageLoading: false,
      pageError: "",
      requestedPage: null,
      requestedPerPage: null,
    });
    expect(result.current.detail.data.rows[0].order_id).toBe((requestedPage + 1) * 100 + perPage);
  }
});

test.each(["business", "transport", "wrong-page"])(
  "CON-H15N manager %s page failure retains data and retries the requested page",
  async (failure) => {
    const { result } = await openOrderDetails();
    const shown = result.current.detail.data;
    respondDetails = (payload) =>
      failure === "business"
        ? { st: false, text: "Детализация недоступна" }
        : failure === "transport"
          ? new HttpResponse(null, { status: 500 })
          : managerPage({ ...payload, page: 1 });
    await act(async () => {
      await result.current.changeDetailPage(1, 50);
    });
    expect(result.current.detail.data).toBe(shown);
    expect(result.current.detail).toMatchObject({
      page: 0,
      perPage: 50,
      loading: false,
      error: "",
      pageLoading: false,
      requestedPage: 1,
      requestedPerPage: 50,
    });
    expect(result.current.detail.pageError).not.toBe("");
    respondDetails = managerPage;
    await act(async () => {
      await result.current.retryDetails();
    });
    expect(calls("get_contest_details").at(-1).data).toMatchObject({ page: 2, per_page: 50 });
    expect(result.current.detail).toMatchObject({
      page: 1,
      perPage: 50,
      pageLoading: false,
      pageError: "",
      requestedPage: null,
    });
    expect(result.current.detail.data.rows[0].order_id).toBe(250);
  },
);

test.each(["day", "employee", "filters", "close"])(
  "CON-H15P manager pending page cannot survive a changed %s context",
  async (change) => {
    const { result, rerender, props } = await openOrderDetails();
    const pending = deferred();
    let oldPayload;
    respondDetails = (payload) => {
      oldPayload = payload;
      return pending.promise;
    };
    let loading;
    act(() => {
      loading = result.current.changeDetailPage(1, 50);
    });
    await waitFor(() => expect(result.current.detail.pageLoading).toBe(true));
    await waitFor(() => expect(oldPayload).toBeDefined());
    const fresh = deferred();
    let newPayload;
    respondDetails = (payload) => {
      newPayload = payload;
      return fresh.promise;
    };
    let changing;
    if (change === "day")
      act(() => {
        changing = result.current.changeDetailDate("2026-09-02");
      });
    if (change === "employee")
      act(() => {
        changing = result.current.openDetails(participant({ employee_id: 8 }));
      });
    if (change === "filters")
      rerender({ ...props, filters: { ...sharedFilters, date_end: "2026-09-03" } });
    if (change === "close") act(() => result.current.closeDetails());
    expect(result.current.detail.data).toBeNull();
    expect(result.current.detail.pageLoading).toBe(false);
    if (changing) {
      await waitFor(() => expect(newPayload).toBeDefined());
      await act(async () => {
        fresh.resolve(managerPage(newPayload));
        await changing;
      });
    }
    const current = result.current.detail;
    await act(async () => {
      pending.resolve(managerPage(oldPayload));
      await loading;
    });
    expect(result.current.detail).toBe(current);
    if (change === "day") expect(result.current.detail.date).toBe("2026-09-02");
    if (change === "employee") expect(result.current.detail.employee.employee_id).toBe(8);
    if (["filters", "close"].includes(change)) expect(result.current.detail.open).toBe(false);
  },
);

test("CON-H16 switching away hides contest state and drops late data until opened again", async () => {
  const pending = deferred();
  respond = () => pending.promise;
  const { result, rerender, props } = renderContest();
  await waitFor(() => expect(calls()).toHaveLength(1));
  rerender({ ...props, active: false });
  await act(async () => {
    pending.resolve(list());
  });
  expect(result.current.loading).toBe(false);
  expect(result.current.data).toBeNull();
});

test("CON-H17 applying explicit dates preserves the manual range rather than the bootstrap contest period", async () => {
  const { result, props, rerender } = renderContest();
  await ready(result);
  const manual = { ...sharedFilters, date_start: "2026-11-25", date_end: "2026-11-26" };
  rerender({ ...props, filters: manual });
  await act(async () => {
    await result.current.apply(manual);
  });
  await waitFor(() => expect(calls()).toHaveLength(2));
  expect(props.onApplyFilters).toHaveBeenCalledWith(expect.objectContaining(manual));
  expect(calls()[1].data).toMatchObject({ date_start: "2026-11-25", date_end: "2026-11-26" });
});

test("CON-H18 cached permission from a previous mount cannot issue requests before fresh bootstrap", async () => {
  useCafePerformanceStore.setState({
    bootstrapped: true,
    contestConfig: config,
    tab: 5,
    filters: sharedFilters,
    appliedFilters: sharedFilters,
  });
  const pending = deferred();
  respondBootstrap = () => pending.promise;
  const { result } = renderHook(() => useCafePerformanceController());
  await waitFor(() => expect(requests.some((call) => call.method === "get_all")).toBe(true));
  expect(calls()).toEqual([]);
  expect(result.current.tabs.some((tab) => tab.key === "contest")).toBe(false);
  await act(async () => {
    pending.resolve(bootstrap(false));
  });
  await waitFor(() => expect(result.current.contest.canView).toBe(false));
  expect(calls()).toEqual([]);
});

test.each([
  { ...list(), meta: null },
  { ...list(), meta: {} },
  { ...list(), meta: { points: "not-an-array" } },
  { ...list(), pagination: { page: 0, per_page: 50, total: 1 } },
  { ...list(), meta: { ...list().meta, all_participants: false } },
  { ...list(), meta: { ...list().meta, all_participants: undefined } },
  { ...list(), pagination: { page: 1, per_page: 2, total: 2 } },
  { ...list(), pagination: { page: 1, per_page: 50, total: 1 } },
])(
  "CON-H19 malformed server coverage/pagination is an error, not empty success (%j)",
  async (response) => {
    respond = () => response;
    const { result } = renderContest();
    await waitFor(() => expect(result.current.error).not.toBe(""));
    expect(result.current.data).toBeNull();
  },
);

test.each(["days", "shifts", "events", "unclassified_events"])(
  "CON-H20 missing detail %s is not treated as an empty event register",
  async (field) => {
    const { result } = renderContest();
    await ready(result);
    const response = details();
    delete response[field];
    respondDetails = () => response;
    await act(async () => {
      await result.current.openDetails(participant());
    });
    expect(result.current.detail.error).not.toBe("");
    expect(result.current.detail.data).toBeNull();
  },
);

test("CON-H21 changing employee while the participant catalog loads does not leave a stuck spinner", async () => {
  const { result } = await renderCatalog();
  const pending = deferred();
  respond = () => pending.promise;
  let loading;
  act(() => {
    loading = result.current.loadParticipants();
  });
  await waitFor(() => expect(result.current.participants.loading).toBe(true));
  act(() => result.current.changeEmployee(7));
  await act(async () => {
    pending.resolve(legacyList());
    await loading;
  });
  expect(result.current.participants.loading).toBe(false);
});

test.each(["close", "tab", "permission"])(
  "CON-H22 delayed full order does not open after %s invalidates the personal context",
  async (invalidation) => {
    const pending = deferred();
    let orderRequested = false;
    server.use(
      http.post("http://chef.test/api/site_clients/get_order", async () => {
        orderRequested = true;
        await pending.promise;
        return HttpResponse.json({ data: { order: { id: 123, point_id: 1 } } });
      }),
    );
    const { result } = renderHook(() => useCafePerformanceController());
    await waitFor(() => expect(useCafePerformanceStore.getState().bootstrapped).toBe(true));
    act(() => result.current.setTab(5));
    await waitFor(() => expect(result.current.contest.data?.st).toBe(true));
    await act(async () => {
      await result.current.contest.openDetails(participant());
    });
    let opening;
    act(() => {
      opening = result.current.contest.openOrder({ point_id: 1, order_id: 123 });
    });
    await waitFor(() => expect(orderRequested).toBe(true));
    if (invalidation === "close") act(() => result.current.contest.closeDetails());
    if (invalidation === "tab") act(() => result.current.setTab(0));
    if (invalidation === "permission")
      act(() =>
        useCafePerformanceStore.setState({ contestConfig: { ...config, can_view: false } }),
      );
    await act(async () => {
      pending.resolve();
      await opening;
    });
    expect(result.current.orderDetails.open).toBe(false);
    expect(result.current.orderDetails.order).toBeNull();
  },
);

test.each(["success", "mismatch", "close", "context", "retry"])(
  "CON-H26 quality order %s opens evidence immediately and guards pending order details",
  async (scenario) => {
    const selected = {
      source: "err_order_price_users",
      event_id: "assignment:10",
      order_id: 123,
      quantity: 2,
      kind: "error",
      name: "Ошибка сборки",
    };
    const otherOrder = { ...selected, event_id: "assignment:11", order_id: 124 };
    const unclassified = { ...selected, event_id: "assignment:12" };
    respondDetails = () =>
      details({
        rows: [{ ...selected, events: [selected] }, otherOrder],
        events: [selected, otherOrder],
        unclassified_events: [unclassified],
      });
    const pending = deferred();
    const payloads = [];
    server.use(
      http.post("http://chef.test/api/site_clients/get_order", async ({ request }) => {
        payloads.push(JSON.parse(new URLSearchParams(await request.text()).get("data")));
        await pending.promise;
        if (scenario === "retry" && payloads.length === 1)
          return new HttpResponse(null, { status: 500 });
        return HttpResponse.json({
          data: {
            order: { order_id: scenario === "mismatch" ? 999 : 123 },
            err_order: { order_desc: "Обращение клиента" },
          },
        });
      }),
    );
    const { result } = renderHook(() => useCafePerformanceController());
    await waitFor(() => expect(useCafePerformanceStore.getState().bootstrapped).toBe(true));
    act(() => result.current.setTab(5));
    await waitFor(() => expect(result.current.contest.data?.st).toBe(true));
    act(() => result.current.contest.changeNomination("quality"));
    act(() => result.current.contest.apply());
    await waitFor(() => expect(result.current.contest.applied?.nomination).toBe("quality"));
    await waitFor(() => expect(result.current.contest.loading).toBe(false));
    await act(async () => {
      await result.current.contest.openDetails(participant());
    });
    const confirmed = result.current.contest.detail.data.rows[0].events[0];
    const wrongOrder = result.current.contest.detail.data.rows[1];
    const unsupported = result.current.contest.detail.data.unclassified_events[0];
    let opening;
    act(() => {
      opening = result.current.contest.openOrder({
        point_id: 1,
        order_id: 123,
        qualityEvents: [confirmed, wrongOrder, unsupported],
      });
    });
    expect(result.current.orderDetails.open).toBe(true);
    expect(result.current.orderDetails.loading).toBe(true);
    expect(result.current.orderDetails.order).toEqual({
      order: { order_id: 123 },
      contestQualityEvents: [confirmed],
    });
    await waitFor(() => expect(payloads).toEqual([{ point_id: 1, order_id: 123 }]));
    if (scenario === "close") act(() => result.current.orderDetails.closeOrder());
    if (scenario === "context") act(() => result.current.contest.closeDetails());
    await act(async () => {
      pending.resolve();
      await opening;
    });
    if (scenario === "close" || scenario === "context") {
      expect(result.current.orderDetails.open).toBe(false);
      expect(result.current.orderDetails.order).toBeNull();
      expect(result.current.orderDetails.loading).toBe(false);
      return;
    }
    expect(result.current.orderDetails.open).toBe(true);
    expect(result.current.orderDetails.loading).toBe(false);
    expect(result.current.orderDetails.order.contestQualityEvents).toEqual([confirmed]);
    if (scenario === "mismatch" || scenario === "retry") {
      expect(result.current.orderDetails.error).toBe("Ошибка получения заказа");
      expect(result.current.orderDetails.order.err_order).toBeUndefined();
      if (scenario === "mismatch") return;
      await act(async () => {
        await result.current.orderDetails.retry();
      });
      expect(payloads).toEqual([
        { point_id: 1, order_id: 123 },
        { point_id: 1, order_id: 123 },
      ]);
      expect(result.current.orderDetails.error).toBe("");
    }
    expect(result.current.orderDetails.order.err_order.order_desc).toBe("Обращение клиента");
  },
);

test("CON-H23 a failed full-rating refresh can retry without reverting sort or requesting a list page", async () => {
  const { result } = renderContest();
  await ready(result);
  act(() => result.current.changeSort("employee_name", "desc"));
  expect(calls()).toHaveLength(1);
  respond = () => ({ st: false, text: "Рейтинг недоступен" });
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.error).toContain("Рейтинг недоступен"));
  respond = () => list();
  act(() => result.current.retry());
  await ready(result);
  expect(calls()).toHaveLength(3);
  expect(calls()[2].data).toMatchObject({
    all_participants: true,
    sort_by: "rank",
    sort_dir: "asc",
  });
  expect(result.current.sortBy).toBe("employee_name");
  expect(result.current.sortDir).toBe("desc");
  expect(calls()[2].data).not.toHaveProperty("page");
});

test("CON-H24 failed employee catalog can retry without hiding the already loaded main result", async () => {
  const { result } = await renderCatalog();
  respond = () => ({ st: false, text: "Список сотрудников недоступен" });
  await act(async () => {
    await result.current.loadParticipants();
  });
  expect(result.current.participants.error).toContain("Список сотрудников недоступен");
  expect(result.current.data.rows[0].rank).toBe(8);
  respond = () => legacyList();
  await act(async () => {
    await result.current.loadParticipants();
  });
  expect(result.current.participants.error).toBe("");
  expect(result.current.participants.options).toHaveLength(1);
});

test("CON-H25 changing shared context clears a previous employee filter rather than hiding it", async () => {
  const { result, rerender, props } = renderContest();
  await ready(result);
  act(() => result.current.changeEmployee(7));
  const changed = { ...sharedFilters, date_end: "2026-09-03" };
  rerender({ ...props, filters: changed });
  await waitFor(() => expect(result.current.draft.employee_id).toBeNull());
  await act(async () => {
    result.current.apply(changed);
  });
  await waitFor(() => expect(calls()).toHaveLength(2));
  expect(calls()[1].data).not.toHaveProperty("employee_id");
});

test.each([{ date_start: "2026-08-31" }, { date_end: "2026-12-08" }, { date_end: "2027-01-01" }])(
  "CON-D06 list and catalog reject campaign-external draft %j",
  async (extra) => {
    const { result, rerender, props } = renderContest();
    await ready(result);
    const filters = { ...sharedFilters, ...extra };
    rerender({ ...props, filters });
    await act(async () => {
      await result.current.apply(filters);
      await result.current.loadParticipants();
    });
    expect(calls()).toHaveLength(1);
    expect(result.current.validationError).toContain(
      "Выберите даты конкурса с 01.09.2026 по 07.12.2026 включительно.",
    );
    expect(result.current.participants.validationError).toContain("Выберите даты конкурса");
  },
);

test("CON-D07 details and list retry recheck current Samara bounds before every request", async () => {
  const { result } = renderContest();
  await ready(result);
  vi.setSystemTime(new Date("2026-08-31T08:00:00Z"));
  await act(async () => {
    await result.current.openDetails(participant());
    await result.current.retry();
  });
  expect(calls("get_contest_details")).toHaveLength(0);
  expect(calls()).toHaveLength(1);
  expect(result.current.detail.validationError).toContain("Конкурс начинается");
  expect(result.current.validationError).toContain("Конкурс начинается");
});

test("CON-D08 stale bootstrap current_end does not freeze tomorrow's Samara date", async () => {
  const { result, rerender, props } = renderContest();
  await ready(result);
  vi.setSystemTime(new Date("2026-12-07T20:01:00Z"));
  const filters = { ...sharedFilters, date_start: "2026-12-08", date_end: "2026-12-08" };
  rerender({ ...props, filters });
  await act(async () => {
    await result.current.apply(filters);
  });
  await waitFor(() => expect(calls()).toHaveLength(2));
  expect(calls()[1].data).toMatchObject({ date_start: "2026-12-08", date_end: "2026-12-08" });
});

test("CON-D09 entering contest clips inherited dates; returning keeps common dates and allows old tabs outside campaign", async () => {
  respondBootstrap = () => {
    const response = bootstrap(true);
    const range = { period_type: "custom", date_start: "2026-08-31", date_end: "2026-09-02" };
    return { ...response, defaults: { ...response.defaults, ...range }, period_presets: [range] };
  };
  const { result } = renderHook(() => useCafePerformanceController());
  await waitFor(() => expect(useCafePerformanceStore.getState().bootstrapped).toBe(true));
  expect(calls("get_dashboard")[0].data.date_start).toBe("2026-08-31");
  act(() => result.current.setTab(5));
  await waitFor(() => expect(calls()).toHaveLength(1));
  expect(calls()[0].data).toMatchObject({ date_start: "2026-09-01", date_end: "2026-09-02" });
  act(() => result.current.setTab(0));
  await waitFor(() => expect(calls("get_dashboard")).toHaveLength(2));
  expect(calls("get_dashboard")[1].data.date_start).toBe("2026-09-01");
  expect(result.current.filters.date_start).toBe("2026-09-01");
  act(() => result.current.handleFilterChange("date_start", "2026-08-31"));
  await act(async () => {
    await result.current.handleApply();
  });
  expect(calls("get_dashboard").at(-1).data.date_start).toBe("2026-08-31");
});

test("CON-D10 current-day first entry stays one day and old presets remain unrestricted after leaving contest", async () => {
  respondBootstrap = () => {
    const response = bootstrap(true);
    const range = { period_type: "day", date_start: "2026-12-07", date_end: "2026-12-07" };
    return { ...response, defaults: { ...response.defaults, ...range }, period_presets: [range] };
  };
  const { result } = renderHook(() => useCafePerformanceController());
  await waitFor(() => expect(useCafePerformanceStore.getState().bootstrapped).toBe(true));
  act(() => result.current.setTab(5));
  await waitFor(() => expect(calls()).toHaveLength(1));
  expect(calls()[0].data).toMatchObject({ date_start: "2026-12-07", date_end: "2026-12-07" });
  vi.setSystemTime(new Date("2027-01-03T08:00:00Z"));
  act(() => result.current.handleFilterChange("period_type", "week"));
  expect(result.current.filters).toMatchObject({
    date_start: "2026-12-25",
    date_end: "2026-12-31",
  });
  act(() => result.current.setTab(1));
  act(() => result.current.handleFilterChange("period_type", "day"));
  expect(result.current.filters).toMatchObject({
    date_start: "2027-01-03",
    date_end: "2027-01-03",
  });
  await act(async () => {
    await result.current.handleApply();
  });
  expect(calls("get_kitchen").at(-1).data).toMatchObject({
    date_start: "2027-01-03",
    date_end: "2027-01-03",
  });
});

test("CON-S06 campaign participation cannot grant a cafe missing from the user's module catalog", async () => {
  const { result } = renderContest();
  await ready(result);
  await act(async () => {
    await result.current.apply({ ...sharedFilters, point_list: [{ id: 3 }] });
  });
  expect(calls()).toHaveLength(1);
  expect(result.current.validationError).toContain("Выберите кафе, участвующие в конкурсе");
});

test("CON-F01 local list, catalog and details validation stays separate from a request failure", async () => {
  const { result } = renderContest();
  await ready(result);
  await act(async () => {
    await result.current.apply({ ...sharedFilters, point_list: [] });
  });
  expect(result.current.validationError).toContain("Выберите кафе");
  expect(result.current.error).toBe("");
  expect(calls()).toHaveLength(1);
  vi.setSystemTime(new Date("2026-08-31T08:00:00Z"));
  await act(async () => {
    await result.current.openDetails(participant());
    await result.current.loadParticipants();
  });
  expect(result.current.detail.error).toBe("");
  expect(result.current.detail.validationError).toContain("Конкурс начинается");
  expect(result.current.participants.error).toBe("");
  expect(result.current.participants.validationError).toContain("Конкурс начинается");
  expect(calls()).toHaveLength(1);
  expect(calls("get_contest_details")).toHaveLength(0);
  vi.setSystemTime(new Date("2026-12-07T08:00:00Z"));
  await act(async () => {
    await result.current.retryDetails();
  });
  expect(result.current.detail.data?.st).toBe(true);
  expect(result.current.detail.validationError).toBe("");
});

test.each([
  ["list", "Не удалось загрузить конкурс."],
  ["catalog", "Не удалось загрузить участников."],
  ["details", "Не удалось загрузить детализацию."],
])(
  "CON-E01 %s transport exception is a Russian fallback and remains retryable",
  async (channel, fallback) => {
    let failingMethod = "";
    const api = vi.fn(async (method, payload) => {
      if (method === failingMethod) throw new Error("Request failed with status code 500");
      if (method === "get_contest_details") return details();
      return payload.all_participants ? list() : legacyList();
    });
    const props = {
      api,
      config,
      points,
      active: true,
      bootstrapped: true,
      filters: sharedFilters,
      appliedFilters: sharedFilters,
      onApplyFilters: vi.fn(),
    };
    const { result, rerender } = renderHook((input) => useContestController(input), {
      initialProps: props,
    });
    await ready(result);
    if (channel === "catalog")
      rerender({ ...props, filters: { ...sharedFilters, date_end: "2026-09-03" } });
    failingMethod = channel === "details" ? "get_contest_details" : "get_contest";
    await act(async () => {
      if (channel === "list") result.current.retry();
      else if (channel === "catalog") await result.current.loadParticipants();
      else await result.current.openDetails(participant());
    });
    const failureText = () =>
      channel === "list"
        ? result.current.error
        : channel === "catalog"
          ? result.current.participants.error
          : result.current.detail.error;
    await waitFor(() => expect(failureText()).toBe(fallback));
    expect(failureText()).not.toContain("Request failed with status code 500");
    if (channel === "catalog") expect(result.current.data.rows[0].rank).toBe(8);
    if (channel === "details") expect(result.current.detail.open).toBe(true);
    failingMethod = "";
    await act(async () => {
      if (channel === "list") result.current.retry();
      else if (channel === "catalog") await result.current.loadParticipants();
      else await result.current.retryDetails();
    });
    await waitFor(() => expect(failureText()).toBe(""));
    if (channel === "list") await ready(result);
    else if (channel === "catalog") expect(result.current.participants.loaded).toBe(true);
    else expect(result.current.detail.data?.st).toBe(true);
  },
);
