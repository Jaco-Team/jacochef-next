import { fireEvent, renderWithProviders, screen, within } from "../../render";
import { expect, test, vi } from "vitest";
import ContestTab from "@/components/bi/cafe_performance/tabs/ContestTab";
import { details, list, metadata, participant, points, uiContest } from "./fixtures";

const cafe = points[0].name;
const courier = (extra = {}) =>
  participant({
    role: "Курьер",
    metrics: { delivered_orders: 120, confirmed_errors: 0, waiting_remarks: 0 },
    ...extra,
  });
function renderCourier(rows = [courier()], point = {}, overrides = {}) {
  const contest = {
    ...uiContest(),
    applied: { ...uiContest().applied, nomination: "courier" },
    draft: { nomination: "courier", employee_id: null },
    changeSort: vi.fn(),
    openDetails: vi.fn(),
    data: list({
      rows,
      meta: metadata({
        nomination: "courier",
        points: [{ ...metadata().points[0], participants_count: rows.length, ...point }],
      }),
    }),
    ...overrides,
  };
  const view = renderWithProviders(<ContestTab contest={contest} />);
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  return { contest, ...view };
}

test("CON-CT01 courier uses the existing six official columns and plain admission while keeping numeric zero and unknown distinct", () => {
  renderCourier([
    courier({
      rank: 3,
      metrics: { delivered_orders: 120, confirmed_errors: 0, waiting_remarks: null },
    }),
  ]);
  const table = screen.getByRole("table", { name: `Участники: ${cafe}` });
  expect(
    within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual([
    "Место",
    "Сотрудник",
    "Выполненные доставки",
    "Подтверждённые ошибки",
    "Замечания об ожидании",
    "Допуск и причина",
  ]);
  expect(
    within(table).queryByRole("columnheader", { name: "Роль", exact: true }),
  ).not.toBeInTheDocument();
  const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
  expect(cells[0]).toHaveTextContent(/^3$/);
  expect(cells[2]).toHaveTextContent(/^120$/);
  expect(cells[3]).toHaveTextContent(/^0$/);
  expect(cells[4]).toHaveTextContent(/^—$/);
  expect(cells[5]).toHaveTextContent(/^Допущен$/);
  for (const cell of [cells[0], cells[2], cells[3], cells[4]])
    expect(getComputedStyle(cell).textAlign).toBe("left");
  const scroller = table.closest(".MuiTableContainer-root");
  expect(getComputedStyle(scroller).overflowX).toBe("auto");
  expect(getComputedStyle(scroller).maxWidth).toBe("100%");
});

test.each([
  ["eligible", "Допущен", "Нужна проверка места."],
  ["ineligible", "Не допущен", "Есть подтверждённые ошибки или замечания."],
  ["pending", "Требуется проверка", "Полнота источника не подтверждена."],
])(
  "CON-CT02 courier %s retains the API exception beside its concise admission",
  (eligibility, label, reason) => {
    const row = courier({ rank: null, eligibility, reason });
    const { contest } = renderCourier([row]);
    const table = screen.getByRole("table", { name: `Участники: ${cafe}` });
    const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent(/^—$/);
    expect(within(cells[5]).queryByText(label, { exact: true })).not.toBeInTheDocument();
    expect(within(cells[5]).getByText(reason, { exact: true })).toBeVisible();
    expect(contest.data.rows[0]).toBe(row);
    expect(contest.data.rows[0].reason).toBe(reason);
  },
);

test.each([
  ["eligible", "Допущен"],
  ["pending", "Причина проверки не указана в данных расчёта."],
])(
  "CON-CT03 missing courier place without API reason remains explained for %s",
  (eligibility, label) => {
    renderCourier([courier({ rank: null, eligibility, reason: "" })]);
    const row = screen
      .getByRole("button", { name: `Подробнее: Иванов Иван, ${cafe}` })
      .closest("tr");
    const state = within(row).getAllByRole("cell").at(-1);
    expect(within(state).getAllByText(label, { exact: true })).toHaveLength(1);
    if (eligibility === "eligible")
      expect(within(state).getByText("Место не рассчитано", { exact: true })).toBeVisible();
    else
      expect(
        within(state).queryByText("Место не рассчитано", { exact: true }),
      ).not.toBeInTheDocument();
  },
);

test.each([
  [{ data_status: "partial", is_preliminary: true }, 3, "Предварительный рейтинг"],
  [{ data_status: "partial", is_preliminary: true }, null, "Неполные данные"],
  [
    { data_status: "partial", is_preliminary: true, ranked_count: 7 },
    null,
    "Предварительный рейтинг",
  ],
  [{ data_status: "partial", is_preliminary: true, ranked_count: 0 }, 3, "Неполные данные"],
  [{ data_status: "error", is_preliminary: true }, 3, "Ошибка данных"],
])(
  "CON-CT04 courier cafe status uses authoritative metadata or visible rank fallback (%j, rank %s)",
  (point, rank, label) => {
    renderCourier([courier({ rank })], point);
    const section = screen.getByRole("region", { name: `Рейтинг: ${cafe}` });
    expect(within(section).getByText(label, { exact: true })).toBeVisible();
  },
);

test("CON-CT05 courier sorting and full employee-cell action delegate unchanged sort fields and row", () => {
  const row = courier({ rank: 17 });
  const { contest } = renderCourier([row]);
  const table = screen.getByRole("table", { name: `Участники: ${cafe}` });
  fireEvent.click(within(table).getByRole("button", { name: "Выполненные доставки", exact: true }));
  expect(contest.changeSort).toHaveBeenLastCalledWith("delivered_orders", "asc");
  fireEvent.click(within(table).getByRole("button", { name: `Подробнее: Иванов Иван, ${cafe}` }));
  expect(contest.openDetails).toHaveBeenLastCalledWith(row);
  expect(contest.data.rows[0].rank).toBe(17);
  const action = within(table).getByRole("button", { name: `Подробнее: Иванов Иван, ${cafe}` });
  expect(getComputedStyle(action).cursor).toBe("pointer");
  expect(getComputedStyle(action).fontSize).toBe("16px");
  expect(action.querySelector(".contest-employee-name")).toHaveTextContent("Иванов Иван");
  const actionClass = [...action.classList].find((name) => name.startsWith("css-"));
  const rules = [];
  const collect = (items) => {
    for (const rule of items) {
      if (rule.selectorText) rules.push(rule);
      if (rule.cssRules) collect(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) collect(sheet.cssRules);
  expect(
    rules
      .find((rule) => rule.selectorText === `.${actionClass}:focus-visible`)
      .style.getPropertyValue("outline"),
  ).toBe("none");
  const focus = rules.find(
    (rule) =>
      rule.selectorText.replace(/\s+/g, "") ===
      `.${actionClass}:focus-visible>.contest-employee-name`,
  );
  expect(focus.style.getPropertyValue("outline")).toBe("2px solid");
});

const pendingBoilerplate = "Данные кафе неполны; подробности приведены в предупреждениях.";
const errorCoverage = {
  code: "error_coverage_unconfirmed",
  message: "Полнота персонального учёта ошибок не подтверждена.",
};
const remarkCoverage = {
  code: "remark_coverage_unconfirmed",
  message: "Состав и полнота учёта замечаний не подтверждены.",
};

test("CON-CT05b courier with verified zero errors needs only waiting remarks checked", () => {
  renderCourier(
    [
      courier({
        rank: 1,
        eligibility: "pending",
        data_status: "partial",
        reason: pendingBoilerplate,
        metrics: { delivered_orders: 120, confirmed_errors: 0, waiting_remarks: null },
      }),
    ],
    { data_status: "partial", is_preliminary: true, warnings: [{ point_id: 1, ...remarkCoverage }] },
  );
  const table = screen.getByRole("table", { name: `Участники: ${cafe}` });
  const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
  expect(cells[0]).toHaveTextContent(/^1$/);
  expect(cells[3]).toHaveTextContent(/^0$/);
  expect(cells[4]).toHaveTextContent(/^—$/);
  expect(cells[5]).toHaveTextContent(/^Доставки рассчитаны; сведения о замечаниях требуют проверки\.$/);
});

test.each([
  ["errors", [errorCoverage], "", null, "Не подтверждена полнота учёта ошибок."],
  ["remarks", [remarkCoverage], "", null, "Доставки рассчитаны; сведения о замечаниях требуют проверки."],
  [
    "both",
    [errorCoverage, remarkCoverage],
    "",
    null,
    "Доставки рассчитаны; сведения об ошибках и замечаниях требуют проверки.",
  ],
  [
    "source",
    [{ code: "source_error", message: "Источник недоступен: errors:1." }, errorCoverage],
    "Не все необходимые источники доступны.",
    null,
    "Недоступны данные учёта ошибок.",
  ],
  [
    "unknown source with coverage",
    [{ code: "source_error", message: "Источник временно недоступен." }, errorCoverage],
    "",
    null,
    "Не подтверждена полнота учёта ошибок.",
  ],
  [
    "unknown source only",
    [{ code: "source_error", message: "Источник временно недоступен." }],
    "",
    null,
    "Не все необходимые источники доступны.",
  ],
  [
    "generic personal issue",
    [
      {
        ...errorCoverage,
        issues: [{ employee_id: 7, employee_name: "Иванов Иван", message: "Требуется проверка." }],
      },
    ],
    "",
    null,
    "Не подтверждена полнота учёта ошибок.",
  ],
  [
    "orders",
    [
      {
        code: "orders_coverage_unknown",
        message: "Полнота источника заказов за период не подтверждена.",
      },
    ],
    "",
    null,
    "Полнота заказов не подтверждена.",
  ],
  [
    "role",
    [errorCoverage, remarkCoverage],
    "Не подтверждена работа курьером.",
    null,
    "Не подтверждена работа курьером.",
  ],
  [
    "personal issue",
    [
      {
        ...errorCoverage,
        date: "2026-09-01",
        issues: [
          {
            employee_id: 7,
            employee_name: "Иванов Иван",
            message: "Дата личного события требует проверки.",
          },
        ],
      },
    ],
    "",
    null,
    "Дата личного события требует проверки.",
  ],
  ["unknown", [], "", 6, "Причина проверки не указана в данных расчёта."],
])(
  "CON-CT06 pending courier %s explains the same evidence in its row, loading popup and loaded popup without changing admission or rank",
  (kind, rawWarnings, personal, rank, expected) => {
    const row = courier({
      rank,
      eligibility: "pending",
      data_status: "partial",
      reason: [personal, pendingBoilerplate].filter(Boolean).join(" "),
      metrics: { delivered_orders: 120, confirmed_errors: null, waiting_remarks: null },
    });
    const warnings = rawWarnings.map((warning) => ({ point_id: 1, ...warning }));
    const meta = metadata({
      nomination: "courier",
      warnings,
      is_preliminary: true,
      points: [
        {
          ...metadata().points[0],
          data_status: "partial",
          is_preliminary: true,
          ranked_count: rank == null ? 0 : 1,
          warnings,
        },
      ],
    });
    const { contest, rerender } = renderCourier([row], {}, { data: list({ rows: [row], meta }) });
    const cells = within(
      within(screen.getByRole("table", { name: `Участники: ${cafe}` })).getAllByRole("row")[1],
    ).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent(rank == null ? /^—$/ : /^6$/);
    expect(cells[5]).toHaveTextContent(expected);
    expect(within(cells[5]).queryByText(/^Требуется проверка\.?$/)).not.toBeInTheDocument();
    expect(cells[5]).not.toHaveTextContent(pendingBoilerplate);
    if (kind === "role" || kind === "personal issue")
      expect(cells[5]).not.toHaveTextContent("Не подтверждена полнота учёта");
    const popup = {
      ...contest,
      detail: { ...contest.detail, open: true, employee: row, data: null, loading: true },
    };
    rerender(<ContestTab contest={popup} />);
    const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван", exact: true });
    const admission = within(dialog).getByRole("group", { name: "Допуск курьера", exact: true });
    expect(admission).toHaveTextContent(expected);
    expect(within(admission).queryByText(/^Требуется проверка\.?$/)).not.toBeInTheDocument();
    const loaded = details({
      summary: row,
      meta,
      rows: [],
      days: [],
      shifts: [],
      events: [],
      unclassified_events: [],
      pagination: { page: 1, per_page: 50, total: 0 },
    });
    rerender(
      <ContestTab
        contest={{ ...popup, detail: { ...popup.detail, data: loaded, loading: false } }}
      />,
    );
    expect(
      within(dialog).getByRole("group", { name: "Допуск курьера", exact: true }),
    ).toHaveTextContent(expected);
    expect(
      within(dialog).getByRole("group", { name: "Место за весь период", exact: true }),
    ).toHaveTextContent(rank == null ? "—" : "6");
    expect(row).toMatchObject({
      eligibility: "pending",
      rank,
      metrics: { delivered_orders: 120, confirmed_errors: null, waiting_remarks: null },
    });
  },
);

test("CON-CT07 courier cafe warnings cannot replace a different cafe's pending reason", () => {
  const rows = [
    courier({ rank: 4, eligibility: "pending", reason: pendingBoilerplate }),
    courier({
      employee_id: 8,
      employee_name: "Петров Пётр",
      point_id: 2,
      point_name: points[1].name,
      rank: 2,
      eligibility: "pending",
      reason: pendingBoilerplate,
    }),
  ];
  const warnings = [
    { ...errorCoverage, point_id: 1 },
    { ...remarkCoverage, point_id: 2 },
  ];
  const meta = metadata({
    nomination: "courier",
    warnings,
    points: metadata().points.map((point) => ({
      ...point,
      data_status: "partial",
      is_preliminary: true,
      ranked_count: 1,
      warnings: warnings.filter((warning) => warning.point_id === point.point_id),
    })),
  });
  const { contest, rerender } = renderCourier(rows, {}, { data: list({ rows, meta }) });
  const firstTable = screen.getByRole("table", { name: `Участники: ${cafe}` });
  expect(
    within(firstTable).getByText("Не подтверждена полнота учёта ошибок.", { exact: true }),
  ).toBeVisible();
  expect(
    within(firstTable).queryByText("Доставки рассчитаны; сведения о замечаниях требуют проверки.", {
      exact: true,
    }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: points[1].name, exact: true }));
  const secondTable = screen.getByRole("table", { name: `Участники: ${points[1].name}` });
  expect(
    within(secondTable).getByText("Доставки рассчитаны; сведения о замечаниях требуют проверки.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(
    within(secondTable).queryByText("Не подтверждена полнота учёта ошибок.", { exact: true }),
  ).not.toBeInTheDocument();
  rerender(
    <ContestTab
      contest={{
        ...contest,
        detail: { ...contest.detail, open: true, employee: rows[1], loading: true, data: null },
      }}
    />,
  );
  const admission = within(
    screen.getByRole("dialog", { name: "Детализация: Петров Пётр", exact: true }),
  ).getByRole("group", { name: "Допуск курьера", exact: true });
  expect(admission).toHaveTextContent("Доставки рассчитаны; сведения о замечаниях требуют проверки.");
  expect(admission).not.toHaveTextContent("Не подтверждена полнота учёта ошибок.");
  expect(rows.map((row) => row.rank)).toEqual([4, 2]);
});
