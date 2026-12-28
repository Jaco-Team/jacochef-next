import { beforeEach, expect, test, vi } from "vitest";

beforeEach(() => vi.setSystemTime(new Date("2026-12-07T10:00:00+04:00")));
import {
  COURIER_TIME_RATINGS,
  CONTEST_NOMINATIONS,
  buildContestDetailsPayload,
  buildContestParticipants,
  buildContestPayload,
  contestBaseKey,
  contestQueryKey,
  formatContestDuration,
  formatContestNumber,
  formatContestWorkload,
  getContestMetrics,
  validateContestFilters,
  contestHoursShortfall,
  formatContestClock,
  sortContestRows,
} from "@/components/bi/cafe_performance/contest/model";

const filters = {
  date_start: "2026-09-01",
  date_end: "2026-09-02",
  point_list: [{ id: 2, name: "Cafe", base: "ignored" }, { id: 1 }],
  nomination: "kitchen_load",
  employee_id: null,
};

test("CON-U01 known nominations use their own documented metrics", () => {
  expect(CONTEST_NOMINATIONS.map((item) => item.id)).toEqual([
    "kitchen_load",
    "quality",
    "manager_speed",
    "courier",
  ]);
  expect(getContestMetrics("kitchen_load").map((item) => item.key)).toEqual(
    expect.arrayContaining([
      "cook_seconds",
      "worked_seconds",
      "workload_min_per_hour",
      "worked_days",
    ]),
  );
  expect(getContestMetrics("courier").map((item) => item.key)).toEqual(
    expect.arrayContaining(["delivered_orders", "confirmed_errors", "waiting_remarks"]),
  );
  expect(getContestMetrics("manager_speed").map((item) => item.key)).toEqual(
    expect.arrayContaining(["orders_over_40", "handoff_avg_seconds"]),
  );
});

test.each([null, undefined, NaN, Infinity, true, false, [], {}, " ", ""])(
  "CON-U02 unknown number %s is not formatted as zero",
  (value) => {
    expect(formatContestNumber(value)).toBe("—");
    expect(formatContestDuration(value)).toBe("—");
  },
);

test("CON-U03 confirmed zero and more than a day of work stay distinct from unknown", () => {
  expect(formatContestNumber(0)).toBe("0");
  expect(formatContestDuration(0)).not.toBe("—");
  const duration = formatContestDuration(98100);
  expect(duration).toContain("27");
  expect(duration).toContain("15");
});

test("CON-U04 list payload strips UI/source fields and uses explicit API page numbering", () => {
  const payload = buildContestPayload(
    { ...filters, category_ids: [14], stage_type: "PACK", period_type: "week" },
    { page: 2, perPage: 25, sortBy: "employee_name", sortDir: "desc" },
  );
  expect(payload).toEqual({
    date_start: "2026-09-01",
    date_end: "2026-09-02",
    point_list: [{ id: 2 }, { id: 1 }],
    nomination: "kitchen_load",
    sort_by: "employee_name",
    sort_dir: "desc",
    page: 3,
    per_page: 25,
  });
});

test("CON-U05 employee filtering is represented by ID without changing a rank client-side", () => {
  expect(buildContestPayload({ ...filters, employee_id: 7 }, {}).employee_id).toBe(7);
  expect(buildContestPayload(filters, {})).not.toHaveProperty("employee_id");
});

test("CON-U04F main list requests every participant without inheriting list page fields", () => {
  const payload = buildContestPayload(filters, {
    allParticipants: true,
    page: 7,
    perPage: 25,
    sortBy: "employee_name",
    sortDir: "desc",
  });
  expect(payload).toEqual({
    date_start: "2026-09-01",
    date_end: "2026-09-02",
    point_list: [{ id: 2 }, { id: 1 }],
    nomination: "kitchen_load",
    sort_by: "employee_name",
    sort_dir: "desc",
    all_participants: true,
  });
  expect(buildContestPayload(filters, { page: 1, perPage: 200 })).toMatchObject({
    page: 2,
    per_page: 200,
  });
  expect(buildContestPayload(filters, { page: 1, perPage: 200 })).not.toHaveProperty(
    "all_participants",
  );
});

test("CON-U06 detail payload fixes cafe/employee and optional date inside the applied period", () => {
  expect(
    buildContestDetailsPayload(
      filters,
      { point_id: 2, employee_id: 7, name: "ignored" },
      { page: 1, perPage: 25, date: "2026-09-01" },
    ),
  ).toEqual({
    date_start: "2026-09-01",
    date_end: "2026-09-02",
    point_id: 2,
    employee_id: 7,
    nomination: "kitchen_load",
    sort_by: "date",
    sort_dir: "asc",
    page: 2,
    per_page: 25,
    date: "2026-09-01",
  });
});

test.each([
  { date_start: null },
  { date_start: "2026-02-30" },
  { date_end: "2026-08-31" },
  { point_list: [] },
  { point_list: [{ id: 0 }] },
  { date_start: "2025-01-01", date_end: "2026-09-01" },
])("CON-U07 invalid filter %j returns a validation reason", (extra) => {
  expect(validateContestFilters({ ...filters, ...extra })).not.toBe("");
});

test("CON-U08 technical interval limits do not permit dates outside the contest campaign", () => {
  expect(
    validateContestFilters({ ...filters, date_start: "2026-12-31", date_end: "2027-01-01" }),
  ).not.toBe("");
  expect(
    validateContestFilters({ ...filters, date_start: "2026-01-01", date_end: "2027-01-01" }),
  ).not.toBe("");
});

test("CON-U09 cache identity changes with query-relevant data and ignores cafe display names", () => {
  expect(contestBaseKey(filters)).toBe(
    contestBaseKey({ ...filters, point_list: [{ id: 2, name: "renamed" }, { id: 1 }] }),
  );
  const payload = buildContestPayload(filters, {});
  for (const extra of [
    { nomination: "quality" },
    { employee_id: 7 },
    { page: 2 },
    { sort_dir: "desc" },
    { date_end: "2026-09-03" },
  ]) {
    expect(contestQueryKey(payload)).not.toBe(contestQueryKey({ ...payload, ...extra }));
  }
});

test("CON-U10 participants retain historical people and distinguish same names by known cafe or role", () => {
  const options = buildContestParticipants([
    { employee_id: 7, employee_name: "Иванов Иван", point_name: "Кафе А", role: "Повар" },
    { employee_id: 7, employee_name: "Иванов Иван", point_name: "Кафе Б", role: "Кассир" },
    { employee_id: 8, employee_name: "Иванов Иван", point_name: "Кафе А", role: "Уволенный повар" },
  ]);
  expect(options).toHaveLength(2);
  expect(options.map((item) => item.id).sort()).toEqual([7, 8]);
  const first = options.find((item) => item.id === 7);
  expect(first.label).not.toBe(options.find((item) => item.id === 8).label);
  expect(first.label).not.toMatch(/ID|#7|№7/);
});

test("CON-C02 ordinary names stay short and identical contexts retain distinct internal IDs", () => {
  const options = buildContestParticipants([
    { employee_id: 7, employee_name: "Иванов Иван", point_name: "Ленинградская 47", role: "Повар" },
    { employee_id: 8, employee_name: "Петров Пётр", point_name: "Кафе А", role: "Повар" },
    { employee_id: 9, employee_name: "Петров Пётр", point_name: "Кафе Б", role: "Повар" },
    { employee_id: 10, employee_name: "Сидоров Семён", point_name: "Кафе А", role: "Повар" },
    { employee_id: 11, employee_name: "Сидоров Семён", point_name: "Кафе А", role: "Кассир" },
    { employee_id: 12, employee_name: "Смирнов Сергей", point_name: "Кафе А", role: "Повар" },
    { employee_id: 13, employee_name: "Смирнов Сергей", point_name: "Кафе А", role: "Повар" },
  ]);
  expect(options.find((item) => item.id === 7).label).toBe("Иванов Иван");
  expect(options.find((item) => item.id === 8).label).toContain("Кафе А");
  expect(options.find((item) => item.id === 9).label).toContain("Кафе Б");
  expect(options.find((item) => item.id === 10).label).toContain("Повар");
  expect(options.find((item) => item.id === 11).label).toContain("Кассир");
  const identical = options.filter((item) => item.name === "Смирнов Сергей");
  expect(identical.map((item) => item.id)).toEqual([12, 13]);
  expect(identical[0].label).toBe(identical[1].label);
  for (const option of options) expect(option.label).not.toMatch(/ID|#[0-9]|№[0-9]/);
});

test("CON-C11 server-generated numeric placeholders do not become employee display names", () => {
  const options = buildContestParticipants([
    { employee_id: 9, employee_name: "Сотрудник #9", point_name: "Кафе А", role: "Повар" },
  ]);
  expect(options).toHaveLength(1);
  expect(options[0].id).toBe(9);
  expect(options[0].name).toBe("Сотрудник");
  expect(options[0].label).toBe("Сотрудник");
});

test("CON-C12 reversed cafe-role assignments distinguish identical names even with identical cafe and role sets", () => {
  const options = buildContestParticipants([
    { employee_id: 21, employee_name: "Тестов Тест", point_name: "Кафе А", role: "Повар" },
    { employee_id: 21, employee_name: "Тестов Тест", point_name: "Кафе Б", role: "Кассир" },
    { employee_id: 22, employee_name: "Тестов Тест", point_name: "Кафе А", role: "Кассир" },
    { employee_id: 22, employee_name: "Тестов Тест", point_name: "Кафе Б", role: "Повар" },
  ]);
  expect(options.map((item) => item.id)).toEqual([21, 22]);
  expect(options[0].label).not.toBe(options[1].label);
  for (const option of options) {
    expect(option.label).toMatch(/Кафе [АБ]/);
    expect(option.label).toMatch(/Повар|Кассир/);
    expect(option.label).not.toMatch(/ID|#[0-9]|№[0-9]/);
  }
});

test("CON-U11 manual dates pass through unchanged even when contest metadata contains a different period", () => {
  expect(
    buildContestPayload(
      {
        ...filters,
        date_start: "2026-11-25",
        date_end: "2026-11-26",
        period: { date_start: "2026-09-01", date_end: "2026-12-31", current_end: "2026-12-07" },
      },
      {},
    ),
  ).toMatchObject({
    date_start: "2026-11-25",
    date_end: "2026-11-26",
  });
});

test.each([
  [25, "25,00"],
  [0, "0,00"],
  [25.125, "25,13"],
  [null, "—"],
])(
  "CON-U12 workload %s uses exactly two decimals without turning unknown into zero",
  (value, expected) => {
    expect(formatContestWorkload(value)).toBe(expected);
  },
);

test.each([
  "rank",
  "cook_seconds",
  "worked_seconds",
  "workload_min_per_hour",
  "worked_days",
  "confirmed_errors",
  "confirmed_remarks",
])("CON-U13 rating %s sorts raw numeric values with unknown last in both directions", (field) => {
  const row = (id, value) => ({
    point_id: 1,
    employee_id: id,
    employee_name: `Person ${id}`,
    rank: field === "rank" ? value : id + 20,
    metrics: { [field]: value },
  });
  const rows = [row(3, null), row(2, 100), row(1, 20), row(4, 0)];
  const before = structuredClone(rows);
  expect(sortContestRows(rows, field, "asc").map((item) => item.employee_id)).toEqual([4, 1, 2, 3]);
  expect(sortContestRows(rows, field, "desc").map((item) => item.employee_id)).toEqual([
    2, 1, 4, 3,
  ]);
  expect(rows).toEqual(before);
});

test.each(COURIER_TIME_RATINGS)("CON-U15 $id puts the shortest average first and missing values last", ({ id, average }) => {
  const row = (id, rank, seconds) => ({ point_id: 1, employee_id: id, employee_name: `К${id}`, rank, metrics: { [average]: seconds } });
  const rows = [row(1, null, null), row(2, null, 900), row(3, null, 300), row(4, 1, 1200)];
  expect(sortContestRows(rows, "rank", "asc", id).map((item) => item.employee_id)).toEqual([4, 3, 2, 1]);
});

test("CON-U16 the hours shortfall is read only from its own sentence and clock values never show 60 seconds", () => {
  expect(contestHoursShortfall("Есть подтверждённые ошибки. Отработано 45 ч, для участия нужно больше 168 ч.")).toEqual({
    text: "Отработано 45 ч, для участия нужно больше 168 ч.",
    caption: "45 из 168 ч",
  });
  expect(contestHoursShortfall("Есть подтверждённые ошибки.")).toBeNull();
  expect(contestHoursShortfall(null)).toBeNull();
  expect(contestHoursShortfall("Другая причина.", [
    { month: "2026-09", status: "shortfall", seconds: 0 },
    { month: "2026-10", status: "shortfall", seconds: 6000 },
    { month: "2026-11", status: "unknown", seconds: null },
    { month: "2026-12", status: "open", seconds: 0 },
  ], 168)?.caption).toBe("Сентябрь · 0 ч из 168 ч · Октябрь · 1 ч 40 мин из 168 ч");
  expect([1130.6, 1199.7, 3725, 0, null, -1].map(formatContestClock)).toEqual(["18:51", "20:00", "62:05", "0:00", "—", "—"]);
});

test("monthly shortfalls use server totals, including unknown totals and previous snapshots", () => {
  expect(contestHoursShortfall(null, [
    { month: "2026-09", status: "shortfall", seconds: 0, qualifying_seconds: 12 * 3600 },
    { month: "2026-10", status: "shortfall", seconds: 3600, qualifying_seconds: null },
    { month: "2026-11", status: "shortfall", seconds: 3600 },
    { month: "2026-12", status: "met", seconds: 0, qualifying_seconds: 168 * 3600 },
  ], 168)?.caption).toBe("Сентябрь · 12 ч из 168 ч · Октябрь · — из 168 ч · Ноябрь · 1 ч из 168 ч");
});

test("CON-U14 kitchen sort preserves cafe groups, ranks, long durations and precision beyond displayed decimals", () => {
  const rows = [
    {
      point_id: 2,
      employee_id: 90,
      employee_name: "Other cafe",
      rank: 1,
      metrics: { worked_seconds: 1, workload_min_per_hour: 99 },
    },
    {
      point_id: 1,
      employee_id: 7,
      employee_name: "Long shift",
      rank: 8,
      metrics: { worked_seconds: 98100, workload_min_per_hour: 30.004 },
    },
    {
      point_id: 1,
      employee_id: 8,
      employee_name: "Short shift",
      rank: 3,
      metrics: { worked_seconds: 7200, workload_min_per_hour: 30.003 },
    },
  ];
  expect(formatContestWorkload(rows[1].metrics.workload_min_per_hour)).toBe(
    formatContestWorkload(rows[2].metrics.workload_min_per_hour),
  );
  for (const field of ["worked_seconds", "workload_min_per_hour"]) {
    expect(
      sortContestRows(rows, field, "asc").map((item) => [item.employee_id, item.rank]),
    ).toEqual([
      [8, 3],
      [7, 8],
      [90, 1],
    ]);
    expect(
      sortContestRows(rows, field, "desc").map((item) => [item.employee_id, item.rank]),
    ).toEqual([
      [7, 8],
      [8, 3],
      [90, 1],
    ]);
  }
});

test.each(["asc", "desc"])(
  "CON-U15 kitchen ties use name and numeric ID ascending and retain identical keys in source order (%s)",
  (direction) => {
    const rows = [
      {
        point_id: 1,
        employee_id: 100,
        employee_name: "Beta",
        rank: 5,
        metrics: { cook_seconds: 60 },
      },
      {
        point_id: 1,
        employee_id: 10,
        employee_name: "Alpha",
        rank: 2,
        metrics: { cook_seconds: 60 },
        tag: "first",
      },
      {
        point_id: 1,
        employee_id: 2,
        employee_name: "Alpha",
        rank: 2,
        metrics: { cook_seconds: 60 },
      },
      {
        point_id: 1,
        employee_id: 10,
        employee_name: "Alpha",
        rank: 2,
        metrics: { cook_seconds: 60 },
        tag: "second",
      },
    ];
    const sorted = sortContestRows(rows, "cook_seconds", direction);
    expect(sorted.map((item) => item.employee_id)).toEqual([2, 10, 10, 100]);
    expect(sorted.filter((item) => item.employee_id === 10).map((item) => item.tag)).toEqual([
      "first",
      "second",
    ]);
    expect(
      sortContestRows(rows, "employee_name", direction).map((item) => item.employee_id),
    ).toEqual(direction === "asc" ? [2, 10, 10, 100] : [100, 2, 10, 10]);
  },
);

test.each([
  ["courier", [["А", null, { delivered_orders: 4 }], ["Б", 1, { delivered_orders: 10 }], ["В", null, { delivered_orders: 1635 }], ["Г", null, { delivered_orders: null }]], ["Б", "В", "А", "Г"]],
  ["kitchen_load", [["А", null, { workload_min_per_hour: 20 }], ["Б", null, { workload_min_per_hour: 45 }], ["В", 1, { workload_min_per_hour: 40 }]], ["В", "Б", "А"]],
  ["quality", [["А", null, { confirmed_errors: 2, worked_days: 9 }], ["Б", null, { confirmed_errors: 1, worked_days: 3 }], ["В", null, { confirmed_errors: 1, worked_days: 8 }]], ["В", "Б", "А"]],
  ["manager_speed", [["А", null, { orders_over_40: 3, responsible_days: 3 }], ["Б", null, { orders_over_40: 1, responsible_days: 4 }], ["В", null, { orders_over_40: null, responsible_days: 2 }]], ["Б", "А", "В"]],
])("%s keeps places first and orders participants without a place by the nomination metric", (nomination, items, expected) => {
  const rows = items.map(([employee_name, rank, metrics], index) => ({
    point_id: 1, employee_id: index + 1, employee_name, rank, metrics,
  }));
  expect(sortContestRows(rows, "rank", "asc", nomination).map((row) => row.employee_name)).toEqual(expected);
  expect(sortContestRows(rows, "employee_name", "asc", nomination).map((row) => row.employee_name)).toEqual(
    [...items.map(([name]) => name)].sort(),
  );
});
