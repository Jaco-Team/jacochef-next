import { fireEvent, renderWithProviders, screen, within } from "../../render";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import ContestDetailsModal from "@/components/bi/cafe_performance/components/ContestDetailsModal";
import ContestOrderEvidence from "@/components/bi/cafe_performance/components/ContestOrderEvidence";
import ContestTab from "@/components/bi/cafe_performance/tabs/ContestTab";
import { details, list, metadata, participant, uiContest } from "./fixtures";

function renderDetails(data, nomination = "kitchen_load", options = {}) {
  const base = uiContest();
  const contest = {
    ...base,
    applied: { ...base.applied, nomination, ...options.applied },
    detail: { ...base.detail, open: true, employee: data.summary, data, ...options.detail },
    closeDetails: vi.fn(),
    changeDetailDate: vi.fn(),
    changeDetailPage: vi.fn(),
    retryDetails: vi.fn(),
  };
  const onOrderOpen = vi.fn();
  const view = renderWithProviders(
    <ContestDetailsModal
      contest={contest}
      onOrderOpen={onOrderOpen}
    />,
  );
  return {
    ...view,
    contest,
    onOrderOpen,
    dialog: screen.getByRole("dialog", {
      name: `Детализация: ${data.summary.employee_name}`,
      hidden: true,
    }),
  };
}

function cookHour(date, hour, seconds) {
  return {
    employee_id: 7,
    work_date: date,
    date,
    work_hour: hour,
    worked_sec: 3600,
    stage1_sec: seconds,
    stage2_sec: 0,
    pizza3_sec: 0,
    mentor1_sec: 0,
    mentor2_sec: 0,
    mentor_pizza3_sec: 0,
    load_status: "complete",
    hours_status: "complete",
  };
}

function kitchenPeriod() {
  const days = [
    {
      date: "2026-09-01",
      cook_seconds: 14400,
      worked_seconds: 28800,
      workload_min_per_hour: 30,
      load_status: "complete",
      hours_status: "complete",
      hours: Array.from({ length: 8 }, (_, index) => cookHour("2026-09-01", index + 8, 1800)),
    },
    {
      date: "2026-09-02",
      cook_seconds: 3600,
      worked_seconds: 14400,
      workload_min_per_hour: 15,
      load_status: "complete",
      hours_status: "complete",
      hours: Array.from({ length: 4 }, (_, index) => cookHour("2026-09-02", index + 8, 900)),
    },
  ];
  return details({
    days,
    rows: days.flatMap((day) => day.hours),
    summary: participant({
      metrics: {
        cook_seconds: 18000,
        worked_seconds: 43200,
        workload_min_per_hour: 25,
        worked_days: 2,
      },
    }),
    pagination: { page: 1, per_page: 50, total: 12 },
  });
}

function managerPeriod() {
  return details({
    summary: participant({
      role: "Ответственный за смену",
      metrics: {
        responsible_days: 2,
        measured_orders: 60,
        orders_over_40: 5,
        handoff_avg_seconds: 1500,
        handoff_measured_orders: 60,
        handoff_measured_days: 2,
      },
    }),
    meta: metadata({
      manager_average: "order_weighted",
      is_preliminary: true,
      points: [{ ...metadata().points[0], is_preliminary: true }],
    }),
    days: [
      { date: "2026-09-01", orders_over_40: 2, measured_orders: 10, handoff_avg_seconds: 1200 },
      { date: "2026-09-02", orders_over_40: 3, measured_orders: 50, handoff_avg_seconds: 1560 },
    ],
    rows: [
      {
        date: "2026-09-01",
        order_id: 123,
        order_number: "00001",
        over_40: true,
        handoff_seconds: 2461,
        created_at: "2026-09-01 10:00:00",
        given_at: "2026-09-01 10:41:01",
        assignment_source: "main_user_day",
        created_timestamp_raw: "2026-09-01 10:00:00",
        given_timestamp_raw: "2026-09-01 10:41:01",
        over_40_duration_seconds: 2461,
      },
    ],
    events: [],
    unclassified_events: [],
    shifts: [],
    pagination: { page: 1, per_page: 50, total: 60 },
  });
}

function courierPeriod() {
  return details({
    summary: participant({
      role: "Курьер",
      rank: 1,
      eligibility: "eligible",
      data_status: "complete",
      metrics: { delivered_orders: 3, confirmed_errors: 0, waiting_remarks: 0 },
    }),
    days: [
      { date: "2026-09-01", delivered_orders: 2 },
      { date: "2026-09-02", delivered_orders: 1 },
    ],
    rows: [
      { date: "2026-09-01", order_id: 123, order_number: "00001", given_time_present: true },
      { date: "2026-09-01", order_id: 124, order_number: "00002", given_time_present: false },
      { date: "2026-09-02", order_id: 125, order_number: "00003", given_time_present: null },
    ],
    events: [],
    unclassified_events: [],
    shifts: [],
    pagination: { page: 1, per_page: 50, total: 3 },
    meta: metadata({
      is_preliminary: true,
      points: [{ ...metadata().points[0], is_preliminary: true, ranked_count: 1 }],
    }),
  });
}

test("CON-D01 kitchen has the familiar hourly matrix and server period ВСЕГО at 25,00 instead of averaging daily rates", () => {
  const { dialog } = renderDetails(kitchenPeriod());
  const matrix = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
  expect(within(matrix).getByRole("columnheader", { name: "08:00", exact: true })).toBeVisible();
  expect(within(matrix).getByRole("columnheader", { name: "15:00", exact: true })).toBeVisible();
  const total = within(matrix).getByRole("row", { name: /^ВСЕГО/ });
  expect(within(total).getByText("5 ч 0 мин")).toBeVisible();
  expect(within(total).getByText("12 ч 0 мин")).toBeVisible();
  expect(within(total).getByText("25,00")).toBeVisible();
  expect(within(total).queryByText("22,50")).not.toBeInTheDocument();
  expect(
    within(dialog).queryByRole("combobox", { name: "Строк на странице" }),
  ).not.toBeInTheDocument();
});

test("CON-D02 choosing one day retains the whole-period ВСЕГО values", () => {
  const data = kitchenPeriod();
  data.days = data.days.slice(0, 1);
  data.rows = data.days[0].hours;
  data.pagination.total = 8;
  const { dialog, contest } = renderDetails(data, "kitchen_load", {
    detail: { date: "2026-09-01" },
  });
  const dayFilter = within(dialog).getByRole("combobox", { name: "День детализации" });
  fireEvent.mouseDown(dayFilter);
  fireEvent.click(screen.getByRole("option", { name: "02.09.2026", exact: true }));
  expect(contest.changeDetailDate).toHaveBeenCalledWith("2026-09-02");
  fireEvent.mouseDown(dayFilter);
  fireEvent.click(screen.getByRole("option", { name: "Весь период", exact: true }));
  expect(contest.changeDetailDate).toHaveBeenCalledWith(null);
  const total = within(
    within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" }),
  ).getByRole("row", { name: /^ВСЕГО/ });
  expect(within(total).getByText("5 ч 0 мин")).toBeVisible();
  expect(within(total).getByText("12 ч 0 мин")).toBeVisible();
  expect(within(total).getByText("25,00")).toBeVisible();
});

test("CON-D03 kitchen uses complete daily-hour facts rather than the current 25-row API page", () => {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = `2026-09-0${index + 1}`;
    return {
      date,
      cook_seconds: 14400,
      worked_seconds: 28800,
      workload_min_per_hour: 30,
      load_status: "complete",
      hours_status: "complete",
      hours: Array.from({ length: 8 }, (_, hour) => cookHour(date, hour + 8, 1800)),
    };
  });
  const data = details({
    days,
    rows: days.flatMap((day) => day.hours).slice(0, 25),
    summary: participant({
      metrics: {
        cook_seconds: 100800,
        worked_seconds: 201600,
        workload_min_per_hour: 30,
        worked_days: 7,
      },
    }),
    pagination: { page: 1, per_page: 25, total: 56 },
  });
  const { dialog } = renderDetails(data, "kitchen_load", {
    applied: { date_end: "2026-09-07" },
    detail: { perPage: 25 },
  });
  const matrix = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
  expect(within(matrix).getByRole("cell", { name: "07.09.2026", exact: true })).toBeVisible();
  expect(within(matrix).queryByRole("button", { name: /Показать день/ })).not.toBeInTheDocument();
  expect(
    within(dialog).queryByRole("button", { name: "Следующая страница детализации", exact: true }),
  ).not.toBeInTheDocument();
});

test("CON-D04 technical six-stage composition is collapsed initially and remains available on demand", () => {
  const { dialog } = renderDetails(kitchenPeriod());
  const composition = within(dialog).getByRole("table", {
    name: "Состав нагрузки по часам",
    hidden: true,
  });
  expect(composition).not.toBeVisible();
  fireEvent.click(within(dialog).getByText("Состав нагрузки по этапам", { selector: "summary" }));
  expect(composition).toBeVisible();
  for (const name of [
    "Этап 1",
    "Этап 2",
    "Пицца, этап 3",
    "Наставник, этап 1",
    "Наставник, этап 2",
    "Наставник, пицца",
  ]) {
    const heading = within(composition).getByRole("columnheader", { name, exact: true });
    expect(heading).toBeVisible();
    expect(Array.from(heading.children, (line) => line.textContent.trim())).toEqual(
      name.includes(", ") ? [name.split(", ")[0] + ",", name.split(", ")[1]] : [name],
    );
  }
});

test("CON-D05 missing confirmed kitchen time remains unknown in ВСЕГО and does not become 0,00", () => {
  const data = kitchenPeriod();
  data.summary.metrics.worked_seconds = null;
  data.summary.metrics.workload_min_per_hour = null;
  data.summary.rank = null;
  data.summary.data_status = "partial";
  data.summary.eligibility = "pending";
  const { dialog } = renderDetails(data);
  const total = within(
    within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" }),
  ).getByRole("row", { name: /^ВСЕГО/ });
  expect(within(total).getAllByText("—", { exact: true })).toHaveLength(2);
  expect(within(total).queryByText("0,00")).not.toBeInTheDocument();
});

test.each([
  ["daily_mean", 1200, "20 мин", /дней с измерениями — 2, заказов — 4/],
  ["order_weighted", 1500, "25 мин", /делённая на 4 заказов/],
])(
  "CON-D06 manager %s Итого uses period counters and the declared average method",
  async (method, average, label, explanation) => {
    const summary = participant({
      role: "Менеджер",
      metrics: {
        responsible_days: 2,
        measured_orders: 40,
        orders_over_40: 5,
        handoff_avg_seconds: average,
        handoff_measured_orders: 4,
        handoff_measured_days: 2,
      },
    });
    const data = details({
      summary,
      rows: [],
      meta: metadata({ manager_average: method }),
      days: [
        { date: "2026-09-01", orders_over_40: 3, measured_orders: 10, handoff_avg_seconds: 600 },
        { date: "2026-09-02", orders_over_40: 2, measured_orders: 30, handoff_avg_seconds: 1800 },
      ],
      pagination: { page: 1, per_page: 50, total: 0 },
    });
    const { dialog } = renderDetails(data, "manager_speed");
    const total = within(
      within(dialog).getByRole("table", { name: "Результаты по дням" }),
    ).getByRole("row", { name: /^Итого/ });
    expect(within(total).getByText("5", { exact: true })).toBeVisible();
    expect(within(total).getByText("40", { exact: true })).toBeVisible();
    expect(within(total).getByText(label, { exact: true })).toBeVisible();
    expect(within(dialog).queryByText(explanation)).not.toBeInTheDocument();
    const hint = within(dialog).getByLabelText("Описание термина Среднее время отдачи");
    await userEvent.setup().hover(hint);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(explanation);
  },
);

test("CON-D07 quality shows one grouped order row and preserves its constituent events behind disclosure", () => {
  const events = ["Первая ошибка", "Вторая ошибка"].map((name, index) => ({
    source: "err_order_price_users",
    event_id: index + 1,
    order_id: 123,
    order_number: "00001",
    event_date: "2026-09-01",
    confirmed_at: "2026-09-02 12:00:00",
    quantity: 1,
    name,
    kind: "error",
  }));
  const data = details({
    summary: participant({
      metrics: { confirmed_errors: 2, confirmed_remarks: 0, worked_days: 2 },
    }),
    events,
    days: [],
    rows: [{ ...events[0], event_id: "order:123", name: "Ошибки заказа", quantity: 2, events }],
    pagination: { page: 1, per_page: 50, total: 1 },
  });
  const { dialog, onOrderOpen } = renderDetails(data, "quality");
  const grouped = within(dialog).getByRole("table", { name: "Ошибки и замечания по заказам" });
  expect(
    within(grouped)
      .getAllByRole("row")
      .filter((row) => row.closest("table") === grouped),
  ).toHaveLength(2);
  expect(
    within(dialog).queryByRole("table", { name: "Исходные события ошибок и замечаний" }),
  ).not.toBeInTheDocument();
  const groupedRow = within(grouped)
    .getAllByRole("row")
    .filter((row) => row.closest("table") === grouped)[1];
  fireEvent.click(
    within(within(groupedRow).getAllByRole("cell")[0]).getByRole("button", {
      name: "Открыть заказ 00001",
    }),
  );
  expect(onOrderOpen).toHaveBeenLastCalledWith({
    point_id: 1,
    order_id: 123,
    qualityEvents: events,
  });
  expect(onOrderOpen.mock.calls.at(-1)[0].qualityEvents).toBe(events);
  const original = within(dialog).getByRole("table", { name: "События заказа", hidden: true });
  expect(original).not.toBeVisible();
  fireEvent.click(within(dialog).getByText("Состав ошибок заказа", { selector: "summary" }));
  expect(original).toBeVisible();
  expect(within(original).getByText("Первая ошибка")).toBeVisible();
  expect(within(original).getByText("Вторая ошибка")).toBeVisible();
  fireEvent.click(within(original).getAllByRole("button", { name: "Открыть заказ 00001" })[0]);
  expect(onOrderOpen).toHaveBeenLastCalledWith({
    point_id: 1,
    order_id: 123,
    qualityEvents: [events[0]],
  });
  expect(onOrderOpen.mock.calls.at(-1)[0].qualityEvents[0]).toBe(events[0]);
});

test.each([8, 51])(
  "CON-D08 courier %s-row detail only pages when the server result needs it",
  (total) => {
    const data = details({
      summary: participant({
        role: "Курьер",
        metrics: { delivered_orders: total, confirmed_errors: 0, waiting_remarks: 0 },
      }),
      days: [],
      rows: [
        { date: "2026-09-01", order_id: 123, order_number: "00001", given_time_present: true },
      ],
      pagination: { page: 1, per_page: 50, total },
    });
    const { onOrderOpen, contest } = renderDetails(data, "courier", {
      detail: { date: "2026-09-01" },
    });
    const orders = screen.getByRole("dialog", { name: "Доставки за 01.09.2026", exact: true });
    fireEvent.click(within(orders).getByRole("button", { name: "Открыть заказ 00001" }));
    expect(onOrderOpen).toHaveBeenLastCalledWith({
      point_id: 1,
      order_id: 123,
      courierEvidence: data.rows[0],
    });
    expect(onOrderOpen.mock.calls.at(-1)[0].courierEvidence).toBe(data.rows[0]);
    if (total <= 50)
      expect(
        within(orders).queryByRole("combobox", { name: "Строк на странице" }),
      ).not.toBeInTheDocument();
    else {
      expect(within(orders).getByRole("combobox", { name: "Строк на странице" })).toBeVisible();
      fireEvent.click(
        within(orders).getByRole("button", { name: "Следующая страница детализации" }),
      );
      expect(contest.changeDetailPage).toHaveBeenLastCalledWith(1, 50);
    }
  },
);

test.each([null, "2026-09-01"])(
  "CON-D09 empty manager detail keeps confirmed period zero and names the selected period/day (%s)",
  (date) => {
    const data = details({
      summary: participant({
        role: "Менеджер",
        metrics: {
          responsible_days: 1,
          measured_orders: 0,
          orders_over_40: 0,
          handoff_avg_seconds: null,
          handoff_measured_orders: 0,
          handoff_measured_days: 0,
        },
      }),
      days: [],
      rows: [],
      shifts: [],
      meta: metadata({ manager_average: "daily_mean" }),
      pagination: { page: 1, per_page: 50, total: 0 },
    });
    const { dialog } = renderDetails(data, "manager_speed", { detail: { date } });
    const table = within(dialog).getByRole("table", { name: "Результаты по дням" });
    const total = within(table).getByRole("row", { name: /^Итого/ });
    expect(within(total).getAllByText("0", { exact: true })).toHaveLength(2);
    expect(within(total).getByText("—", { exact: true })).toBeVisible();
    expect(
      within(table).getByText(
        date ? "Нет данных за выбранный день." : "Нет данных за выбранный период.",
      ),
    ).toBeVisible();
    expect(
      within(dialog).getByText(
        date ? "Нет записей за выбранный день." : "Нет записей за выбранный период.",
      ),
    ).toBeVisible();
    expect(within(dialog).queryByText(/срез/)).not.toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: /Показать день/ })).not.toBeInTheDocument();
  },
);

test("CON-D10 courier retains source shifts without adding schedule or role-history UI to its delivery detail", () => {
  const changes = [
    { new_app: 0, role_name: "Повар", label: "Основная должность — Повар" },
    { new_app: "0", role_name: "Повар", label: "Основная должность — Повар" },
    { new_app: 765432, role_name: "Кассир", label: "Кассир" },
    { new_app: 0, role_name: null, label: "Основная должность" },
    { new_app: "0", role_name: " ", label: "Основная должность" },
    { new_app: 765433, role_name: null, label: "—" },
    { new_app: null, role_name: null, label: "—" },
    { role_name: null, label: "—" },
    { new_app: "", role_name: null, label: "—" },
  ];
  const data = details({
    days: [],
    rows: [],
    summary: participant({
      role: "Курьер",
      metrics: { delivered_orders: 0, confirmed_errors: 0, waiting_remarks: 0 },
    }),
    pagination: { page: 1, per_page: 50, total: 0 },
  });
  data.shifts = [
    {
      ...data.shifts[0],
      role_history: changes.map(({ label, ...change }, index) => ({
        ...change,
        id: 987001 + index,
        date_time_update: `2026-09-01 ${String(index + 8).padStart(2, "0")}:00:00`,
      })),
    },
  ];
  const { dialog } = renderDetails(data, "courier");
  expect(
    within(dialog).queryByText(
      /Смены и записанные интервалы|История назначений|Записи графика приведены/,
    ),
  ).not.toBeInTheDocument();
  expect(within(dialog).queryByRole("table", { name: "Смены сотрудника" })).not.toBeInTheDocument();
  expect(data.shifts[0].role_history).toHaveLength(changes.length);
  expect(
    within(
      within(dialog).getByRole("group", { name: "Выполненные доставки", exact: true }),
    ).getByText("0", { exact: true }),
  ).toBeVisible();
});

test("hourly kitchen details explain zero time only for a confirmed preorder shift", () => {
  const data = kitchenPeriod();
  const [confirmed, unconfirmed] = data.days[0].hours;
  Object.assign(confirmed, { worked_sec: 0, preorder_shift_confirmed: true });
  Object.assign(unconfirmed, { worked_sec: 0, preorder_shift_confirmed: false });
  const { dialog } = renderDetails(data);
  fireEvent.click(within(dialog).getByText("Состав нагрузки по этапам", { selector: "summary" }));
  const table = within(dialog).getByRole("table", { name: "Состав нагрузки по часам" });
  const note = within(table).getByText(/Смена подтверждена при готовке/);
  const row = within(table).getAllByRole("row")[1];
  const time = within(row).getAllByRole("cell").at(-1);
  expect(time).toContainElement(note);
  expect(time).toHaveTextContent("0 сек");
  expect(note).toHaveTextContent("В этот час учтена только нагрузка.");
});

test("CON-D11 hourly composition groups seconds on their own line without changing zero or unknown values", () => {
  const hour = {
    ...cookHour("2026-09-01", 10, 90),
    stage2_sec: 3930,
    pizza3_sec: 30,
    mentor1_sec: 0,
    mentor2_sec: null,
    mentor_pizza3_sec: 120,
    worked_sec: 3630,
  };
  const data = details({
    days: [
      {
        date: "2026-09-01",
        cook_seconds: null,
        worked_seconds: 3630,
        workload_min_per_hour: null,
        load_status: "partial",
        hours_status: "complete",
        hours: [hour],
      },
    ],
    rows: [hour],
    summary: participant({
      rank: null,
      data_status: "partial",
      metrics: {
        cook_seconds: null,
        worked_seconds: 3630,
        workload_min_per_hour: null,
        worked_days: 1,
      },
    }),
  });
  const { dialog } = renderDetails(data);
  fireEvent.click(within(dialog).getByText("Состав нагрузки по этапам", { selector: "summary" }));
  const table = within(dialog).getByRole("table", { name: "Состав нагрузки по часам" });
  const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
  [
    [2, "1 мин", "30 сек"],
    [3, "1 ч 5 мин", "30 сек"],
    [8, "1 ч 0 мин", "30 сек"],
  ].forEach(([index, first, second]) => {
    const lines = Array.from(cells[index].firstElementChild.children);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent(first);
    expect(lines[1]).toHaveTextContent(second);
    expect(cells[index]).toHaveTextContent(`${first} ${second}`);
  });
  [
    [4, "30 сек"],
    [5, "0 сек"],
    [6, "—"],
    [7, "2 мин"],
  ].forEach(([index, text]) => {
    expect(cells[index]).toHaveTextContent(text);
    expect(cells[index].firstElementChild.children).toHaveLength(0);
  });
  expect(cells).toHaveLength(9);
  expect(
    within(table).queryByRole("columnheader", { name: "Полнота источников" }),
  ).not.toBeInTheDocument();
  expect(within(dialog).queryByText(/^(Неполные данные|Данные полные)$/)).not.toBeInTheDocument();
});

test.each([true, false])(
  "CON-D12 upper kitchen matrix retains duration grouping, zero and unknown (confirmed: %s)",
  (confirmed) => {
    const load = confirmed ? 90 : null;
    const worked = confirmed ? 3630 : null;
    const status = confirmed ? "complete" : "partial";
    const hours = [
      { ...cookHour("2026-09-01", 10, load), worked_sec: confirmed ? 3600 : null },
      { ...cookHour("2026-09-01", 11, 0), worked_sec: 30 },
    ];
    const metrics = {
      cook_seconds: load,
      worked_seconds: worked,
      workload_min_per_hour: confirmed ? (90 * 60) / 3630 : null,
      worked_days: 1,
    };
    const data = details({
      days: [{ date: "2026-09-01", ...metrics, load_status: status, hours_status: status, hours }],
      rows: hours,
      summary: participant({ rank: confirmed ? 1 : null, data_status: status, metrics }),
    });
    const { dialog } = renderDetails(data);
    const table = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
    const dayCells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
    const totalCells = within(within(table).getByRole("row", { name: /^ВСЕГО/ })).getAllByRole(
      "cell",
    );
    const durationCells = [
      [dayCells[1], "1 мин"],
      [dayCells[3], "1 мин"],
      [dayCells[4], "1 ч 0 мин"],
      [totalCells[0], "1 мин"],
      [totalCells[1], "1 ч 0 мин"],
    ];
    durationCells.forEach(([cell, first]) => {
      if (confirmed) {
        expect(Array.from(cell.firstElementChild.children, (line) => line.textContent)).toEqual([
          first,
          "30 сек",
        ]);
        expect(cell).toHaveTextContent(`${first} 30 сек`);
      } else {
        expect(cell).toHaveTextContent("—");
        expect(cell.firstElementChild.children).toHaveLength(0);
        expect(cell).not.toHaveTextContent("0 сек");
      }
    });
    expect(dayCells[2]).toHaveTextContent("0 сек");
    expect(dayCells[2].firstElementChild.children).toHaveLength(0);
  },
);

test("CON-D13 known kitchen employee keeps amounts without inheriting the cafe status or other employees' issues", () => {
  const data = kitchenPeriod();
  data.shifts[0].role_history = [
    { id: 765432, new_app: 6, role_name: "Кассир", date_time_update: "2026-09-01 10:00:00" },
  ];
  data.summary = {
    ...data.summary,
    data_status: "partial",
    reason: "Данные кафе неполны; подробности приведены в предупреждениях.",
  };
  const warnings = [
    { point_id: 1, code: "hours_unconfirmed", message: "Отработанное время кафе не подтверждено." },
    {
      point_id: 1,
      code: "hours_partial",
      date: "2026-09-01",
      message: "Проверка часов другого сотрудника.",
      issues: [
        {
          employee_id: 987654,
          employee_name: "Другой сотрудник",
          message: "Личная причина другого сотрудника.",
        },
      ],
    },
  ];
  const meta = metadata({
    warnings,
    is_preliminary: true,
    points: [{ ...metadata().points[0], data_status: "partial", is_preliminary: true }],
  });
  data.meta = meta;
  const base = uiContest();
  const contest = { ...base, data: list({ rows: [data.summary], meta }) };
  const { rerender } = renderWithProviders(<ContestTab contest={contest} />);
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  const ranking = screen.getByRole("region", { name: `Рейтинг: ${data.summary.point_name}` });
  expect(within(ranking).getByText("Предварительный рейтинг", { exact: true })).toBeVisible();
  rerender(
    <ContestTab
      contest={{ ...contest, detail: { ...base.detail, open: true, employee: data.summary, data } }}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван" });
  expect(
    within(dialog).queryByText(
      /^(Неполные данные|Данные полные|Предварительный результат|Предварительный рейтинг)$/,
    ),
  ).not.toBeInTheDocument();
  expect(within(dialog).queryByRole("button", { name: /Данные расчёта/ })).not.toBeInTheDocument();
  expect(
    within(dialog).queryByText(
      /Отработанное время кафе|другого сотрудника|Другой сотрудник|Данные кафе неполны/,
    ),
  ).not.toBeInTheDocument();
  const matrix = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
  expect(within(matrix).queryByRole("columnheader", { name: "Состояние" })).not.toBeInTheDocument();
  const total = within(matrix).getByRole("row", { name: /^ВСЕГО/ });
  for (const value of ["5 ч 0 мин", "12 ч 0 мин", "25,00"])
    expect(within(total).getByText(value, { exact: true })).toBeVisible();
  expect(
    within(
      within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
    ).getByText("8", { exact: true }),
  ).toBeVisible();
  fireEvent.click(
    within(dialog).getByText("Смены и записанные интервалы", { selector: "summary" }),
  );
  expect(within(dialog).getByText(/10:00.*18:00/)).toBeVisible();
  const shifts = within(dialog).getByRole("table", { name: "Смены сотрудника" });
  expect(within(shifts).getAllByRole("columnheader")).toHaveLength(3);
  expect(
    within(shifts).queryByRole("columnheader", { name: "История назначений" }),
  ).not.toBeInTheDocument();
  for (const value of ["01.09.2026", "480"])
    expect(within(shifts).getByRole("cell", { name: value, exact: true })).toBeVisible();
  expect(
    within(dialog).getByText(`${data.summary.point_name} · Повар`, { exact: true }),
  ).toBeVisible();
  expect(
    within(dialog).queryByText(/Кассир|765432|Изменения не зафиксированы/),
  ).not.toBeInTheDocument();
  expect(within(dialog).queryByText(/Записи графика приведены для сверки/)).not.toBeInTheDocument();
  expect(within(ranking).getByText("Предварительный рейтинг", { exact: true })).toBeVisible();
});

test("CON-D14 pending kitchen employee retains personal time and dated role issues without shared or other-cafe diagnostics", () => {
  const timeReason = "Нет полного подтверждённого отработанного времени.";
  const roleReason = "История роли не согласована с рабочей датой и должностью.";
  const outsideReason = "Операции за пределами поварской смены.";
  const ownWarning = {
    point_id: 1,
    code: "hours_partial",
    date: "2026-09-01",
    message: "Общая проверка часов кафе.",
    issues: [
      { employee_id: "7", employee_name: "Иванов Иван", message: roleReason },
      {
        employee_id: 987654,
        employee_name: "Другой сотрудник",
        message: "Причина другого сотрудника.",
      },
    ],
  };
  const warnings = [
    { point_id: 1, code: "hours_unconfirmed", message: timeReason },
    ownWarning,
    { ...ownWarning },
    {
      point_id: 1,
      code: "hours_partial",
      date: "2026-09-02",
      message: "Общая проверка смен.",
      issues: [{ employee_id: 7, employee_name: "Иванов Иван", message: outsideReason }],
    },
    {
      point_id: 2,
      code: "hours_partial",
      date: "2026-09-01",
      message: "Другое кафе.",
      issues: [{ employee_id: 7, employee_name: "Иванов Иван", message: "Причина в другом кафе." }],
    },
    {
      code: "hours_partial",
      date: "2026-09-01",
      message: "Проверка без привязки к кафе.",
      issues: [
        { employee_id: 7, employee_name: "Иванов Иван", message: "Причина без привязки к кафе." },
      ],
    },
  ];
  const data = details({
    summary: participant({
      rank: null,
      eligibility: "pending",
      data_status: "partial",
      reason: `${timeReason} ${roleReason} ${outsideReason} Данные кафе неполны; подробности приведены в предупреждениях.`,
      metrics: {
        cook_seconds: 98100,
        worked_seconds: null,
        workload_min_per_hour: null,
        worked_days: 1,
      },
    }),
    meta: metadata({ warnings, is_preliminary: true }),
  });
  const { dialog } = renderDetails(data);
  for (const reason of [timeReason, roleReason, outsideReason])
    expect(within(dialog).getAllByText(reason, { exact: true })).toHaveLength(1);
  expect(within(dialog).getByText("01.09.2026", { selector: "div", exact: true })).toBeVisible();
  expect(within(dialog).getByText("02.09.2026", { selector: "div", exact: true })).toBeVisible();
  expect(
    within(dialog).queryByText(
      /Данные кафе неполны|Общая проверка|Другой сотрудник|Причина другого|Причина в другом|Причина без привязки|987654|employee_id|day_id/,
    ),
  ).not.toBeInTheDocument();
  expect(within(dialog).queryByRole("button", { name: /Данные расчёта/ })).not.toBeInTheDocument();
  expect(
    within(dialog).queryByText(/^(Неполные данные|Данные полные|Предварительный результат)$/),
  ).not.toBeInTheDocument();
  const total = within(
    within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" }),
  ).getByRole("row", { name: /^ВСЕГО/ });
  expect(within(total).getByText("27 ч 15 мин")).toBeVisible();
  expect(within(total).getAllByText("—", { exact: true })).toHaveLength(2);
});

test("CON-D15 a single applied day has a plain kitchen date and no redundant day selector", () => {
  const data = kitchenPeriod();
  data.days = data.days.slice(0, 1);
  data.rows = data.days[0].hours;
  data.summary.metrics = {
    cook_seconds: 14400,
    worked_seconds: 28800,
    workload_min_per_hour: 30,
    worked_days: 1,
  };
  const { dialog } = renderDetails(data, "kitchen_load", { applied: { date_end: "2026-09-01" } });
  expect(
    within(dialog).queryByRole("combobox", { name: "День детализации" }),
  ).not.toBeInTheDocument();
  const table = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
  expect(within(table).getByRole("cell", { name: "01.09.2026", exact: true })).toBeVisible();
  expect(within(table).queryByRole("button")).not.toBeInTheDocument();
  const total = within(table).getByRole("row", { name: /^ВСЕГО/ });
  for (const value of ["4 ч 0 мин", "8 ч 0 мин", "30,00"])
    expect(within(total).getByText(value, { exact: true })).toBeVisible();
});

test.each([null, "2026-09-01"])(
  "CON-D16 empty kitchen matrix names the selected period/day (%s)",
  (date) => {
    const data = details({
      days: [],
      rows: [],
      shifts: [],
      summary: participant({
        rank: null,
        metrics: {
          cook_seconds: 0,
          worked_seconds: 0,
          workload_min_per_hour: null,
          worked_days: 0,
        },
      }),
    });
    const { dialog } = renderDetails(data, "kitchen_load", { detail: { date } });
    const table = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
    expect(
      within(table).getByText(
        date ? "Нет данных за выбранный день." : "Нет данных за выбранный период.",
      ),
    ).toBeVisible();
    expect(within(dialog).queryByText(/срез/)).not.toBeInTheDocument();
    const total = within(table).getByRole("row", { name: /^ВСЕГО/ });
    expect(within(total).getAllByText("0 сек", { exact: true })).toHaveLength(2);
    expect(within(total).getByText("—", { exact: true })).toBeVisible();
  },
);

test("CON-D17 kitchen summary pairs unchanged rank/days and presents personal warnings in one alert", () => {
  const data = kitchenPeriod();
  data.summary.reason = "Есть поварские операции вне учтённых часов смены.";
  const { dialog } = renderDetails(data);
  expect(
    within(
      within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
    ).getByText("8", { exact: true }),
  ).toBeVisible();
  expect(
    within(within(dialog).getByRole("group", { name: "Отработано дней", exact: true })).getByText(
      "2",
      { exact: true },
    ),
  ).toBeVisible();
  const alert = within(dialog).getByRole("alert");
  expect(alert).toHaveTextContent("Есть операции вне подтверждённых часов работы поваром");
  expect(alert).not.toHaveTextContent("вне учтённых часов смены");
  const total = within(
    within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" }),
  ).getByRole("row", { name: /^ВСЕГО/ });
  expect(within(total).getByText("25,00", { exact: true })).toBeVisible();
});

test.each([false, true])(
  "CON-D17B kitchen mixed blockers retain outside-shift evidence when common/structured warnings overlap (%s)",
  (structured) => {
    const outside = "Есть поварские операции вне учтённых часов смены.";
    const hours = "Нет полного подтверждённого отработанного времени.";
    const role = "Поварская роль в выбранном периоде не подтверждена.";
    const data = kitchenPeriod();
    Object.assign(data.summary, {
      rank: null,
      eligibility: "pending",
      data_status: "partial",
      reason: `${hours} ${role} ${outside}`,
    });
    Object.assign(data.summary.metrics, { worked_seconds: null, workload_min_per_hour: null });
    data.meta.warnings = [
      {
        point_id: 1,
        code: "load_partial",
        date: "2026-09-01",
        message: structured ? outside : data.summary.reason,
        ...(structured
          ? {
              issues: [
                {
                  employee_id: data.summary.employee_id,
                  employee_name: data.summary.employee_name,
                  message: outside,
                },
              ],
            }
          : {}),
      },
    ];
    const { dialog } = renderDetails(data);
    const alert = within(dialog).getByRole("alert");
    expect(alert).toHaveTextContent(hours);
    expect(alert).toHaveTextContent(role);
    expect(alert).toHaveTextContent("Есть операции вне подтверждённых часов работы поваром.");
    expect(
      alert.textContent.match(/Есть операции вне подтверждённых часов работы поваром\./g),
    ).toHaveLength(1);
    expect(
      within(
        within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
      ).getByText("—", { exact: true }),
    ).toBeVisible();
  },
);

test("CON-D18 the full kitchen response filters days, stages and shifts locally while period totals stay visible", () => {
  const data = kitchenPeriod();
  data.shifts.push({
    ...data.shifts[0],
    day_id: 11,
    date: "2026-09-02",
    min: 240,
    recorded_intervals: [{ time_start: "10:00:00", time_end: "14:00:00" }],
  });
  data.meta = metadata({
    data_checked_through: "2026-09-03",
    requested_period: { date_start: "2026-09-01", date_end: "2026-09-03" },
    calculated_period: { date_start: "2026-09-01", date_end: "2026-09-03" },
  });
  function LocalKitchen() {
    const [date, setDate] = useState(null);
    const base = uiContest();
    return (
      <ContestDetailsModal
        contest={{
          ...base,
          applied: { ...base.applied, date_end: "2026-09-03" },
          detail: { ...base.detail, open: true, employee: data.summary, data, date },
          changeDetailDate: setDate,
        }}
      />
    );
  }
  renderWithProviders(<LocalKitchen />);
  const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван" });
  const chooseDay = (name) => {
    fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "День детализации" }));
    fireEvent.click(screen.getByRole("option", { name, exact: true }));
    expect(
      within(dialog).queryByText("Загрузка детализации…", { exact: true }),
    ).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/В ответе есть строки другой даты/)).not.toBeInTheDocument();
    const total = within(
      within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" }),
    ).getByRole("row", { name: /^ВСЕГО/ });
    for (const value of ["5 ч 0 мин", "12 ч 0 мин", "25,00"])
      expect(within(total).getByText(value, { exact: true })).toBeVisible();
    expect(
      within(
        within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
      ).getByText("8", { exact: true }),
    ).toBeVisible();
  };
  chooseDay("01.09.2026");
  const matrix = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
  expect(within(matrix).getByRole("cell", { name: "01.09.2026", exact: true })).toBeVisible();
  expect(
    within(matrix).queryByRole("cell", { name: "02.09.2026", exact: true }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByText("Состав нагрузки по этапам", { selector: "summary" }));
  expect(
    within(within(dialog).getByRole("table", { name: "Состав нагрузки по часам" })).getAllByRole(
      "row",
    ),
  ).toHaveLength(9);
  fireEvent.click(
    within(dialog).getByText("Смены и записанные интервалы", { selector: "summary" }),
  );
  expect(
    within(within(dialog).getByRole("table", { name: "Смены сотрудника" })).getByText("480"),
  ).toBeVisible();
  chooseDay("02.09.2026");
  expect(within(matrix).getByRole("cell", { name: "02.09.2026", exact: true })).toBeVisible();
  expect(
    within(matrix).queryByRole("cell", { name: "01.09.2026", exact: true }),
  ).not.toBeInTheDocument();
  expect(
    within(within(dialog).getByRole("table", { name: "Состав нагрузки по часам" })).getAllByRole(
      "row",
    ),
  ).toHaveLength(5);
  expect(
    within(within(dialog).getByRole("table", { name: "Смены сотрудника" })).getByText("240"),
  ).toBeVisible();
  chooseDay("03.09.2026");
  expect(within(matrix).getByText("Нет данных за выбранный день.")).toBeVisible();
  chooseDay("Весь период");
  expect(within(matrix).getByRole("cell", { name: "01.09.2026", exact: true })).toBeVisible();
  expect(within(matrix).getByRole("cell", { name: "02.09.2026", exact: true })).toBeVisible();
});

test("CON-D19 a kitchen hour bound to another work date is still excluded and reported", () => {
  const data = kitchenPeriod();
  data.days[0].hours[0].work_date = "2026-09-02";
  const { dialog } = renderDetails(data, "kitchen_load", { detail: { date: "2026-09-01" } });
  expect(
    within(dialog).getByText("В ответе есть строки другой даты; они не показаны в выбранном дне."),
  ).toBeVisible();
  const matrix = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
  expect(
    within(matrix).queryByRole("columnheader", { name: "08:00", exact: true }),
  ).not.toBeInTheDocument();
});

test("CON-D20 quality summary retains counts, personal/general warnings, order action and chronological shifts", () => {
  const warning = {
    point_id: 1,
    code: "unassigned_error",
    date: "2026-09-01",
    message: "Сверка персональных событий.",
    issues: [
      { employee_id: 7, employee_name: "Иванов Иван", message: "Личное основание." },
      { message: "Общее основание." },
      { employee_id: 8, employee_name: "Петров Пётр", message: "Основание другого участника." },
    ],
  };
  const data = details({
    summary: participant({
      rank: null,
      eligibility: "ineligible",
      data_status: "partial",
      reason:
        "Есть подтверждённые персональные ошибки или замечания. Не все необходимые источники доступны.",
      metrics: { worked_days: 2, confirmed_errors: 2, confirmed_remarks: 1 },
    }),
    days: [],
    rows: [
      {
        source: "err_order_price_users",
        event_id: 1,
        name: "Ошибка",
        event_date: "2026-09-01",
        confirmed_at: "2026-09-02 12:00:00",
        order_id: 123,
        order_number: "00001",
        quantity: 2,
      },
    ],
    meta: metadata({ warnings: [warning] }),
    shifts: [
      {
        day_id: 2,
        date: "2026-09-02",
        min: 240,
        role_history: [
          { id: 765432, new_app: 6, role_name: "Кассир", date_time_update: "2026-09-02 14:00:00" },
        ],
      },
      { day_id: 1, date: "2026-09-01", min: 480 },
    ],
  });
  const before = data.shifts.map((shift) => shift.date);
  const { dialog, onOrderOpen } = renderDetails(data, "quality");
  for (const [label, value] of [
    ["Место за весь период", "—"],
    ["Отработано дней", "2"],
    ["Подтверждённые ошибки", "2"],
    ["Подтверждённые замечания", "1"],
  ]) {
    expect(
      within(within(dialog).getByRole("group", { name: label, exact: true })).getByText(value, {
        exact: true,
      }),
    ).toBeVisible();
  }
  expect(within(dialog).queryByText("Допуск: Не допущен")).not.toBeInTheDocument();
  const alert = within(dialog).getByRole("alert");
  expect(alert).toHaveTextContent("Есть подтверждённые ошибки и замечания.");
  expect(alert).toHaveTextContent("Не все необходимые источники доступны.");
  expect(within(alert).getByText("Личное основание.")).toBeVisible();
  expect(within(alert).getByText("01.09.2026", { exact: true })).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: /Данные расчёта/ }));
  expect(within(dialog).getByText("Общее основание.")).toBeVisible();
  expect(within(dialog).getByText("Основание другого участника.")).toBeVisible();
  expect(within(dialog).getAllByText("Личное основание.")).toHaveLength(1);
  const calculation = within(dialog).getByRole("region", {
    name: "Сведения о расчёте",
    exact: true,
  });
  const evidence = within(dialog).getByRole("region", {
    name: "Основание результата",
    exact: true,
  });
  expect(within(calculation).getByRole("button", { name: /Данные расчёта/ })).toBeVisible();
  expect(
    within(evidence).getByRole("heading", { name: "Основание результата", exact: true }),
  ).toBeVisible();
  expect(evidence).toContainElement(
    within(dialog).getByRole("table", { name: "Ошибки и замечания по заказам" }),
  );
  expect(calculation).not.toContainElement(evidence);
  fireEvent.click(within(dialog).getByRole("button", { name: "Открыть заказ 00001" }));
  expect(onOrderOpen).toHaveBeenCalledWith({
    point_id: 1,
    order_id: 123,
    qualityEvents: [data.rows[0]],
  });
  expect(onOrderOpen.mock.calls.at(-1)[0].qualityEvents[0]).toBe(data.rows[0]);
  fireEvent.click(
    within(dialog).getByText("Смены и записанные интервалы", { selector: "summary" }),
  );
  const shifts = within(dialog).getByRole("table", { name: "Смены сотрудника" });
  expect(within(shifts).getAllByRole("columnheader")).toHaveLength(3);
  expect(within(dialog).queryByText("История назначений", { exact: true })).not.toBeInTheDocument();
  expect(
    within(dialog).queryByText(/Записи графика приведены для сверки|Кассир|765432/),
  ).not.toBeInTheDocument();
  expect(
    within(shifts)
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[0].textContent),
  ).toEqual(["01.09.2026", "02.09.2026"]);
  expect(data.shifts.map((shift) => shift.date)).toEqual(before);
});

test("CON-D21 quality day and page controls still delegate server work while period counters stay unchanged", () => {
  const events = Array.from({ length: 51 }, (_, index) => ({
    source: "err_order_price_users",
    event_id: index + 1,
    name: "Ошибка",
    quantity: 1,
    order_id: index + 100,
    order_number: String(index + 1).padStart(5, "0"),
    event_date: "2026-09-01",
    confirmed_at: "2026-09-02 12:00:00",
  }));
  const data = details({
    summary: participant({
      rank: null,
      eligibility: "ineligible",
      metrics: { confirmed_errors: 51, confirmed_remarks: null, worked_days: 2 },
    }),
    rows: events.slice(0, 25),
    events,
    days: [],
    pagination: { page: 1, per_page: 25, total: 51 },
  });
  const { dialog, contest } = renderDetails(data, "quality", { detail: { perPage: 25 } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Следующая страница детализации" }));
  expect(contest.changeDetailPage).toHaveBeenCalledWith(1, 25);
  fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "День детализации" }));
  fireEvent.click(screen.getByRole("option", { name: "02.09.2026", exact: true }));
  expect(contest.changeDetailDate).toHaveBeenCalledWith("2026-09-02");
  expect(
    within(
      within(dialog).getByRole("group", { name: "Подтверждённые ошибки", exact: true }),
    ).getByText("51", { exact: true }),
  ).toBeVisible();
  expect(
    within(
      within(dialog).getByRole("group", { name: "Подтверждённые замечания", exact: true }),
    ).getByText("—", { exact: true }),
  ).toBeVisible();
  expect(
    within(dialog).queryByText("Подтверждённых замечаний за период нет."),
  ).not.toBeInTheDocument();
});

test("CON-D22 quality ranking uses left-aligned numbers and a readable reason without duplicated admission or badge", () => {
  const row = participant({
    rank: null,
    eligibility: "ineligible",
    reason: "Есть подтверждённые персональные ошибки или замечания.",
    metrics: { confirmed_errors: 2, confirmed_remarks: null, worked_days: 2 },
  });
  const base = uiContest();
  renderWithProviders(
    <ContestTab
      contest={{
        ...base,
        applied: { ...base.applied, nomination: "quality" },
        draft: { nomination: "quality", employee_id: null },
        data: list({ rows: [row] }),
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  const table = screen.getByRole("table", { name: `Участники: ${row.point_name}` });
  const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
  for (const index of [0, 3, 4, 5]) expect(cells[index]).toHaveClass("MuiTableCell-alignLeft");
  const name = within(table).getByRole("button", { name: /Подробнее: Иванов Иван/ });
  expect(name).toHaveStyle({ fontSize: "16px", fontWeight: "700" });
  expect(within(cells[6]).queryByText("Не допущен", { exact: true })).not.toBeInTheDocument();
  const reason = within(cells[6]).getByText("Есть подтверждённые ошибки.");
  expect(reason).toBeVisible();
  expect(reason).toHaveStyle({ fontSize: "16px" });
  expect(reason.closest(".MuiChip-root")).toBeNull();
});

test.each([undefined, true, false])(
  "CON-D23 quality remarks flag (%s) changes visible metrics without losing diagnostic events",
  (included) => {
    const meta = metadata();
    if (included !== undefined) meta.quality_remarks_included = included;
    const diagnostic = {
      source: "fines_err",
      event_id: 38,
      name: "Неуточнённое замечание",
      quantity: 3,
      event_date: "2026-09-01",
      order_id: 124,
      order_number: "00002",
      confirmed_at: "2026-09-02 12:00:00",
      reason: "Вид замечания не включён в подтверждённые правила конкурса.",
    };
    const data = details({
      summary: participant({
        rank: null,
        eligibility: "ineligible",
        reason: "Есть подтверждённые ошибки.",
        metrics: { confirmed_errors: 1, confirmed_remarks: 0, worked_days: 2 },
      }),
      days: [{ date: "2026-09-01", confirmed_errors: 1, confirmed_remarks: 0 }],
      rows: [
        {
          source: "err_order_price_users",
          event_id: 1,
          name: "Ошибка",
          quantity: 1,
          event_date: "2026-09-01",
        },
      ],
      unclassified_events: [diagnostic],
      meta,
    });
    const { dialog, onOrderOpen } = renderDetails(data, "quality");
    const remarks = within(dialog).queryByRole("group", {
      name: "Подтверждённые замечания",
      exact: true,
    });
    const days = within(dialog).getByRole("table", { name: "Результаты по дням" });
    expect(
      within(dialog).getByRole("region", { name: "Результаты по дням", exact: true }),
    ).toContainElement(days);
    const evidence = within(dialog).getByRole("table", { name: "Ошибки и замечания по заказам" });
    expect(evidence.compareDocumentPosition(days) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(days).getByRole("cell", { name: "01.09.2026", exact: true })).toBeVisible();
    expect(within(days).queryByRole("button", { name: /Показать день/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: "День детализации" })).toBeVisible();
    if (included === false) {
      expect(remarks).not.toBeInTheDocument();
      expect(
        within(days).queryByRole("columnheader", { name: "Замечания", exact: true }),
      ).not.toBeInTheDocument();
      expect(within(days).getAllByRole("columnheader")).toHaveLength(2);
      expect(
        within(dialog).queryByText("Подтверждённых замечаний за период нет."),
      ).not.toBeInTheDocument();
    } else {
      expect(remarks).toBeVisible();
      expect(within(remarks).getByText("0", { exact: true })).toBeVisible();
      expect(
        within(days).getByRole("columnheader", { name: "Замечания", exact: true }),
      ).toBeVisible();
      expect(within(dialog).getByText("Подтверждённых замечаний за период нет.")).toBeVisible();
    }
    expect(
      within(
        within(dialog).getByRole("group", { name: "Подтверждённые ошибки", exact: true }),
      ).getByText("1", { exact: true }),
    ).toBeVisible();
    const excluded = within(dialog).getByText("Замечания вне расчёта (1)", { selector: "summary" });
    expect(excluded.parentElement).not.toHaveAttribute("open");
    fireEvent.click(excluded);
    const source = within(dialog).getByRole("table", { name: "Замечания вне расчёта" });
    expect(
      within(dialog).queryByRole("heading", { name: "Замечания вне расчёта" }),
    ).not.toBeInTheDocument();
    expect(
      within(source).getByText("Реестр замечаний", { exact: true }).parentElement,
    ).toHaveTextContent("Реестр замечаний Запись: 38");
    expect(within(source).getByText(diagnostic.name)).toBeVisible();
    expect(within(source).getByText(diagnostic.reason)).toBeVisible();
    expect(within(source).getByText("3", { exact: true })).toBeVisible();
    fireEvent.click(within(source).getByRole("button", { name: "Открыть заказ 00002" }));
    expect(onOrderOpen).toHaveBeenLastCalledWith({ point_id: 1, order_id: 124 });
    expect(onOrderOpen.mock.calls.at(-1)[0]).not.toHaveProperty("qualityEvents");
    expect(data.summary.metrics.confirmed_remarks).toBe(0);
  },
);

test("CON-D26 order evidence combines only semantically identical item records and preserves unknown quantities", () => {
  const event = {
    source: "err_order_price_users",
    kind: "error",
    name: "Ошибка комплектации",
    quantity: 1,
    event_date: "2026-09-01",
    confirmed_at: "2026-09-02 12:00:00",
  };
  const events = Array.from({ length: 4 }, (_, index) => ({ ...event, event_id: index + 10 }));
  const { rerender } = renderWithProviders(<ContestOrderEvidence events={events} />);
  expect(
    screen.getAllByRole("region", { name: "Событие конкурса: Ошибка комплектации" }),
  ).toHaveLength(1);
  expect(screen.getByText("4", { exact: true })).toBeVisible();
  expect(events.map((item) => item.quantity)).toEqual([1, 1, 1, 1]);
  rerender(
    <ContestOrderEvidence
      events={[
        ...events,
        { ...event, source: "fines_err" },
        { ...event, kind: "remark" },
        { ...event, name: "Другая ошибка" },
        { ...event, event_date: "2026-09-02" },
        { ...event, confirmed_at: "2026-09-03 12:00:00" },
      ]}
    />,
  );
  expect(screen.getAllByRole("region", { name: /^Событие конкурса:/ })).toHaveLength(6);
  rerender(
    <ContestOrderEvidence
      events={[event, { ...event, quantity: null, reason: "Количество не подтверждено." }]}
    />,
  );
  expect(screen.getAllByRole("region", { name: /^Событие конкурса:/ })).toHaveLength(1);
  expect(screen.getByText("—", { exact: true })).toBeVisible();
  expect(screen.getByText("Количество не подтверждено.")).toBeVisible();
});

test("CON-D24 order evidence presents contest events immediately and a distinct plain-text customer report", () => {
  const events = [
    {
      source: "err_order_price_users",
      event_id: 1,
      name: "Ошибка комплектации",
      quantity: 1,
      event_date: "2026-09-01",
      confirmed_at: "2026-09-02 12:00:00",
    },
    {
      source: "fines_err",
      event_id: 2,
      name: "Замечание",
      quantity: null,
      event_date: "2026-09-02",
      confirmed_at: "2026-09-02 13:00:00",
    },
  ];
  const longUrl = `https://example.test/report/${"unbroken-long-test-value".repeat(20)}`;
  const report = {
    date_time_desc: "02.09.2026 14:00",
    order_desc: `Сообщение клиента.\n${longUrl}`,
    text_win: "Решение по обращению.",
  };
  const { rerender } = renderWithProviders(
    <ContestOrderEvidence
      events={events}
      report={report}
    />,
  );
  const first = screen.getByRole("region", { name: "Событие конкурса: Ошибка комплектации" });
  expect(within(first).getByRole("heading", { name: "Ошибка комплектации" })).toBeVisible();
  for (const text of ["01.09.2026", "02.09.2026 12:00:00", "1", "Статистика ошибок"])
    expect(within(first).getByText(text, { exact: true })).toBeVisible();
  const second = screen.getByRole("region", { name: "Событие конкурса: Замечание" });
  expect(within(second).getByText("—", { exact: true })).toBeVisible();
  expect(within(second).queryByText("0", { exact: true })).not.toBeInTheDocument();
  const customer = screen.getByRole("region", { name: "Обращение по заказу" });
  expect(customer).toHaveTextContent(longUrl);
  expect(customer).toHaveTextContent("Решение по обращению.");
  const problem = within(customer).getByText(
    (_, element) => element?.tagName === "DIV" && element.textContent === report.order_desc,
  );
  expect(problem.textContent).toBe(report.order_desc);
  expect(problem).toHaveStyle({ fontSize: "16px" });
  expect(within(customer).getByText("Решение по обращению.", { exact: true })).toHaveStyle({
    fontSize: "16px",
  });
  expect(within(customer).getByText("Проблема", { exact: true })).toHaveStyle({ fontSize: "14px" });
  expect(within(customer).getByText(report.date_time_desc, { exact: true })).toHaveStyle({
    fontSize: "14px",
  });
  expect(first).not.toContainElement(customer);
  expect(first.compareDocumentPosition(customer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByText(/История ошибки заказа/)).not.toBeInTheDocument();
  expect(within(customer).queryByRole("link")).not.toBeInTheDocument();
  rerender(
    <ContestOrderEvidence
      events={[]}
      report={report}
    />,
  );
  expect(screen.queryByRole("region", { name: /^Событие конкурса:/ })).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Обращение по заказу" })).toBeVisible();
});

test.each(["quality", "manager_speed", "kitchen_load"])(
  "CON-D25 narrowed %s period labels rank/options without changing applied range and resets a day excluded by new metadata",
  (nomination) => {
    const requested = { date_start: "2026-09-01", date_end: "2026-09-07" };
    const actual = { date_start: "2026-09-02", date_end: "2026-09-04" };
    const meta = metadata({
      requested_period: requested,
      calculated_period: actual,
      data_checked_through: "2026-09-04",
      quality_remarks_included: false,
      points: [{ ...metadata().points[0], calculated_period: actual, available_period: actual }],
    });
    const data = details({
      summary: participant({
        rank: 1,
        metrics: {
          worked_days: 2,
          confirmed_errors: 0,
          confirmed_remarks: 0,
          responsible_days: 2,
          measured_orders: 3,
          orders_over_40: 0,
          handoff_avg_seconds: 600,
          cook_seconds: 1800,
          worked_seconds: 3600,
          workload_min_per_hour: 30,
        },
      }),
      days: [],
      rows: [],
      shifts: [],
      meta,
    });
    const { dialog, contest, rerender, onOrderOpen } = renderDetails(data, nomination, {
      applied: requested,
    });
    expect(within(dialog).getByText("Выбранный период: 01.09.2026 — 07.09.2026")).toBeVisible();
    expect(within(dialog).getByText("Рассчитанный период: 02.09.2026 — 04.09.2026")).toBeVisible();
    expect(
      within(
        within(dialog).getByRole("group", { name: "Место за рассчитанный период", exact: true }),
      ).getByText("1", { exact: true }),
    ).toBeVisible();
    expect(
      within(dialog).queryByRole("group", { name: "Место за весь период", exact: true }),
    ).not.toBeInTheDocument();
    const picker = within(dialog).getByRole("combobox", { name: "День детализации" });
    fireEvent.mouseDown(picker);
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Весь период",
      "02.09.2026",
      "03.09.2026",
      "04.09.2026",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "04.09.2026", exact: true }));
    expect(contest.changeDetailDate).toHaveBeenLastCalledWith("2026-09-04");
    expect(contest.applied).toMatchObject(requested);
    rerender(
      <ContestDetailsModal
        contest={{
          ...contest,
          detail: { ...contest.detail, date: "2026-09-04", loading: true, data: null },
        }}
        onOrderOpen={onOrderOpen}
      />,
    );
    const loadingPicker = within(dialog).getByRole("combobox", { name: "День детализации" });
    if (["manager_speed", "kitchen_load", "courier"].includes(nomination))
      expect(loadingPicker).toHaveAttribute("aria-disabled", "true");
    else {
      fireEvent.mouseDown(loadingPicker);
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
        "Весь период",
        "02.09.2026",
        "03.09.2026",
        "04.09.2026",
      ]);
      fireEvent.click(screen.getByRole("option", { name: "Весь период", exact: true }));
    }
    const revised = { ...actual, date_end: "2026-09-03" };
    const updated = {
      ...data,
      meta: {
        ...meta,
        points: [{ ...meta.points[0], calculated_period: revised, available_period: revised }],
      },
    };
    const previousCalls = contest.changeDetailDate.mock.calls.length;
    rerender(
      <ContestDetailsModal
        contest={{ ...contest, detail: { ...contest.detail, date: "2026-09-04", data: updated } }}
        onOrderOpen={onOrderOpen}
      />,
    );
    expect(contest.changeDetailDate).toHaveBeenCalledTimes(previousCalls + 1);
    expect(contest.changeDetailDate).toHaveBeenLastCalledWith(null);
    if (nomination === "manager_speed" || nomination === "courier")
      expect(
        within(dialog).getByRole("group", { name: "Место за рассчитанный период", exact: true }),
      ).toBeVisible();
    else
      expect(
        within(dialog).queryByRole("group", { name: "Место за рассчитанный период", exact: true }),
      ).not.toBeInTheDocument();
    expect(contest.applied).toMatchObject(requested);
    rerender(
      <ContestDetailsModal
        contest={{ ...contest, detail: { ...contest.detail, date: null, data: updated } }}
        onOrderOpen={onOrderOpen}
      />,
    );
    expect(
      within(dialog).getByRole("group", { name: "Место за рассчитанный период", exact: true }),
    ).toBeVisible();
    if (nomination === "manager_speed") {
      const total = within(
        within(dialog).getByRole("table", { name: "Результаты по дням" }),
      ).getByRole("row", { name: /^Итого за рассчитанный период/ });
      expect(within(total).getByText("3", { exact: true })).toBeVisible();
      const nextEmployee = { ...data.summary, employee_id: 9 };
      rerender(
        <ContestDetailsModal
          contest={{
            ...contest,
            data: list({ rows: [nextEmployee], meta: updated.meta }),
            detail: { ...contest.detail, employee: nextEmployee, data: null, loading: true },
          }}
          onOrderOpen={onOrderOpen}
        />,
      );
      expect(
        within(dialog).getByText("Рассчитанный период: 02.09.2026 — 03.09.2026"),
      ).toBeVisible();
      expect(
        within(
          within(dialog).getByRole("group", { name: "Место за рассчитанный период", exact: true }),
        ).getByText("1", { exact: true }),
      ).toBeVisible();
    }
  },
);

test.each(["courier", "quality"])("%s draft details keep order evidence isolated from live cards", (nomination) => {
  const event = {
    source: "err_order_price_users", event_id: 1, order_id: 123, order_number: "00001",
    event_date: "2026-09-01", quantity: 1, name: "Ошибка", kind: "error",
  };
  const data = nomination === "courier" ? courierPeriod() : details({
    summary: participant({ metrics: { worked_days: 1, confirmed_errors: 1 } }),
    events: [event], days: [], rows: [{ ...event, events: [event] }],
  });
  data.meta.version = { id: 20, version: 1, status: "draft", cutoff_at: "2026-09-02T11:10:00+04:00" };
  const { dialog, onOrderOpen } = renderDetails(data, nomination, {
    applied: { version_id: 20 },
    detail: nomination === "courier" ? { date: "2026-09-01" } : {},
  });
  const scope = nomination === "courier"
    ? screen.getByRole("dialog", { name: "Доставки за 01.09.2026" })
    : dialog;
  for (const button of within(scope).getAllByRole("button", { name: "Открыть заказ 00001" })) {
    expect(button).toBeDisabled();
    fireEvent.click(button);
  }
  expect(onOrderOpen).not.toHaveBeenCalled();
});

test("saved manager detail keeps full-date measurement and no-cooking sales without a live order", () => {
  const data = managerPeriod();
  data.meta.version = { id: 20, version: 3, cutoff_at: "2027-01-03T11:10:00+04:00" };
  data.summary.metrics.no_kitchen_orders = 1;
  data.days[0].no_kitchen_orders = 1;
  const base = data.rows[0];
  data.rows = [
    { ...base, measurement_source: "full_dates", given_timestamp_raw: 1800, created_timestamp_raw: 85700 },
    {
      ...base,
      order_id: 124,
      order_number: "00002",
      measurement_source: "no_kitchen",
      over_40: null,
      long_candidate: false,
      handoff_seconds: null,
      over_40_duration_seconds: null,
    },
  ];
  const { dialog, onOrderOpen } = renderDetails(data, "manager_speed", { applied: { version_id: 20 } });
  const orders = within(dialog).getByRole("table", { name: "Заказы менеджера" });
  expect(orders).toHaveTextContent("Больше 40 минут · по полным датам");
  expect(within(orders).getByText("Без приготовления")).toBeVisible();
  expect(orders).not.toHaveTextContent("Нет замера");
  expect(dialog).toHaveTextContent(/Версия №3 · данные на/);
  expect(dialog).toHaveTextContent("Без приготовления — 1");
  fireEvent.click(within(orders).getByRole("button", { name: "Открыть заказ 00001" }));
  expect(onOrderOpen).not.toHaveBeenCalled();
  expect(screen.getByText(/В графике выдача указана раньше оформления/)).toBeVisible();
});

test("manager preorders show measured durations and the server's deadline verdict", () => {
  const data = managerPeriod();
  const preorder = {
    ...data.rows[0],
    preorder: true,
    long_candidate: true,
    over_40_duration_seconds: 2520,
    handoff_seconds: 2520,
    over_40: false,
    preorder_delta_seconds: 0,
  };
  data.rows = [
    preorder,
    { ...preorder, order_id: 124, order_number: "00002", over_40: true, preorder_delta_seconds: 1 },
    {
      ...preorder,
      order_id: 125,
      order_number: "00003",
      over_40_duration_seconds: 2400,
      handoff_seconds: 2400,
      preorder_delta_seconds: 1,
    },
  ];
  const { dialog, onOrderOpen } = renderDetails(data, "manager_speed");
  const table = within(dialog).getByRole("table", { name: "Заказы менеджера" });
  const [, onTime, late, exactLimit] = within(table).getAllByRole("row");
  expect(onTime).toHaveTextContent("Предзаказ · вовремя, без нарушения");
  expect(within(onTime).getAllByText("42 мин")).toHaveLength(2);
  expect(late).toHaveTextContent("Предзаказ · нарушение");
  expect(exactLimit).toHaveTextContent("Предзаказ · без нарушения");
  expect(within(exactLimit).getAllByText("40 мин")).toHaveLength(2);
  expect(table).not.toHaveTextContent("Не больше 40 минут");
  fireEvent.click(within(onTime).getByRole("button"));
  expect(onOrderOpen.mock.calls.at(-1)[0].managerOrder).toBe(preorder);
});

test("CON-D26 manager keeps compact order measurements and passes original evidence without schedule or raw-table noise", () => {
  const data = managerPeriod();
  data.summary.reason =
    "Есть заказы без корректного времени для проверки порога 40 минут. Недостаточно однозначно назначенных заказов с валидным временем.";
  const first = data.rows[0];
  data.rows = [
    first,
    {
      ...first,
      order_id: 124,
      order_number: "00002",
      long_candidate: true,
      over_40: false,
      over_40_duration_seconds: 2400,
    },
    {
      ...first,
      order_id: 125,
      order_number: "00003",
      preorder: true,
      long_candidate: false,
      over_40: null,
      over_40_duration_seconds: null,
      handoff_seconds: null,
    },
    {
      ...first,
      order_id: 126,
      order_number: "00004",
      long_candidate: true,
      over_40: null,
      over_40_duration_seconds: null,
      handoff_seconds: null,
    },
    {
      ...first,
      order_id: 127,
      order_number: "00005",
      long_candidate: false,
      over_40: null,
      over_40_duration_seconds: null,
      handoff_seconds: null,
    },
  ];
  data.shifts = [
    {
      date: "2026-09-01",
      min: 480,
      recorded_intervals: [{ time_start: "10:00:00", time_end: "18:00:00" }],
      role_history: [
        { new_app: 0, role_name: "Менеджер", date_time_update: "2026-09-01 10:00:00" },
      ],
    },
  ];
  const { dialog, onOrderOpen, contest } = renderDetails(data, "manager_speed");
  for (const [label, value] of [
    ["Место за весь период", "8"],
    ["Дней ответственным", "2"],
    ["Заказы дольше 40 минут", "5"],
    ["Среднее время отдачи", "25 мин"],
  ]) {
    expect(
      within(within(dialog).getByRole("group", { name: label, exact: true })).getByText(value, {
        exact: true,
      }),
    ).toBeVisible();
  }
  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    "Есть заказы без корректного времени для проверки порога 40 минут.",
  );
  expect(within(dialog).queryByText(/Недостаточно однозначно назначенных/)).not.toBeInTheDocument();
  const daySection = within(dialog).getByRole("region", {
    name: "Результаты по дням",
    exact: true,
  });
  const dayTable = within(daySection).getByRole("table", {
    name: "Результаты по дням",
    exact: true,
  });
  expect(within(dayTable).getByRole("cell", { name: "01.09.2026", exact: true })).toBeVisible();
  expect(within(dayTable).queryByRole("button", { name: /Показать день/ })).not.toBeInTheDocument();
  const total = within(dayTable).getByRole("row", { name: /^Итого за весь период/ });
  for (const value of ["5", "60", "25 мин"])
    expect(within(total).getByText(value, { exact: true })).toBeVisible();
  const basis = within(dialog).getByRole("region", { name: "Заказы", exact: true });
  const orders = within(basis).getByRole("table", { name: "Заказы менеджера", exact: true });
  fireEvent.click(within(orders).getByRole("button", { name: "Открыть заказ 00001" }));
  expect(onOrderOpen).toHaveBeenLastCalledWith({ point_id: 1, order_id: 123, managerOrder: first });
  expect(onOrderOpen.mock.calls.at(-1)[0].managerOrder).toBe(first);
  expect(onOrderOpen.mock.calls.at(-1)[0].managerOrder.created_timestamp_raw).toBe(
    "2026-09-01 10:00:00",
  );
  expect(within(orders).getAllByRole("columnheader", { hidden: true })).toHaveLength(4);
  expect(orders).toHaveTextContent("41 мин 1 сек");
  for (const text of [
    "Больше 40 минут",
    "Не больше 40 минут",
    "Предзаказ",
    "Нет замера",
    "Вне расчёта",
  ])
    expect(within(orders).getByText(text, { exact: true })).toBeVisible();
  expect(within(orders).getAllByText("Нет замера", { exact: true })).toHaveLength(1);
  expect(within(orders).queryByText("Исходные времена")).not.toBeInTheDocument();
  expect(within(dialog).queryByText("Смены и записанные интервалы")).not.toBeInTheDocument();
  expect(within(dialog).queryByText("История назначений")).not.toBeInTheDocument();
  fireEvent.click(within(basis).getByRole("button", { name: "Следующая страница детализации" }));
  expect(contest.changeDetailPage).toHaveBeenLastCalledWith(1, 50);
});

test.each(["day", "page"])(
  "CON-D27 manager keeps same-period KPI and preliminary status while %s loads without stale order rows",
  (change) => {
    const data = managerPeriod();
    const { dialog, contest, rerender, onOrderOpen } = renderDetails(data, "manager_speed");
    contest.data = list({ rows: [data.summary], meta: data.meta });
    const expectKpi = () => {
      for (const [label, value] of [
        ["Место за весь период", "8"],
        ["Дней ответственным", "2"],
        ["Заказы дольше 40 минут", "5"],
        ["Среднее время отдачи", "25 мин"],
      ]) {
        expect(
          within(within(dialog).getByRole("group", { name: label, exact: true })).getByText(value, {
            exact: true,
          }),
        ).toBeVisible();
      }
      expect(within(dialog).getByText("Предварительный результат", { exact: true })).toBeVisible();
      expect(within(dialog).queryByText("Данные полные", { exact: true })).not.toBeInTheDocument();
    };
    expectKpi();
    if (change === "day") {
      fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "День детализации" }));
      fireEvent.click(screen.getByRole("option", { name: "02.09.2026", exact: true }));
      expect(contest.changeDetailDate).toHaveBeenLastCalledWith("2026-09-02");
    } else {
      const paginationRow = within(dialog).getByRole("group", {
        name: "Страницы заказов",
        exact: true,
      });
      const indicatorSlot = paginationRow.firstElementChild;
      const controls = paginationRow.lastElementChild;
      expect(indicatorSlot.childElementCount).toBe(0);
      expect(getComputedStyle(indicatorSlot).flexShrink).toBe("0");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Следующая страница детализации" }),
      );
      expect(contest.changeDetailPage).toHaveBeenLastCalledWith(1, 50);
      rerender(
        <ContestDetailsModal
          contest={{ ...contest, detail: { ...contest.detail, pageLoading: true, pageError: "" } }}
          onOrderOpen={onOrderOpen}
        />,
      );
      expectKpi();
      const section = within(dialog).getByRole("region", { name: "Заказы", exact: true });
      expect(section).toHaveAttribute("aria-busy", "true");
      expect(within(section).getByRole("status", { name: "Загрузка заказов" })).toBeVisible();
      expect(paginationRow.firstElementChild).toBe(indicatorSlot);
      expect(paginationRow.lastElementChild).toBe(controls);
      expect(indicatorSlot).toContainElement(
        within(section).getByRole("status", { name: "Загрузка заказов" }),
      );
      expect(paginationRow).toContainElement(
        within(section).getByRole("button", { name: "Следующая страница детализации" }),
      );
      expect(within(section).getByRole("table", { name: "Заказы менеджера" })).toBeVisible();
      expect(within(section).getByRole("button", { name: "Открыть заказ 00001" })).toBeDisabled();
      expect(
        within(section).getByRole("button", { name: "Следующая страница детализации" }),
      ).toBeDisabled();
      expect(within(section).getByRole("combobox", { name: "Строк на странице" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      expect(
        within(dialog).getByRole("combobox", { name: "День детализации" }),
      ).not.toHaveAttribute("aria-disabled", "true");
      const total = within(
        within(dialog).getByRole("table", { name: "Результаты по дням" }),
      ).getByRole("row", { name: /^Итого/ });
      expect(within(total).getByText("60", { exact: true })).toBeVisible();
      rerender(
        <ContestDetailsModal
          contest={{
            ...contest,
            detail: {
              ...contest.detail,
              pageLoading: false,
              pageError: "Не удалось загрузить детализацию.",
            },
          }}
          onOrderOpen={onOrderOpen}
        />,
      );
      expectKpi();
      expect(within(dialog).getByRole("table", { name: "Заказы менеджера" })).toBeVisible();
      expect(within(section).getByRole("alert")).toHaveTextContent(
        "Не удалось загрузить детализацию.",
      );
      expect(paginationRow.firstElementChild).toBe(indicatorSlot);
      expect(indicatorSlot.childElementCount).toBe(0);
      expect(paginationRow.lastElementChild).toBe(controls);
      expect(
        paginationRow.compareDocumentPosition(within(section).getByRole("alert")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      fireEvent.click(within(section).getByRole("button", { name: "Повторить детализацию" }));
      expect(contest.retryDetails).toHaveBeenCalledOnce();
      return;
    }
    rerender(
      <ContestDetailsModal
        contest={{
          ...contest,
          detail: {
            ...contest.detail,
            data: null,
            loading: true,
            date: change === "day" ? "2026-09-02" : null,
            page: change === "page" ? 1 : 0,
          },
        }}
        onOrderOpen={onOrderOpen}
      />,
    );
    expectKpi();
    const loader = within(dialog).getByRole("status");
    expect(loader).toHaveTextContent("Загрузка детализации…");
    expect(within(dialog).getByRole("combobox", { name: "День детализации" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    const kpi = within(dialog).getByRole("group", { name: "Место за весь период", exact: true });
    expect(kpi.compareDocumentPosition(loader) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      within(dialog).queryByRole("table", { name: "Заказы менеджера" }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Открыть заказ 00001" }),
    ).not.toBeInTheDocument();
  },
);

test.each([
  [0, "0 сек"],
  [null, "—"],
  [98100, "27 ч 15 мин"],
])(
  "CON-D28 manager average KPI formats %s as a duration without conflating unknown and zero",
  (value, label) => {
    const data = managerPeriod();
    data.summary.metrics.handoff_avg_seconds = value;
    const { dialog } = renderDetails(data, "manager_speed");
    expect(
      within(
        within(dialog).getByRole("group", { name: "Среднее время отдачи", exact: true }),
      ).getByText(label, { exact: true }),
    ).toBeVisible();
  },
);

test("CON-D29 manager mobile details use the compact close control and preserve the common day selector", () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query) => ({
      matches: true,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  const { dialog, contest } = renderDetails(managerPeriod(), "manager_speed");
  const close = within(dialog).getByRole("button", { name: "Закрыть детализацию", exact: true });
  expect(close).toHaveClass("MuiIconButton-root");
  expect(
    within(dialog).getAllByRole("button", { name: "Закрыть детализацию", exact: true }),
  ).toHaveLength(1);
  expect(within(dialog).getByText(/^Период результата: 01\.09\.2026 — 02\.09\.2026/)).toBeVisible();
  expect(within(dialog).getByRole("combobox", { name: "День детализации" })).toBeVisible();
  const dayTable = within(dialog).getByRole("table", { name: "Результаты по дням" });
  const tableClass = [...dayTable.classList].find((name) => name.startsWith("css-"));
  const rules = [];
  const collect = (items, media = "") => {
    for (const rule of items) {
      if (rule.selectorText?.includes(`.${tableClass}`)) rules.push({ rule, media });
      if (rule.cssRules) collect(rule.cssRules, rule.conditionText || media);
    }
  };
  for (const sheet of document.styleSheets) collect(sheet.cssRules);
  const mobileRules = rules.filter(({ media }) => media.replace(/\s+/g, "") === "(min-width:0px)");
  expect(
    mobileRules.some(({ rule }) => rule.style.getPropertyValue("table-layout") === "fixed"),
  ).toBe(true);
  expect(
    mobileRules.some(({ rule }) => ["0", "0px"].includes(rule.style.getPropertyValue("min-width"))),
  ).toBe(true);
  fireEvent.click(close);
  expect(contest.closeDetails).toHaveBeenCalledOnce();
});

test.each([
  [1, "partial", "partial", "Предварительный результат"],
  [null, "partial", "partial", "Неполные данные"],
  [1, "error", "partial", "Ошибка данных"],
  [1, "partial", "error", "Ошибка данных"],
])(
  "CON-D30 manager rank %s with personal/cafe status %s/%s preserves preliminary place or blocking state",
  (rank, personalStatus, pointStatus, label) => {
    const data = managerPeriod();
    Object.assign(data.summary, { rank, data_status: personalStatus });
    data.meta.points[0] = {
      ...data.meta.points[0],
      data_status: pointStatus,
      is_preliminary: true,
    };
    const { dialog } = renderDetails(data, "manager_speed");
    expect(within(dialog).getByText(label, { exact: true })).toBeVisible();
    expect(
      within(
        within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
      ).getByText(rank == null ? "—" : "1", { exact: true }),
    ).toBeVisible();
    const dayTable = within(dialog).getByRole("table", { name: "Результаты по дням" });
    expect(
      within(within(dayTable).getByRole("row", { name: /^Итого за весь период/ })).getByText("60", {
        exact: true,
      }),
    ).toBeVisible();
  },
);

test.each(["kitchen_load", "quality", "manager_speed", "courier"])(
  "CON-D31 %s day picker retains its white surface through initial loading without changing disabled behavior",
  (nomination) => {
    const data = details();
    const { dialog, contest, rerender, onOrderOpen } = renderDetails(data, nomination);
    if (nomination === "courier") {
      expect(
        within(dialog).queryByRole("combobox", { name: "День детализации" }),
      ).not.toBeInTheDocument();
      rerender(
        <ContestDetailsModal
          contest={{ ...contest, detail: { ...contest.detail, data: null, loading: true } }}
          onOrderOpen={onOrderOpen}
        />,
      );
      expect(
        within(dialog).queryByRole("combobox", { name: "День детализации" }),
      ).not.toBeInTheDocument();
      expect(contest.changeDetailDate).not.toHaveBeenCalled();
      return;
    }
    const picker = () => within(dialog).getByRole("combobox", { name: "День детализации" });
    const background = () =>
      getComputedStyle(picker().closest(".MuiOutlinedInput-root")).backgroundColor;
    expect(background()).toBe("rgb(255, 255, 255)");
    rerender(
      <ContestDetailsModal
        contest={{ ...contest, detail: { ...contest.detail, data: null, loading: true } }}
        onOrderOpen={onOrderOpen}
      />,
    );
    if (["kitchen_load", "manager_speed", "courier"].includes(nomination))
      expect(picker()).toHaveAttribute("aria-disabled", "true");
    else expect(picker()).not.toHaveAttribute("aria-disabled", "true");
    expect(background()).toBe("rgb(255, 255, 255)");
    rerender(
      <ContestDetailsModal
        contest={contest}
        onOrderOpen={onOrderOpen}
      />,
    );
    expect(picker()).not.toHaveAttribute("aria-disabled", "true");
    expect(background()).toBe("rgb(255, 255, 255)");
    expect(contest.changeDetailDate).not.toHaveBeenCalled();
  },
);

test("CON-D32 kitchen selected day uses the narrowed calculation period for rank, totals and available dates", () => {
  const data = kitchenPeriod();
  const requested = { date_start: "2026-09-01", date_end: "2026-09-07" };
  const actual = { date_start: "2026-09-01", date_end: "2026-09-02" };
  data.meta = metadata({
    requested_period: requested,
    calculated_period: actual,
    data_checked_through: "2026-09-02",
    points: [{ ...metadata().points[0], calculated_period: actual, available_period: actual }],
  });
  const { dialog, contest } = renderDetails(data, "kitchen_load", {
    applied: requested,
    detail: { date: "2026-09-01" },
  });
  expect(within(dialog).getByText("Выбранный период: 01.09.2026 — 07.09.2026")).toBeVisible();
  expect(within(dialog).getByText("Рассчитанный период: 01.09.2026 — 02.09.2026")).toBeVisible();
  expect(
    within(
      within(dialog).getByRole("group", { name: "Место за рассчитанный период", exact: true }),
    ).getByText("8", { exact: true }),
  ).toBeVisible();
  const matrix = within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" });
  expect(within(matrix).getByRole("cell", { name: "01.09.2026", exact: true })).toBeVisible();
  expect(
    within(matrix).queryByRole("cell", { name: "02.09.2026", exact: true }),
  ).not.toBeInTheDocument();
  const total = within(matrix).getByRole("row", { name: /^ВСЕГО за рассчитанный период/ });
  for (const text of ["5 ч 0 мин", "12 ч 0 мин", "25,00"])
    expect(within(total).getByText(text, { exact: true })).toBeVisible();
  expect(
    within(dialog).getByText("Итог периода: 01.09.2026 — 02.09.2026.", { exact: true }),
  ).toBeVisible();
  fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "День детализации" }));
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "Весь период",
    "01.09.2026",
    "02.09.2026",
  ]);
  fireEvent.click(screen.getByRole("option", { name: "Весь период", exact: true }));
  expect(contest.changeDetailDate).toHaveBeenLastCalledWith(null);
  expect(contest.applied).toMatchObject(requested);
});

test.each([
  ["eligible", 1, 0, 0, "", "Допущен"],
  ["ineligible", null, 2, 1, "Есть подтверждённая ошибка или замечание об ожидании.", "Не допущен"],
  [
    "pending",
    null,
    null,
    null,
    "Допуск курьера требует проверки роли и полноты персональных событий.",
    "Требуется проверка",
  ],
  [
    "pending",
    1,
    null,
    null,
    "Допуск курьера требует проверки роли и полноты персональных событий.",
    "Требуется проверка",
  ],
  [
    "ineligible",
    null,
    2,
    null,
    "Есть подтверждённая ошибка или замечание об ожидании.",
    "Не допущен",
  ],
  ["eligible", null, 0, 0, "", "Допущен"],
])(
  "CON-D33 courier %s keeps server admission separate from compact rank/count metrics",
  (eligibility, rank, errors, waiting, reason, label) => {
    const data = courierPeriod();
    Object.assign(data.summary, {
      eligibility,
      rank,
      reason,
      data_status: rank == null ? "partial" : "complete",
    });
    Object.assign(data.summary.metrics, { confirmed_errors: errors, waiting_remarks: waiting });
    if (eligibility === "pending") {
      data.summary.metrics.delivered_orders = null;
      data.rows = [];
      data.days = [];
    }
    const { dialog } = renderDetails(data, "courier");
    for (const [name, value] of [
      ["Место за весь период", rank],
      ["Выполненные доставки", data.summary.metrics.delivered_orders],
      ["Подтверждённые ошибки", errors],
      ["Замечания об ожидании", waiting],
    ]) {
      const metric = within(dialog).getByRole("group", { name, exact: true });
      expect(
        within(metric).getByText(value == null ? "—" : String(value), { exact: true }),
      ).toBeVisible();
      if (value == null)
        expect(within(metric).queryByText("0", { exact: true })).not.toBeInTheDocument();
    }
    const admission = within(dialog).getByRole("group", { name: "Допуск курьера", exact: true });
    const expectedReason =
      eligibility === "ineligible"
        ? waiting > 0
          ? "Есть подтверждённые ошибки и замечания об ожидании."
          : "Есть подтверждённые ошибки."
        : eligibility === "pending"
          ? "Причина проверки не указана в данных расчёта."
          : reason;
    if (expectedReason)
      expect(within(admission).queryByText(label, { exact: true })).not.toBeInTheDocument();
    else {
      const status = within(admission).getByText(label, { exact: true });
      expect(status).toHaveStyle({ fontSize: "16px" });
      expect(status.closest(".MuiChip-root")).toBeNull();
    }
    if (expectedReason)
      expect(within(admission).getByRole("alert")).toHaveTextContent(expectedReason);
    else expect(within(admission).queryByRole("alert")).not.toBeInTheDocument();
    if (eligibility === "pending" && rank != null)
      expect(
        within(admission).queryByText("Предварительное место", { exact: true }),
      ).not.toBeInTheDocument();
    if (eligibility === "eligible" && rank == null)
      expect(within(admission).getByText("Место не рассчитано", { exact: true })).toBeVisible();
  },
);

test("CON-D34 courier day rows open an isolated paged dialog while retaining period summary and event evidence", async () => {
  const data = courierPeriod();
  data.meta = {
    ...data.meta,
    warnings: [
      {
        point_id: 1,
        code: "remark_coverage_unconfirmed",
        message: "Состав и полнота учёта замечаний не подтверждены.",
      },
    ],
  };
  Object.assign(data.summary, {
    eligibility: "ineligible",
    rank: null,
    reason: "Есть подтверждённая ошибка или замечание об ожидании.",
  });
  Object.assign(data.summary.metrics, { confirmed_errors: 3, waiting_remarks: 1 });
  data.events = [
    {
      source: "err_order_price_users",
      kind: "error",
      waiting: true,
      name: "Ошибка доставки",
      quantity: 2,
      event_id: "assigned:10",
      order_id: 123,
      order_number: "00001",
      event_date: "2026-09-01",
      confirmed_at: "2026-09-02 12:00:00",
      reason: "Персональное назначение ошибки.",
    },
    {
      source: "fines_err",
      kind: "remark",
      waiting: true,
      name: "Ожидание заказа",
      quantity: 1,
      event_id: 38,
      order_id: 125,
      order_number: "00003",
      event_date: "2026-09-02",
      confirmed_at: "2026-09-02 15:00:00",
    },
    {
      source: "err_order_price_users",
      kind: "error",
      waiting: true,
      name: "Долгое ожидание",
      quantity: 1,
      event_id: "assigned:11",
      order_id: 124,
      order_number: "00002",
      event_date: "2026-09-01",
      confirmed_at: "2026-09-02 15:00:00",
    },
  ];
  const { dialog, contest, onOrderOpen, rerender } = renderDetails(data, "courier", {
    detail: { periodDays: data.days },
  });
  const events = within(
    within(dialog).getByRole("region", { name: "События допуска", exact: true }),
  ).getByRole("table", { name: "События допуска" });
  expect(within(events).getAllByRole("columnheader")).toHaveLength(7);
  const errorRow = within(events).getByText("Долгое ожидание", { exact: true }).closest("tr");
  expect(within(errorRow).getByText("Подтверждённая ошибка", { exact: true })).toBeVisible();
  expect(
    within(errorRow).queryByText("Подтверждённое замечание об ожидании", { exact: true }),
  ).not.toBeInTheDocument();
  const remarkRow = within(events).getByText("Ожидание заказа", { exact: true }).closest("tr");
  expect(
    within(remarkRow).getByText("Подтверждённое замечание об ожидании", { exact: true }),
  ).toBeVisible();
  expect(within(events).getAllByText("Статистика ошибок", { exact: true })).toHaveLength(2);
  expect(within(errorRow).getByText("Статистика ошибок", { exact: true })).toBeVisible();
  for (const text of [
    "Ошибка доставки",
    "02.09.2026 12:00:00",
    "Персональное назначение ошибки.",
    "Реестр замечаний",
    "Ожидание заказа",
  ])
    expect(within(events).getByText(text, { exact: true })).toBeVisible();
  fireEvent.click(within(events).getByRole("button", { name: "Открыть заказ 00003" }));
  expect(onOrderOpen).toHaveBeenLastCalledWith({
    point_id: 1,
    order_id: 125,
    courierEvidence: data.events[1],
  });
  expect(onOrderOpen.mock.calls.at(-1)[0].courierEvidence).toBe(data.events[1]);
  const dayTable = within(dialog).getByRole("table", { name: "Результаты по дням" });
  const calculation = within(dialog).getByRole("region", {
    name: "Сведения о расчёте",
    exact: true,
  });
  expect(
    calculation.compareDocumentPosition(dayTable) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(within(dayTable).getAllByRole("row")).toHaveLength(3);
  expect(
    within(dialog).queryByRole("table", { name: "Доставленные заказы" }),
  ).not.toBeInTheDocument();
  expect(
    within(dialog).queryByRole("combobox", { name: "День детализации" }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(within(dayTable).getAllByRole("row")[1]).getAllByRole("cell")[1]);
  expect(contest.changeDetailDate).toHaveBeenLastCalledWith("2026-09-01");
  const filtered = {
    ...data,
    rows: data.rows.slice(0, 2),
    days: data.days.slice(0, 1),
    events: data.events.slice(0, 1),
  };
  rerender(
    <ContestDetailsModal
      contest={{ ...contest, detail: { ...contest.detail, date: "2026-09-01", data: filtered } }}
      onOrderOpen={onOrderOpen}
    />,
  );
  const day = screen.getByRole("dialog", { name: "Доставки за 01.09.2026", exact: true });
  const orders = within(day).getByRole("table", { name: "Доставленные заказы" });
  expect(
    within(orders)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual(["Заказ", "Метка выдачи"]);
  for (const text of ["Есть", "Нет"])
    expect(within(orders).getByText(text, { exact: true })).toBeVisible();
  expect(
    within(orders).queryByRole("button", { name: "Открыть заказ 00003" }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(orders).getByRole("button", { name: "Открыть заказ 00002" }));
  expect(onOrderOpen.mock.calls.at(-1)[0].courierEvidence).toBe(data.rows[1]);
  fireEvent.click(within(day).getByRole("button", { name: "Закрыть доставки" }));
  expect(contest.changeDetailDate).toHaveBeenLastCalledWith(null);
  rerender(
    <ContestDetailsModal
      contest={contest}
      onOrderOpen={onOrderOpen}
    />,
  );
  expect(
    within(
      within(dialog).getByRole("group", { name: "Выполненные доставки", exact: true }),
    ).getByText("3", { exact: true }),
  ).toBeVisible();
  expect(
    within(
      within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
    ).getByText("—", { exact: true }),
  ).toBeVisible();
  const secondDay = within(dayTable).getByRole("button", { name: "Доставки за 02.09.2026" });
  secondDay.focus();
  await userEvent.setup().keyboard(" ");
  expect(contest.changeDetailDate).toHaveBeenLastCalledWith("2026-09-02");
  rerender(
    <ContestDetailsModal
      contest={{
        ...contest,
        detail: {
          ...contest.detail,
          date: "2026-09-02",
          data: {
            ...data,
            rows: data.rows.slice(2),
            days: data.days.slice(1),
            events: data.events.slice(1),
          },
        },
      }}
      onOrderOpen={onOrderOpen}
    />,
  );
  expect(
    within(screen.getByRole("dialog", { name: "Доставки за 02.09.2026" })).getByRole("cell", {
      name: "—",
      exact: true,
    }),
  ).toBeVisible();
});

test("CON-D35 courier day loading and retry stay inside the day dialog without removing cached period days", () => {
  const data = courierPeriod();
  const { dialog, contest, rerender } = renderDetails(data, "courier", {
    detail: { periodDays: data.days },
  });
  expect(within(dialog).getByRole("table", { name: "Результаты по дням" })).toBeVisible();
  const pending = {
    ...contest,
    detail: { ...contest.detail, data: null, loading: true, date: "2026-09-02" },
  };
  rerender(<ContestDetailsModal contest={pending} />);
  const day = screen.getByRole("dialog", { name: "Доставки за 02.09.2026" });
  expect(within(day).getByRole("status", { name: "Загрузка доставок" })).toHaveTextContent(
    "Загрузка детализации…",
  );
  expect(within(day).queryByRole("table")).not.toBeInTheDocument();
  expect(
    within(dialog).getByRole("table", { name: "Результаты по дням", hidden: true }),
  ).toBeInTheDocument();
  expect(
    within(
      within(dialog).getByRole("group", {
        name: "Выполненные доставки",
        exact: true,
        hidden: true,
      }),
    ).getByText("3", { exact: true }),
  ).toBeInTheDocument();
  rerender(
    <ContestDetailsModal
      contest={{
        ...pending,
        detail: { ...pending.detail, loading: false, error: "Не удалось загрузить детализацию." },
      }}
    />,
  );
  expect(within(day).getByRole("alert")).toHaveTextContent("Не удалось загрузить детализацию.");
  fireEvent.click(within(day).getByRole("button", { name: "Повторить детализацию" }));
  expect(contest.retryDetails).toHaveBeenCalledOnce();
  fireEvent.click(within(day).getByRole("button", { name: "Закрыть доставки" }));
  expect(contest.changeDetailDate).toHaveBeenLastCalledWith(null);
  rerender(<ContestDetailsModal contest={contest} />);
  expect(within(dialog).getByRole("table", { name: "Результаты по дням" })).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "Доставки за 02.09.2026" })).not.toBeInTheDocument();
});

test("CON-D36 courier mobile uses one accessible close cross and day-row actions without a duplicate selector", () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query) => ({
      matches: true,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  const { dialog, contest } = renderDetails(courierPeriod(), "courier");
  const close = within(dialog).getByRole("button", { name: "Закрыть детализацию", exact: true });
  expect(close).toHaveClass("MuiIconButton-root");
  expect(close.closest("header")).not.toBeNull();
  expect(
    within(dialog).getAllByRole("button", { name: "Закрыть детализацию", exact: true }),
  ).toHaveLength(1);
  expect(
    within(dialog).queryByRole("combobox", { name: "День детализации" }),
  ).not.toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Доставки за 01.09.2026" })).toBeVisible();
  fireEvent.click(close);
  expect(contest.closeDetails).toHaveBeenCalledOnce();
});

test("CON-D37 manager responsibility day without orders renders 0/0/unknown average while table/detail keep the period rank", () => {
  const base = uiContest();
  const summary = participant({
    role: "Менеджер",
    rank: 1,
    metrics: {
      responsible_days: 2,
      measured_orders: 3,
      orders_over_40: 0,
      handoff_avg_seconds: 1800,
      handoff_measured_orders: 3,
      handoff_measured_days: 1,
    },
  });
  const emptyResponsibilityDay = {
    date: "2026-09-02",
    orders_over_40: 0,
    measured_orders: 0,
    handoff_avg_seconds: null,
  };
  const meta = metadata({ manager_average: "daily_mean", all_orders: true });
  const data = details({
    summary,
    meta,
    days: [
      { date: "2026-09-01", orders_over_40: 0, measured_orders: 3, handoff_avg_seconds: 1800 },
      emptyResponsibilityDay,
    ],
    rows: Array.from({ length: 3 }, (_, index) => ({
      date: "2026-09-01",
      order_id: 123 + index,
      order_number: String(index + 1).padStart(5, "0"),
      over_40: false,
      over_40_duration_seconds: 1800,
      handoff_seconds: 1800,
      long_candidate: true,
      assignment_source: "main_user_day",
    })),
    shifts: [],
    events: [],
    unclassified_events: [],
    pagination: { page: 1, per_page: 50, total: 3 },
  });
  const contest = {
    ...base,
    applied: { ...base.applied, nomination: "manager_speed" },
    draft: { nomination: "manager_speed", employee_id: null },
    data: list({ rows: [summary], meta }),
    openDetails: vi.fn(),
    closeDetails: vi.fn(),
    changeDetailDate: vi.fn(),
  };
  const { rerender } = renderWithProviders(<ContestTab contest={contest} />);
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  const ranking = screen.getByRole("table", { name: `Участники: ${summary.point_name}` });
  const rankCell = within(within(ranking).getAllByRole("row")[1]).getAllByRole("cell")[0];
  expect(rankCell).toHaveTextContent(/^1$/);
  fireEvent.click(
    within(ranking).getByRole("button", {
      name: `Подробнее: ${summary.employee_name}, ${summary.point_name}`,
    }),
  );
  expect(contest.openDetails).toHaveBeenLastCalledWith(summary);
  const detail = { ...contest.detail, open: true, employee: summary, data };
  rerender(<ContestTab contest={{ ...contest, detail }} />);
  const dialog = screen.getByRole("dialog", { name: `Детализация: ${summary.employee_name}` });
  fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "День детализации" }));
  fireEvent.click(screen.getByRole("option", { name: "02.09.2026", exact: true }));
  expect(contest.changeDetailDate).toHaveBeenLastCalledWith("2026-09-02");
  const selectedData = {
    ...data,
    days: [emptyResponsibilityDay],
    rows: [],
    pagination: { page: 1, per_page: 50, total: 0 },
  };
  rerender(
    <ContestTab
      contest={{ ...contest, detail: { ...detail, date: "2026-09-02", data: selectedData } }}
    />,
  );
  const days = within(dialog).getByRole("table", { name: "Результаты по дням" });
  const row = within(days).getByRole("cell", { name: "02.09.2026", exact: true }).closest("tr");
  expect(
    within(row)
      .getAllByRole("cell")
      .map((cell) => cell.textContent),
  ).toEqual(["02.09.2026", "0", "0", "—"]);
  expect(within(days).queryByText("Нет данных за выбранный день.")).not.toBeInTheDocument();
  expect(
    within(
      within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
    ).getByText("1", { exact: true }),
  ).toBeVisible();
  expect(
    within(
      within(dialog).getByRole("group", { name: "Дней ответственным", exact: true }),
    ).getByText("2", { exact: true }),
  ).toBeVisible();
  const total = within(days).getByRole("row", { name: /^Итого за весь период/ });
  for (const value of ["0", "3", "30 мин"])
    expect(within(total).getByText(value, { exact: true })).toBeVisible();
  expect(rankCell).toHaveTextContent(/^1$/);
});

test("CON-D38 courier narrows day actions only by explicit calculated period and preserves the originally applied range", () => {
  const data = courierPeriod();
  const requested = { date_start: "2026-09-01", date_end: "2026-09-07" };
  const actual = { date_start: "2026-09-02", date_end: "2026-09-03" };
  data.meta = {
    ...data.meta,
    points: [{ ...data.meta.points[0], calculated_period: actual, available_period: actual }],
  };
  const { dialog, contest, rerender, onOrderOpen } = renderDetails(data, "courier", {
    applied: requested,
    detail: { periodDays: data.days },
  });
  expect(within(dialog).getByText("Выбранный период: 01.09.2026 — 07.09.2026")).toBeVisible();
  expect(within(dialog).getByText("Рассчитанный период: 02.09.2026 — 03.09.2026")).toBeVisible();
  expect(
    within(
      within(dialog).getByRole("group", { name: "Место за рассчитанный период", exact: true }),
    ).getByText("1", { exact: true }),
  ).toBeVisible();
  expect(
    within(dialog).queryByRole("button", { name: "Доставки за 01.09.2026" }),
  ).not.toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Доставки за 02.09.2026" })).toBeVisible();
  expect(contest.changeDetailDate).not.toHaveBeenCalled();
  expect(contest.applied).toMatchObject(requested);
  const noExplicitPeriod = {
    ...data,
    meta: { ...data.meta, points: [{ ...data.meta.points[0], calculated_period: undefined }] },
  };
  rerender(
    <ContestDetailsModal
      contest={{ ...contest, detail: { ...contest.detail, data: noExplicitPeriod } }}
      onOrderOpen={onOrderOpen}
    />,
  );
  expect(within(dialog).queryByText(/^Рассчитанный период:/)).not.toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Доставки за 01.09.2026" })).toBeVisible();
  expect(
    within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
  ).toBeVisible();
});
