import { expect, test, vi } from "vitest";
import { fireEvent, renderWithProviders, screen, within } from "../../render";
import ContestTab from "@/components/bi/cafe_performance/tabs/ContestTab";
import { details, list, metadata, participant, points, uiContest } from "./fixtures";

function showRating(nomination, rows, { point, ...overrides } = {}) {
  const filters = { nomination, employee_id: null };
  const contest = uiContest({
    draft: filters,
    applied: { ...uiContest().applied, ...filters },
    data: list({
      rows,
      meta: {
        nomination,
        points: [{ ...metadata().points[0], participants_count: rows.length, ...point }],
      },
    }),
    openDetails: vi.fn(),
    closeDetails: vi.fn(),
    changeDetailDate: vi.fn(),
    changeSort: vi.fn(),
    ...overrides,
  });
  const onOrderOpen = vi.fn();
  const view = (detail) => (
    <ContestTab contest={{ ...contest, detail }} onOrderOpen={onOrderOpen} />
  );
  const { rerender } = renderWithProviders(view(contest.detail));
  const showDetail = (summary, data, extra = {}) => {
    rerender(view({ ...contest.detail, open: true, employee: summary, data, ...extra }));
    return within(screen.getByRole("dialog", { name: `Детализация: ${summary.employee_name}` }));
  };
  return { contest, showDetail, onOrderOpen };
}

const employeeButton = (row) => screen.getByRole("button", {
  name: `Подробнее: ${row.employee_name}, ${row.point_name}`,
});

test("the default podium honours server ranks, exposes the original row and preserves the sorted table", () => {
  const rows = [4, 3, 2, 1, null].map((rank, index) => participant({
    employee_id: 35 + index,
    employee_name: `Повар ${index + 1}`,
    rank,
  }));
  const { contest } = showRating("kitchen_load", rows, { sortDir: "desc" });
  const leaders = within(screen.getByRole("group", { name: "Пьедестал" }));
  expect(leaders.getAllByRole("button")).toEqual([rows[2], rows[3], rows[1]].map(employeeButton));
  expect(employeeButton(rows[3])).toHaveTextContent("30,00");
  expect(employeeButton(rows[3])).toHaveTextContent("мин/ч");
  const others = within(screen.getByRole("group", { name: "Остальные участники" }));
  expect(others.getAllByRole("button")).toEqual([rows[0], rows[4]].map(employeeButton));
  expect(employeeButton(rows[4])).toHaveTextContent("Без места");
  for (const row of rows) {
    fireEvent.click(employeeButton(row));
    expect(contest.openDetails).toHaveBeenLastCalledWith(row);
  }
  fireEvent.click(screen.getByRole("button", { name: "Таблица", pressed: false }));
  const table = within(screen.getByRole("table", { name: `Участники: ${points[0].name}` }));
  expect(table.getAllByRole("button", { name: /^Подробнее:/ })).toEqual(rows.map(employeeButton));
  fireEvent.click(screen.getByRole("button", { name: "Пьедестал", pressed: false }));
  expect(screen.getByRole("group", { name: "Пьедестал" })).toBeVisible();
  expect(contest.changeSort).not.toHaveBeenCalled();
});

test("quality ties include every employee with a medal and leave skipped places empty", () => {
  const rows = [1, 1, 3, 3, 5].map((rank, index) => participant({
    employee_id: 10 + index,
    employee_name: `Сотрудник ${index + 1}`,
    rank,
    metrics: { worked_days: rank === 1 ? 21 : rank === 3 ? 17 : 10, confirmed_errors: 0 },
  }));
  showRating("quality", rows);
  const leaders = within(screen.getByRole("group", { name: "Пьедестал" }));
  expect(leaders.getAllByRole("button")).toHaveLength(4);
  expect(leaders.getAllByText("1 место")).toHaveLength(2);
  expect(leaders.queryByText("2 место")).not.toBeInTheDocument();
  expect(leaders.getAllByText("3 место")).toHaveLength(2);
  expect(employeeButton(rows[0])).toHaveTextContent("21");
  expect(employeeButton(rows[0])).toHaveTextContent("0 ошибок");
});

test("only the applied cafe has podium participants, a filtered rank of eight stays eight", () => {
  const other = participant({ point_id: 2, point_name: points[1].name, rank: 1 });
  const filtered = participant();
  showRating("kitchen_load", [filtered, other], {
    data: list({ rows: [filtered, other] }),
    applied: { ...uiContest().applied, employee_id: filtered.employee_id },
    draft: { nomination: "kitchen_load", employee_id: filtered.employee_id },
  });
  expect(screen.queryByRole("group", { name: "Пьедестал" })).not.toBeInTheDocument();
  expect(employeeButton(filtered)).toHaveAccessibleDescription(/8 место/);
  fireEvent.click(screen.getByRole("tab", { name: points[1].name }));
  expect(employeeButton(other)).toHaveAccessibleDescription(/1 место/);
  expect(screen.getAllByRole("button", { name: /^Подробнее:/ })).toHaveLength(1);
});

test("one courier coverage banner separates unknown remarks, unknown errors and an explicit zero", () => {
  const rows = [0, null].map((confirmed_errors, i) => participant({
    rank: i + 1,
    employee_id: 20 + i,
    employee_name: `Курьер ${i + 1}`,
    role: "Курьер",
    eligibility: "pending",
    metrics: { delivered_orders: 604 - i, confirmed_errors, waiting_remarks: null },
  }));
  const warning = {
    code: "remark_coverage_unconfirmed",
    message: "Полнота замечаний об ожидании не подтверждена.",
    point_id: 1,
  };
  showRating("courier", rows, { point: { warnings: [warning], is_preliminary: true } });
  const banner = screen.getByRole("button", { name: "Данные расчёта", expanded: false });
  expect(banner).toHaveTextContent("Предварительный рейтинг");
  expect(banner).toHaveTextContent(/Замечания об ожидании/);
  expect(employeeButton(rows[0])).toHaveTextContent("604");
  expect(employeeButton(rows[0])).toHaveTextContent("0 ошибок");
  expect(employeeButton(rows[1])).toHaveTextContent("Ошибки требуют проверки");
  fireEvent.click(banner);
  expect(screen.getAllByText(warning.message)).toHaveLength(1);
});

const hoursReason = "Отработано 120 ч 20 мин, для участия нужно больше 168 ч.";

test("an open month leaves courier places visible across all three ratings", () => {
  const participation = { mode: "monthly", min_hours: 168, date_start: "2026-09-01", date_end: "2026-09-02" };
  const placed = { rank: 1, eligibility: "eligible", reason: "" };
  const row = participant({
    ...placed, role: "Курьер", by_avg_time: placed, by_time: placed,
    metrics: {
      delivered_orders: 58, confirmed_errors: 0, timed_orders: 58, radius_orders: 50,
      delivery_avg_seconds: 900, radius_avg_seconds: 800, participation_seconds: 7200,
      participation_months: [{ month: "2026-09", seconds: 7200, status: "open" }],
    },
  });
  const meta = metadata({
    nomination: "courier", participation, is_preliminary: true,
    points: [{ ...metadata().points[0], is_preliminary: true }],
  });
  showRating("courier", [row], { data: list({ rows: [row], meta }) });
  expect(screen.getByRole("button", { name: "Данные расчёта" })).toHaveTextContent(/Сентябрь учтён частично/);
  for (const name of ["По доставкам", "Среднее время", "Среднее время в радиусе"]) {
    fireEvent.click(screen.getByRole("button", { name }));
    expect(employeeButton(row)).toHaveAccessibleDescription(/1 место/);
  }
});

test.each([
  ["kitchen_load", false],
  ["quality", false],
  ["courier", false],
  ["kitchen_load", true],
])("%s uses the qualifying total and keeps vacation out of worked hours (mobile %s)", (nomination, mobile) => {
  if (mobile) {
    vi.stubGlobal("matchMedia", vi.fn((media) => ({
      matches: true, media, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })));
  }
  const participation = {
    mode: "monthly", min_hours: 168, vacation_hours_per_day: 12, date_start: "2026-09-01", date_end: "2026-12-17",
  };
  const row = participant({
    rank: null,
    eligibility: "ineligible",
    reason: "Октябрь 2026 г. — отработано 143 ч 59 мин, отпуск 24 ч, зачтено 167 ч 59 мин, для участия нужно не менее 168 ч.",
    metrics: {
      ...participant().metrics, delivered_orders: 58, confirmed_errors: 0,
      participation_seconds: 321 * 3600 - 60,
      participation_months: [
        { month: "2026-09", seconds: 96 * 3600, status: "met", vacation_days: 6, vacation_seconds: 72 * 3600,
          qualifying_seconds: 168 * 3600, vacation_shift_dates: ["2026-09-10", "2026-09-12"] },
        { month: "2026-10", seconds: 144 * 3600 - 60, status: "shortfall", vacation_days: 2, vacation_seconds: 24 * 3600,
          qualifying_seconds: 168 * 3600 - 60, vacation_shift_dates: [] },
        { month: "2026-11", seconds: 61 * 3600, status: "unknown", vacation_days: null, vacation_seconds: null,
          qualifying_seconds: null, vacation_shift_dates: null },
        { month: "2026-12", seconds: 20 * 3600, status: "open", vacation_days: 0, vacation_seconds: 0,
          qualifying_seconds: 20 * 3600, vacation_shift_dates: [] },
      ],
    },
  });
  const meta = metadata({ nomination, participation });
  const { showDetail } = showRating(nomination, [row], { data: list({ rows: [row], meta }) });
  expect(employeeButton(row)).toHaveTextContent("Без места · Октябрь · 167 ч 59 мин из 168 ч");
  const card = showDetail(row, details({ summary: row, meta }));
  const table = within(card.getByRole("table", { name: "Часы для допуска" }));
  expect(table.getByRole("row", { name: /Сентябрь.*96 ч.*6 дн. · 72 ч.*168 ч Норма выполнена/ })).toBeVisible();
  expect(table.getByRole("row", { name: /Октябрь.*143 ч 59 мин.*2 дн. · 24 ч.*167 ч 59 мин Не хватает часов/ })).toBeVisible();
  expect(table.getByRole("row", { name: /Ноябрь.*61 ч.*— — Часы не подтверждены/ })).toBeVisible();
  expect(table.getByRole("row", { name: /Декабрь.*20 ч.*0 дн. · 0 ч.*20 ч Неполный месяц/ })).toBeVisible();
  expect(card.getByText(/10\.09\.2026, 12\.09\.2026.*отпускные часы не начислены/)).toBeVisible();
  expect(card.getByRole("group", { name: "По графику с 01.09" })).toHaveTextContent("320 ч 59 мин");
  if (nomination === "kitchen_load")
    expect(card.getByRole("group", { name: "Отработано поваром" })).toHaveTextContent("54 ч 30 мин");
});

test("unavailable vacation data keeps the known schedule hours and leaves the total unknown", () => {
  const row = participant({
    rank: null,
    eligibility: "pending",
    metrics: {
      ...participant().metrics,
      participation_seconds: 110 * 3600,
      participation_months: [
        { month: "2026-09", seconds: 110 * 3600, status: "unknown", vacation_days: null, vacation_seconds: null,
          qualifying_seconds: null, vacation_shift_dates: null },
      ],
    },
  });
  const meta = metadata({
    participation: { mode: "monthly", min_hours: 168, vacation_hours_per_day: 12 },
    source_status: { participation_vacations: false },
  });
  const { showDetail } = showRating("kitchen_load", [row], { data: list({ rows: [row], meta }) });
  const card = showDetail(row, details({ summary: row, meta }));
  expect(card.getByRole("row", { name: /Сентябрь 110 ч — — Часы не подтверждены/ })).toBeVisible();
  expect(card.getByText(/График отсутствий недоступен/)).toBeVisible();
});

test.each(["kitchen_load", "quality", "courier"])("%s shows monthly schedule hours independently of the period metrics", (nomination) => {
  const participation = { mode: "monthly", min_hours: 168, date_start: "2026-09-01", date_end: "2026-12-17" };
  const row = participant({
    rank: null,
    eligibility: "ineligible",
    reason: "Октябрь 2026 г. — отработано 167 ч 59 мин, для участия нужно не менее 168 ч.",
    metrics: {
      ...participant().metrics, delivered_orders: 58, confirmed_errors: 0,
      participation_seconds: 355 * 3600 + 59 * 60,
      participation_months: [
        { month: "2026-09", seconds: 168 * 3600, status: "met" },
        { month: "2026-10", seconds: 168 * 3600 - 60, status: "shortfall" },
        { month: "2026-11", seconds: null, status: "unknown" },
        { month: "2026-12", seconds: 20 * 3600, status: "open" },
      ],
    },
  });
  const meta = metadata({ nomination, participation });
  const { showDetail } = showRating(nomination, [row], { data: list({ rows: [row], meta }) });
  expect(employeeButton(row)).toHaveTextContent("Без места · Октябрь · 167 ч 59 мин из 168 ч");
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  const table = within(screen.getByRole("table", { name: `Участники: ${points[0].name}` }));
  expect(table.getByRole("columnheader", { name: /По графику с 01.09/ })).toBeVisible();
  expect(table.getByText(row.reason)).toBeVisible();
  const card = showDetail(row, details({ summary: row, meta }));
  const months = within(card.getByRole("table", { name: "Часы по графику для допуска" }));
  expect(months.getByRole("row", { name: "Сентябрь 168 ч Норма выполнена" })).toBeVisible();
  expect(months.getByRole("row", { name: "Октябрь 167 ч 59 мин Не хватает часов" })).toBeVisible();
  expect(months.getByRole("row", { name: "Ноябрь — Часы не подтверждены" })).toBeVisible();
  expect(months.getByRole("row", { name: "Декабрь 20 ч Неполный месяц" })).toBeVisible();
  expect(card.getByRole("group", { name: "По графику с 01.09" })).toHaveTextContent("355 ч 59 мин");
  if (nomination === "kitchen_load")
    expect(card.getByRole("group", { name: "Отработано поваром" })).toHaveTextContent("54 ч 30 мин");
});

test.each([
  ["kitchen_load", { workload_min_per_hour: 45, worked_seconds: 433200, participation_seconds: 433200 }, "Без места · 120 из 168 ч"],
  ["quality", { worked_days: 11, confirmed_errors: 0, participation_seconds: 433200 }, "Без места · 120 из 168 ч"],
  ["quality", { worked_days: 11, confirmed_errors: 2, participation_seconds: 433200 }, "Без места · 2 ошибки · 120 из 168 ч"],
])("%s keeps people below the hours threshold in the list with their progress", (nomination, metrics, caption) => {
  const leader = participant({ rank: 1 });
  const row = participant({
    employee_id: 8, employee_name: "Петров Пётр", rank: null, eligibility: "ineligible", reason: hoursReason, metrics,
  });
  const { showDetail } = showRating(nomination, [leader, row]);
  expect(employeeButton(row)).toHaveTextContent(caption);
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  const table = within(screen.getByRole("table", { name: `Участники: ${points[0].name}` }));
  expect(table.getByText(new RegExp(hoursReason))).toBeVisible();
  expect(table.queryByRole("columnheader", { name: /с 01\.09/ }) !== null).toBe(nomination === "quality");
  fireEvent.click(screen.getByRole("button", { name: "Пьедестал" }));
  const card = showDetail({ ...row, metrics: { ...metrics, trainee_days: 3 } }, details({ summary: { ...row, metrics: { ...metrics, trainee_days: 3 } } }));
  expect(card.getByRole("group", { name: "Дней стажёром, не учтены" })).toHaveTextContent("3");
  expect(card.getByText(new RegExp(hoursReason))).toBeVisible();
});

test("a saved courier draft switches all three rankings from its own metrics", () => {
  const row = participant({
    rank: 3, role: "Курьер", by_avg_time: { rank: 2 }, by_time: { rank: 1 },
    metrics: { delivered_orders: 11, delivery_avg_seconds: 900, timed_orders: 10, radius_avg_seconds: 780, radius_orders: 7 },
  });
  const version = { id: 19, version: 1, status: "draft" };
  const { contest } = showRating("courier", [row], {
    applied: { ...uiContest().applied, nomination: "courier", point_list: [points[0]], version_id: version.id },
    data: list({ rows: [row], meta: { nomination: "courier", version } }),
  });
  for (const [name, rank] of [["По доставкам", 3], ["Среднее время", 2], ["Среднее время в радиусе", 1]]) {
    fireEvent.click(screen.getByRole("button", { name }));
    expect(employeeButton(row)).toHaveAccessibleDescription(new RegExp(`${rank} место`));
    fireEvent.click(employeeButton(row));
    expect(contest.openDetails).toHaveBeenLastCalledWith(expect.objectContaining({ rank }));
  }
});

test("the courier switch swaps places, admission and reasons without mixing the three ratings", () => {
  const courier = (id, name, rank, average, byTime, metrics) => participant({
    employee_id: id, employee_name: name, role: "Курьер", rank,
    ...(rank ? { eligibility: "eligible" } : { eligibility: "ineligible", reason: hoursReason }),
    by_avg_time: { eligibility: "eligible", reason: "", ...average },
    by_time: { eligibility: "eligible", reason: "", ...byTime },
    metrics: { confirmed_errors: 0, waiting_remarks: 0, worked_days: 20, participation_seconds: 720000, ...metrics },
  });
  const rows = [
    courier(1, "Быстрый Борис", 2, { rank: 2 }, { rank: 1 }, { delivered_orders: 900, delivery_avg_seconds: 2300, timed_orders: 899, radius_avg_seconds: 1130.6, radius_orders: 420 }),
    courier(2, "Частый Чеслав", 1, { rank: 1 }, { rank: 2 }, { delivered_orders: 1900, delivery_avg_seconds: 2210, timed_orders: 1900, radius_avg_seconds: 2046, radius_orders: 1175 }),
    courier(3, "Новый Никита", null, { rank: null, eligibility: "ineligible", reason: hoursReason },
      { rank: null, eligibility: "ineligible", reason: hoursReason },
      { delivered_orders: 80, delivery_avg_seconds: 700, timed_orders: 80, radius_avg_seconds: 600, radius_orders: 1, participation_seconds: 433200 }),
  ];
  const { contest, showDetail } = showRating("courier", rows, { point: { ranked_count: 2, by_avg_time_ranked_count: 2, by_time_ranked_count: 2 } });
  const names = () => screen.getAllByRole("button", { name: /^Подробнее:/ }).map((item) => item.getAttribute("aria-label").match(/: (\S+)/)[1]);
  expect(screen.getByRole("button", { name: "По доставкам", pressed: true })).toBeVisible();
  expect(names()).toEqual(["Частый", "Быстрый", "Новый"]);
  expect(employeeButton(rows[1])).toHaveTextContent("1 место");
  expect(employeeButton(rows[1])).toHaveTextContent("0 ошибок · в среднем 36:50 мин");
  expect(employeeButton(rows[2])).toHaveTextContent("Без места · 120 из 168 ч");

  fireEvent.click(screen.getByRole("button", { name: "Среднее время", pressed: false }));
  expect(employeeButton(rows[1])).toHaveTextContent("1 место");
  expect(employeeButton(rows[1])).toHaveTextContent("36:50");
  expect(employeeButton(rows[1])).toHaveTextContent("1 900 доставок");
  expect(employeeButton(rows[1])).not.toHaveTextContent("в радиусе");
  expect(employeeButton(rows[2])).toHaveTextContent("Без места · 120 из 168 ч");

  fireEvent.click(screen.getByRole("button", { name: "Среднее время в радиусе", pressed: false }));
  expect(contest.changeSort).toHaveBeenCalledWith("rank", "asc");
  expect(names()).toEqual(["Быстрый", "Частый", "Новый"]);
  expect(employeeButton(rows[0])).toHaveTextContent("1 место");
  expect(employeeButton(rows[0])).toHaveTextContent("18:51");
  expect(employeeButton(rows[0])).toHaveTextContent("420 доставок в радиусе");
  expect(employeeButton(rows[2])).toHaveTextContent("Без места · 120 из 168 ч");

  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  const table = within(screen.getByRole("table", { name: `Участники: ${points[0].name}` }));
  expect(table.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
    "Место", "Сотрудник", "Среднее время в радиусе", "Выполненные доставки", "Подтверждённые ошибки",
    "Замечания об ожидании", "Отработано курьером с 01.09", "Допуск и причина",
  ]);
  expect(table.getByText("Доставок — 420")).toBeVisible();
  expect(table.getByText(hoursReason)).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "По доставкам" }));
  expect(table.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
    "Место", "Сотрудник", "Выполненные доставки", "Подтверждённые ошибки", "Замечания об ожидании",
    "Среднее время", "Отработано курьером с 01.09", "Допуск и причина",
  ]);
  expect(table.getByText(hoursReason)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Среднее время", pressed: false }));
  expect(table.getByRole("columnheader", { name: "Среднее время" })).toBeVisible();
  expect(table.queryByRole("columnheader", { name: "Среднее время в радиусе" })).not.toBeInTheDocument();
  expect(table.getByText("Доставок — 899")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Среднее время в радиусе", pressed: false }));

  const card = showDetail(rows[2], details({ summary: rows[2] }));
  expect(card.getByRole("group", { name: "Место за весь период" })).toHaveTextContent("—");
  expect(card.getByRole("group", { name: "Среднее время в радиусе" })).toHaveTextContent("10 мин");
  expect(card.getByRole("group", { name: "Отработано курьером с 01.09" })).toHaveTextContent("120 ч 20 мин");
  expect(card.getByText(hoursReason)).toBeVisible();
});

test("the courier switch offers only the ratings present in the data", () => {
  const row = participant({ rank: 1, role: "Курьер", by_time: { rank: 1, eligibility: "eligible", reason: "" },
    metrics: { delivered_orders: 5, confirmed_errors: 0, waiting_remarks: 0, radius_avg_seconds: 600, radius_orders: 2 } });
  showRating("courier", [row]);
  const switcher = within(screen.getByRole("group", { name: "Рейтинг курьеров" }));
  expect(switcher.getAllByRole("button").map((item) => item.textContent)).toEqual(["По доставкам", "Среднее время в радиусе"]);
});

test("saved courier results without the time rating keep a single list", () => {
  const row = participant({ rank: 1, role: "Курьер", metrics: { delivered_orders: 5, confirmed_errors: 0, waiting_remarks: 0 } });
  showRating("courier", [row]);
  expect(screen.queryByRole("group", { name: "Рейтинг курьеров" })).not.toBeInTheDocument();
  expect(employeeButton(row)).toHaveTextContent("0 ошибок");
});

test("a draft nomination shows its own rules but keeps the applied metrics read-only in either view", () => {
  const row = participant({ rank: 1 });
  showRating("kitchen_load", [row], {
    dirty: true,
    draft: { nomination: "courier", employee_id: null },
  });
  expect(screen.getByRole("heading", { name: "Мастер логистики" })).toBeVisible();
  expect(screen.getByRole("status", { name: "Фильтры изменены" })).toHaveTextContent("Король кухни");
  expect(employeeButton(row)).toHaveTextContent("мин/ч");
  expect(employeeButton(row)).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  expect(employeeButton(row)).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  expect(screen.getByRole("region", { name: "Условия номинации «Мастер логистики»" })).toBeVisible();
});

test.each([
  ["courier", true, "По дням"],
  ["quality", true, "Смены"],
  ["quality", false, "Ошибки"],
])("%s with shifts=%s and no events opens %s without inventing error days", (nomination, withShifts, tab) => {
  const row = participant({
    rank: 1,
    role: nomination === "courier" ? "Курьер" : "Повар",
    metrics: { worked_days: 1, delivered_orders: 10, confirmed_errors: 0, waiting_remarks: null },
  });
  const { showDetail } = showRating(nomination, [row]);
  const dialog = showDetail(row, details({
    summary: row,
    days: nomination === "quality" ? [] : [{ date: "2026-09-01", delivered_orders: 10 }],
    shifts: withShifts ? details().shifts : [],
    rows: [],
    meta: metadata({ nomination, quality_remarks_included: false }),
  }));
  expect(dialog.getByRole("tab", { name: tab, selected: true })).toBeVisible();
  if (nomination === "quality") {
    expect(dialog.queryByRole("tab", { name: "По дням" })).not.toBeInTheDocument();
    if (withShifts) expect(dialog.getByRole("tabpanel", { name: "Смены" })).toHaveTextContent(/10:00.*18:00/);
  }
  fireEvent.click(dialog.getByRole("tab", { name: "Ошибки" }));
  const panel = dialog.getByRole("tabpanel", { name: "Ошибки" });
  expect(panel).toHaveTextContent("Подтверждённых ошибок за период нет.");
  if (nomination === "courier")
    expect(panel).toHaveTextContent(
      "Записей о замечаниях по курьеру нет. Реестр замечаний о долгом ожидании не утверждён, поэтому итог предварительный.",
    );
  else expect(panel).not.toHaveTextContent("Подтверждённых замечаний за период нет.");
});

test("kitchen drill-down switches from days to hours and stages and navigates only within the cafe", () => {
  const first = participant({ rank: 1 });
  const second = participant({ employee_id: 9, employee_name: "Петров Пётр", rank: 2 });
  const other = participant({ employee_id: 8, point_id: 2, point_name: points[1].name, rank: 1 });
  const { contest, showDetail } = showRating("kitchen_load", [second, other, first]);
  const source = details({ summary: first });
  const dialog = showDetail(first, source);
  expect(dialog.getByRole("button", { name: "Предыдущий участник" })).toBeDisabled();
  fireEvent.click(dialog.getByRole("button", { name: "Нагрузка за 01.09.2026" }));
  expect(contest.changeDetailDate).toHaveBeenCalledWith("2026-09-01");
  showDetail(first, source, { date: "2026-09-01" });
  expect(dialog.getByRole("table", { name: "Нагрузка по часам" })).toHaveTextContent("10:00");
  fireEvent.click(dialog.getByRole("tab", { name: "Этапы" }));
  expect(dialog.getByRole("table", { name: "Нагрузка по этапам" })).toHaveTextContent("27 ч 15 мин");
  fireEvent.click(dialog.getByRole("tab", { name: "Смены" }));
  expect(dialog.getByRole("tabpanel", { name: "Смены" })).toHaveTextContent(/10:00.*18:00/);
  fireEvent.click(dialog.getByRole("button", { name: "Следующий участник" }));
  expect(contest.openDetails).toHaveBeenCalledWith(second);
});

test("kitchen detail counts only cook-role load and shows the excluded part separately", () => {
  const row = participant({
    rank: 1,
    role: "Кассир / Повар",
    metrics: {
      cook_seconds: 3000, worked_seconds: 3600, workload_min_per_hour: 50, worked_days: 1,
      other_role_cook_seconds: 1500, no_shift_cook_seconds: 0,
    },
  });
  const { showDetail } = showRating("kitchen_load", [row]);
  const hour = (work_hour, stage1_sec, worked_sec, excluded) => ({
    date: "2026-09-01", work_hour, employee_id: row.employee_id, stage1_sec, stage2_sec: 0, pizza3_sec: 0,
    mentor1_sec: 0, mentor2_sec: 0, mentor_pizza3_sec: 0, worked_sec,
    ...(excluded ? {
      excluded_cook_seconds: excluded, excluded_reason: "other_role", other_role_seconds: 1800,
      excluded_types: { stage1_sec: excluded, stage2_sec: 0, pizza3_sec: 0, mentor1_sec: 0, mentor2_sec: 0, mentor_pizza3_sec: 0 },
    } : {}),
  });
  const data = details({
    summary: row,
    days: [{
      date: "2026-09-01", cook_seconds: 3000, other_role_cook_seconds: 1500, no_shift_cook_seconds: 0,
      worked_seconds: 3600, workload_min_per_hour: 50, load_status: "complete", hours_status: "complete",
      hours: [hour(10, 2400, 1800, 600), hour(11, 900, 0, 900), hour(12, 1200, 1800, 0)],
    }],
  });
  const dialog = showDetail(row, data);
  expect(dialog.getByRole("group", { name: "Нагрузка в другой роли, не учтена" })).toHaveTextContent("25 мин");
  expect(dialog.getByRole("table", { name: "Результаты по дням" })).toHaveTextContent("В другой роли: 25 мин");
  showDetail(row, data, { date: "2026-09-01" });
  const hours = dialog.getByRole("table", { name: "Нагрузка по часам" });
  expect(within(hours).getAllByRole("row")[1]).toHaveTextContent(/30 мин.*В другой роли: 10 мин/);
  expect(within(hours).getAllByRole("row")[2]).toHaveTextContent(/0 сек.*В другой роли: 15 мин/);
  fireEvent.click(dialog.getByRole("tab", { name: "Этапы" }));
  expect(dialog.getByRole("table", { name: "Нагрузка по этапам" })).toHaveTextContent("50 мин");
});

test("courier review events stay expanded and do not change admission", () => {
  const row = participant({
    rank: 1, role: "Курьер", eligibility: "pending",
    metrics: { worked_days: 1, delivered_orders: 10, confirmed_errors: 0, waiting_remarks: null },
  });
  const { showDetail } = showRating("courier", [row]);
  const dialog = showDetail(row, details({
    summary: row,
    days: [{ date: "2026-09-01", delivered_orders: 10 }],
    rows: [],
    events: [],
    unclassified_events: [{
      source: "err_orders", event_id: "case:5", order_id: 51, order_number: "51", event_date: "2026-09-01",
      confirmed_at: "2026-09-02 10:00:00", name: "Долгое ожидание", quantity: 1, kind: "error", waiting: true,
      reason: "Ошибка кухни; ответственность курьера требует проверки.",
    }],
    meta: metadata({ nomination: "courier" }),
  }));
  fireEvent.click(dialog.getByRole("tab", { name: "Ошибки" }));
  const panel = dialog.getByRole("tabpanel", { name: "Ошибки" });
  expect(panel).toHaveTextContent("Полнота замечаний об ожидании не подтверждена. Найденные записи — ниже.");
  expect(within(panel).getByText(/Требуют проверки, на допуск не влияют/).closest("details")).toHaveAttribute("open");
  expect(within(panel).getByRole("table", { name: "События курьера, требующие проверки" }))
    .toHaveTextContent(/Долгое ожидание.*Статистика ошибок.*Ошибка кухни; ответственность курьера требует проверки\./);
});

test("manager card shows violations per day and opens an off-page violation using the exact order", () => {
  const manager = participant({
    rank: 1, role: "Менеджер",
    metrics: { responsible_days: 8, orders_over_40: 1, handoff_avg_seconds: 900, measured_orders: 51 },
  });
  const { showDetail, onOrderOpen } = showRating("manager_speed", [manager]);
  expect(employeeButton(manager)).toHaveTextContent("0,125");
  const violation = {
    date: "2026-09-01", order_id: 51, order_number: "00051", over_40: true,
    over_40_duration_seconds: 2711, handoff_seconds: 2711,
  };
  const data = details({
    summary: manager, rows: [], days: [], shifts: [],
    meta: metadata({ nomination: "manager_speed", all_orders: true }),
    pagination: { page: 1, per_page: 50, total: 51 },
  });
  const dialog = showDetail(manager, data, { violations: [violation] });
  fireEvent.click(dialog.getByRole("tab", { name: "Нарушения" }));
  fireEvent.click(dialog.getByRole("button", { name: "Открыть заказ 00051" }));
  expect(onOrderOpen).toHaveBeenCalledWith(expect.objectContaining({ managerOrder: violation }));
});

test("legacy manager pages never imply a complete list of violations", () => {
  const manager = participant({
    rank: null, role: "Менеджер", metrics: { responsible_days: 0, orders_over_40: 0 },
  });
  const { showDetail } = showRating("manager_speed", [manager]);
  expect(employeeButton(manager)).not.toHaveTextContent(/0,000|NaN|Infinity/);
  const dialog = showDetail(manager, details({ summary: manager, rows: [], days: [], shifts: [] }));
  expect(dialog.getByRole("tab", { name: "Заказы" })).toBeVisible();
  expect(dialog.queryByRole("tab", { name: "Нарушения" })).not.toBeInTheDocument();
});
