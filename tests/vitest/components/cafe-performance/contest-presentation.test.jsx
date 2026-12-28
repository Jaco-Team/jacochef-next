import { fireEvent, renderWithProviders, screen, within } from "../../render";
import { expect, test, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import ContestTab from "@/components/bi/cafe_performance/tabs/ContestTab";
import { uiTableColors } from "@/design-system/shared/tokens";
import { details, list, metadata, participant, points, uiContest } from "./fixtures";
import { managerReason } from "@/components/bi/cafe_performance/contest/managerPresentation";
import { courierReason } from "@/components/bi/cafe_performance/contest/courierPresentation";

const cafeName = points[0].name;
const sharedReason = "Источник смен за выбранный день недоступен.";
const privateReason = "Поварская роль в выбранном периоде не подтверждена.";
const rulesWarning = {
  code: "rules_provisional",
  message: "Используется предварительная версия правил расчёта; окончательные итоги не утверждены.",
};

test("CON-P18 courier preliminary places retain personal exclusions and move only shared coverage to calculation data", () => {
  const warning = {
    point_id: 1,
    code: "orders_coverage_unknown",
    date: "2026-09-02",
    message: "Полнота заказов не подтверждена.",
  };
  const rows = [
    participant({
      employee_id: 7,
      role: "Курьер",
      rank: 1,
      eligibility: "pending",
      reason: "Допуск курьера требует проверки роли и полноты персональных событий.",
      metrics: { delivered_orders: 120, confirmed_errors: null, waiting_remarks: null },
    }),
    participant({
      employee_id: 8,
      employee_name: "Петров Пётр",
      role: "Курьер",
      rank: null,
      eligibility: "ineligible",
      reason: "Есть подтверждённая ошибка или замечание об ожидании.",
      metrics: { delivered_orders: 90, confirmed_errors: 2, waiting_remarks: null },
    }),
    participant({
      employee_id: 9,
      employee_name: "Сидоров Сергей",
      role: "Курьер",
      rank: null,
      eligibility: "pending",
      reason: "Не подтверждена работа курьером.",
      metrics: { delivered_orders: 50, confirmed_errors: null, waiting_remarks: null },
    }),
  ];
  renderPresentation({
    rows,
    applied: { ...uiContest().applied, nomination: "courier" },
    draft: { nomination: "courier", employee_id: null },
    point: { ranked_count: 1, is_preliminary: true, data_status: "partial", warnings: [warning] },
    meta: { warnings: [warning] },
  });
  const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  const table = within(section).getByRole("table", { name: `Участники: ${cafeName}` });
  const cells = within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell"));
  expect(cells[0][0]).toHaveTextContent(/^1$/);
  expect(cells[0].at(-1)).toHaveTextContent(/^Причина проверки не указана в данных расчёта\.$/);
  expect(within(cells[0].at(-1)).queryByText("Допущен", { exact: true })).not.toBeInTheDocument();
  expect(cells[1].at(-1)).toHaveTextContent(/^Есть подтверждённые ошибки\.$/);
  expect(
    within(cells[1].at(-1)).queryByText("Не допущен", { exact: true }),
  ).not.toBeInTheDocument();
  expect(cells[1].at(-1)).not.toHaveTextContent(/замечания об ожидании/);
  expect(cells[2].at(-1)).toHaveTextContent("Не подтверждена работа курьером.");
  expect(within(table).queryByText(warning.message, { exact: true })).not.toBeInTheDocument();
  expect(within(section).getByText("Предварительный рейтинг", { exact: true })).toBeVisible();
  openCalculationData(within(section));
  expect(within(section).getAllByText(warning.message, { exact: true })).toHaveLength(1);
  expect(within(section).getByText("02.09.2026", { exact: true })).toBeVisible();
  expect(
    courierReason("Полнота заказов не подтверждена.", { eligibility: "pending", rank: null }),
  ).toBe("Полнота заказов не подтверждена.");
  expect(courierReason("Личное назначение требует проверки.", rows[1], [warning])).toBe(
    "Личное назначение требует проверки.",
  );
  expect(courierReason("", rows[1], [{ code: "unassigned_error", message: rows[1].reason }])).toBe(
    "Есть подтверждённые ошибки.",
  );
});

function openCalculationData(scope) {
  const button = scope.getByRole("button", { name: /^Данные расчёта/ });
  expect(button).toHaveAttribute("aria-expanded", "false");
  expect(button).toHaveAttribute("aria-controls");
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
}

function renderPresentation({ rows = [participant()], point = {}, meta = {}, ...extra } = {}) {
  const data = list({
    rows,
    pagination: { page: 1, per_page: 50, total: rows.length },
    meta: metadata({
      points: [{ ...metadata().points[0], participants_count: rows.length, ...point }],
      ...meta,
    }),
  });
  const contest = {
    ...uiContest(),
    data,
    changeSort: vi.fn(),
    openDetails: vi.fn(),
    closeDetails: vi.fn(),
    retry: vi.fn(),
    ...extra,
  };
  const view = renderWithProviders(<ContestTab contest={contest} />);
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  return { contest, ...view };
}

test.each([
  ["complete", false, "Данные полные"],
  ["partial", true, "Предварительный рейтинг"],
  ["pending", true, "Неполные данные"],
  ["error", true, "Ошибка данных"],
])(
  "CON-P01 %s cafe retains a named report section, status and available facts",
  (dataStatus, preliminary, statusLabel) => {
    const hasRank = ["complete", "partial"].includes(dataStatus);
    renderPresentation({
      rows: [participant({ rank: hasRank ? 8 : null })],
      point: {
        data_status: dataStatus,
        is_preliminary: preliminary,
        ranked_count: hasRank ? 1 : 0,
      },
      meta: { is_preliminary: preliminary },
    });
    const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
    expect(within(section).getByText(cafeName, { exact: true })).toBeVisible();
    expect(within(section).getByText(new RegExp(statusLabel))).toBeVisible();
    const table = within(section).getByRole("table", { name: `Участники: ${cafeName}` });
    expect(within(table).getByRole("columnheader", { name: /Нагрузка, мин\/ч/ })).toBeVisible();
    expect(within(table).getByText("27 ч 15 мин")).toBeVisible();
  },
);

test("CON-P02 calculated time identifies the result rather than the older source refresh", () => {
  renderPresentation({
    meta: { calculated_at: "2026-12-07T06:12:34Z", source_updated_at: "2026-12-03 20:00:00" },
  });
  expect(screen.getByRole("heading", { name: "Король кухни", exact: true })).toBeVisible();
  expect(screen.getByText(/^Период:/)).toHaveTextContent("01.09.2026 — 02.09.2026");
  expect(screen.getByText(/^Рассчитано:/)).toHaveTextContent("07.12.2026, 10:12");
  expect(screen.queryByText(/Обновлено:|Источник обновлён:|20:00/)).not.toBeInTheDocument();
});

test.each([
  ["kitchen_load", "Король кухни", "только смены поваром", "Чем больше минут на час", "50% нагрузки каждого стажёра"],
  ["quality", "Безупречность в работе", "смены на всех должностях", "отработал больше дней", "замечания не учитываем"],
  ["manager_speed", "Скорость и точность", "Порога по часам нет", "меньше нарушений на день ответственности", "свыше 40 минут и выдаче позже назначенного времени"],
  ["courier", "Мастер логистики", "хотя бы одна выполненная доставка", "выполнил больше доставок", "отсутствие личных ошибок и замечаний о долгом ожидании"],
])("CON-R01 %s displays one set of requirements and ranking rules across cafes", (nomination, title, admission, ranking, condition) => {
  renderPresentation({
    draft: { nomination, employee_id: null },
    applied: { ...uiContest().applied, nomination },
    meta: { nomination, points: metadata().points, quality_remarks_included: false,
      participation: nomination === "manager_speed" ? undefined : { mode: "monthly", min_hours: 168 } },
  });
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  const section = screen.getByRole("region", { name: `Условия номинации «${title}»` });
  expect(screen.getAllByRole("region", { name: /^Условия номинации/ })).toHaveLength(1);
  expect(section).toHaveTextContent("Кто участвует");
  expect(section).toHaveTextContent("Стажёры не участвуют");
  expect(section).not.toHaveTextContent(/отпуск/i);
  if (nomination === "manager_speed") {
    expect(section).not.toHaveTextContent("168 часов");
  } else {
    expect(section).toHaveTextContent(/в каждом полном месяце.*по графику.*не менее 168 часов/);
    expect(section).toHaveTextContent("Переработка в другие месяцы не компенсирует недобор");
    expect(section).toHaveTextContent("место предварительное");
    expect(section).not.toHaveTextContent("больше 168 часов");
  }
  expect(section).toHaveTextContent(admission);
  expect(section).toHaveTextContent(ranking);
  expect(section).toHaveTextContent(condition);
  expect(section).toHaveTextContent("При равном результате место общее.");
});

test.each(["kitchen_load", "quality", "courier"])("%s explains official leave in the monthly admission rules", (nomination) => {
  renderPresentation({
    draft: { nomination, employee_id: null },
    applied: { ...uiContest().applied, nomination },
    meta: { nomination, points: metadata().points,
      participation: { mode: "monthly", min_hours: 168, vacation_hours_per_day: 12 } },
  });
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  const section = screen.getByRole("region", { name: /^Условия номинации/ });
  expect(section).toHaveTextContent(/за каждый полный месяц.*не менее 168 часов.*по графику.*отпуска/);
  expect(section).toHaveTextContent("календарный день официального отпуска из графика отсутствий даёт 12 ч");
  expect(section).toHaveTextContent("14 дней отпуска без смен дают 168 ч.");
  expect(section).toHaveTextContent("есть смена в любом кафе");
  expect(section).toHaveTextContent("Больничные, декрет и другие отсутствия в зачёт не входят");
});

test("CON-R04 courier conditions describe three ratings with one hours threshold for all of them", () => {
  renderPresentation({
    draft: { nomination: "courier", employee_id: null },
    applied: { ...uiContest().applied, nomination: "courier" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  const section = screen.getByRole("region", { name: "Условия номинации «Мастер логистики»" });
  expect(section).toHaveTextContent(/не менее 168 часов.*только смены курьером.*общий для всех трёх вкладок.*Вкладка «По доставкам».*больше доставок.*Вкладка «Среднее время».*берём все доставки.*Вкладка «Среднее время в радиусе».*меньше среднее время в радиусе/);
});

test("saved calculations with a cumulative threshold retain their own explanation", () => {
  renderPresentation({ meta: { participation: { min_hours: 168, date_start: "2026-09-01" } } });
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  const section = screen.getByRole("region", { name: "Условия номинации «Король кухни»" });
  expect(section).toHaveTextContent("с 1 сентября отработал поваром больше 168 часов");
  expect(section).not.toHaveTextContent(/отпуск/i);
  expect(section).not.toHaveTextContent("в каждом полном месяце");
});

test("archived calculations without participation metadata do not show today's vacation rules", () => {
  renderPresentation({ applied: { ...uiContest().applied, version_id: 7 } });
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  expect(screen.getByRole("region", { name: /^Условия номинации/ })).not.toHaveTextContent(/отпуск/i);
});

test("CON-R02 quality explains included remarks only for the corresponding calculation", () => {
  renderPresentation({
    draft: { nomination: "quality", employee_id: null },
    applied: { ...uiContest().applied, nomination: "quality" },
    meta: { nomination: "quality", quality_remarks_included: true },
  });
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  const section = screen.getByRole("region", { name: /^Условия номинации/ });
  expect(section).toHaveTextContent("подтвердить отсутствие замечаний");
  expect(section).not.toHaveTextContent("замечания не учитываем");
});

test("CON-R03 changing to quality never uses the previous nomination's remarks flag", () => {
  renderPresentation({
    dirty: true,
    draft: { nomination: "quality", employee_id: null },
    meta: { quality_remarks_included: false },
  });
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  const section = screen.getByRole("region", { name: "Условия номинации «Безупречность в работе»" });
  expect(section).toHaveTextContent("утверждённые для конкурса виды");
  expect(section).not.toHaveTextContent("В этом расчёте");
});

test("CON-P03 changed nomination updates the draft heading while preserving the applied period, server rank and one apply notice", () => {
  const base = uiContest();
  renderPresentation({
    dirty: true,
    draft: { nomination: "courier", employee_id: 8 },
    applied: { ...base.applied, employee_id: 7 },
    meta: { requested_period: { date_start: "2026-09-01", date_end: "2026-09-02" } },
  });
  expect(screen.queryByText("Фильтры изменены. Нажмите «Показать».")).not.toBeInTheDocument();
  expect(screen.getAllByRole("status", { name: "Фильтры изменены", exact: true })).toHaveLength(1);
  expect(screen.getByRole("status", { name: "Фильтры изменены", exact: true })).toHaveTextContent(
    "Фильтры изменены. Нажмите «Показать», чтобы обновить данные.",
  );
  expect(screen.getByText(/^Рассчитано:/)).toHaveTextContent("07.12.2026, 10:00");
  expect(screen.getByRole("button", { name: "Мастер логистики", pressed: true })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Мастер логистики", exact: true })).toBeVisible();
  expect(screen.getByRole("status", { name: "Фильтры изменены" })).toHaveTextContent(
    "Ниже показан рейтинг «Король кухни».",
  );
  expect(
    screen.queryByRole("heading", { name: "Король кухни", exact: true }),
  ).not.toBeInTheDocument();
  expect(screen.getByText(/^Период: 01\.09\.2026 — 02\.09\.2026/)).toBeVisible();
  const table = screen.getByRole("table", { name: `Участники: ${cafeName}` });
  expect(within(table).getByRole("columnheader", { name: /Нагрузка, мин\/ч/ })).toBeVisible();
  expect(within(table).getByRole("cell", { name: "8", exact: true })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Условия" }));
  const conditions = screen.getByRole("region", { name: "Условия номинации «Мастер логистики»" });
  expect(conditions).toHaveTextContent("Опоздание само по себе не подтверждает замечание");
  expect(conditions).toHaveTextContent("один раз, отдельно от замечаний");
});

test("CON-P04 quality retains a raw cafe reason without row duplicates or loss of a personal exception", () => {
  const warning = { point_id: 1, date: "2026-09-01", code: "source_error", message: sharedReason };
  renderPresentation({
    rows: [
      participant({
        rank: null,
        eligibility: "pending",
        data_status: "pending",
        reason: sharedReason,
      }),
      participant({
        employee_id: 8,
        employee_name: "Петров Пётр",
        rank: null,
        eligibility: "pending",
        data_status: "pending",
        reason: `${sharedReason} ${privateReason}`,
      }),
    ],
    applied: { ...uiContest().applied, nomination: "quality" },
    draft: { nomination: "quality", employee_id: null },
    point: { data_status: "partial", is_preliminary: true, warnings: [warning] },
    meta: { is_preliminary: true, warnings: [warning] },
  });
  const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  expect(
    within(section).queryByText(/Источник смен за выбранный день недоступен\./),
  ).not.toBeInTheDocument();
  expect(within(section).getByText(privateReason, { exact: true })).toBeVisible();
  openCalculationData(within(section));
  expect(within(section).getAllByText(/Источник смен за выбранный день недоступен\./)).toHaveLength(
    1,
  );
  expect(within(section).getByText(/01\.09\.2026/)).toBeVisible();
  const table = within(section).getByRole("table", { name: `Участники: ${cafeName}` });
  expect(
    within(table).queryByText(/Источник смен за выбранный день недоступен\./),
  ).not.toBeInTheDocument();
  expect(within(table).getByText(privateReason, { exact: true })).toBeVisible();
  expect(
    within(within(table).getAllByRole("row")[1]).getAllByRole("cell").at(-1),
  ).toHaveTextContent(/Место не рассчитано|Требуется проверка/);
});

test("CON-P05 no methodology prose or raw flags leaks into a preliminary rating or detail", () => {
  const meta = metadata({
    rules_confirmed: false,
    rules_version: "contest-proposal-v1",
    is_preliminary: true,
    warnings: [rulesWarning],
  });
  const row = participant({
    data_status: "partial",
    rank: null,
    eligibility: "pending",
    reason: privateReason,
  });
  const { contest, rerender } = renderPresentation({ rows: [row], meta });
  const forbidden =
    /Правила расчёта ещё не утверждены|предварительная версия правил|окончательные итоги не утверждены|Версия правил:|Часовой пояс:|contest-proposal-v1|rules_provisional|hours_status|load_status/i;
  expect(screen.queryByText(forbidden)).not.toBeInTheDocument();
  expect(screen.getAllByText(/Предварительный результат/).length).toBeGreaterThan(0);
  expect(
    screen.getByText("Поварская роль подтверждена не за все дни.", { exact: true }),
  ).toBeVisible();
  rerender(
    <ContestTab
      contest={{
        ...contest,
        detail: {
          ...contest.detail,
          open: true,
          employee: row,
          data: details({ summary: row, meta }),
        },
      }}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван" });
  expect(within(dialog).queryByText(forbidden)).not.toBeInTheDocument();
  expect(within(dialog).getByText(privateReason, { exact: true })).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: "Закрыть детализацию", exact: true }));
  expect(contest.closeDetails).toHaveBeenCalledOnce();
});

test("CON-P06 confirmed zero remains distinct from unknown time under the same cafe warning", () => {
  renderPresentation({
    rows: [
      participant({
        metrics: {
          cook_seconds: 0,
          worked_seconds: 3600,
          workload_min_per_hour: 0,
          worked_days: 1,
        },
      }),
      participant({
        employee_id: 8,
        employee_name: "Петров Пётр",
        rank: null,
        eligibility: "pending",
        data_status: "pending",
        reason: "Нет полного подтверждённого отработанного времени.",
        metrics: {
          cook_seconds: 3600,
          worked_seconds: null,
          workload_min_per_hour: null,
          worked_days: null,
        },
      }),
    ],
    point: { data_status: "partial", is_preliminary: true },
  });
  const table = screen.getByRole("table", { name: `Участники: ${cafeName}` });
  const rows = within(table).getAllByRole("row").slice(1);
  expect(within(rows[0]).getByRole("cell", { name: "0,00", exact: true })).toBeVisible();
  expect(within(rows[0]).getByRole("cell", { name: "0 сек", exact: true })).toBeVisible();
  expect(
    within(rows[1]).queryByRole("cell", { name: "0,00", exact: true }),
  ).not.toBeInTheDocument();
  expect(within(rows[1]).getByText("Не подтверждено отработанное время.")).toBeVisible();
});

test("CON-P07 styling retains metric sort, details and the existing result when the modal closes", () => {
  const { contest, rerender } = renderPresentation({
    sortBy: "workload_min_per_hour",
    sortDir: "desc",
  });
  fireEvent.click(screen.getByRole("button", { name: /Нагрузка, мин\/ч/ }));
  expect(contest.changeSort).toHaveBeenCalledWith("workload_min_per_hour", "asc");
  fireEvent.click(screen.getByRole("button", { name: `Подробнее: Иванов Иван, ${cafeName}` }));
  expect(contest.openDetails).toHaveBeenCalledWith(contest.data.rows[0]);
  rerender(
    <ContestTab
      contest={{
        ...contest,
        detail: { ...contest.detail, open: true, employee: participant(), data: details() },
      }}
    />,
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Закрыть детализацию",
      exact: true,
    }),
  );
  expect(contest.closeDetails).toHaveBeenCalledOnce();
  rerender(<ContestTab contest={contest} />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  const table = screen.getByRole("table", { name: `Участники: ${cafeName}` });
  expect(within(table).getByRole("columnheader", { name: /Нагрузка, мин\/ч/ })).toHaveAttribute(
    "aria-sort",
    "descending",
  );
  expect(within(table).getByRole("cell", { name: "8", exact: true })).toBeVisible();
  expect(screen.getByText(/^Период: 01\.09\.2026 — 02\.09\.2026/)).toBeVisible();
});

test.each([1, 24])(
  "CON-P08 %s rendered participants retain 32px of space after the report content",
  (count) => {
    const rows = Array.from({ length: count }, (_, index) =>
      participant({ employee_id: 501 + index, employee_name: `Иванов Иван ${index + 1}` }),
    );
    const { container } = renderPresentation({ rows });
    const report = container.firstElementChild;
    const table = screen.getByRole("table", { name: `Участники: ${cafeName}` });
    expect(report).toContainElement(table);
    expect(within(table).getAllByRole("row")).toHaveLength(count + 1);
    expect(getComputedStyle(report).paddingBottom).toBe("32px");
  },
);

test.each(["", `${privateReason} ${sharedReason} ${privateReason}`])(
  "CON-P08B the full employee cell stays interactive with neutral hover and keyboard focus when reason is %j",
  async (reason) => {
    const user = userEvent.setup();
    const { contest } = renderPresentation({ rows: [participant({ reason })] });
    const action = screen.getByRole("button", { name: `Подробнее: Иванов Иван, ${cafeName}` });
    const style = getComputedStyle(action);
    expect(["transparent", "rgba(0, 0, 0, 0)"]).toContain(style.backgroundColor);
    expect(["0", "0px"]).toContain(style.borderRadius);
    expect(style.width).toBe("100%");
    expect(style.cursor).toBe("pointer");
    expect(style.display).toBe("flex");
    expect(style.color).toBe("rgb(204, 0, 51)");
    expect(style.fontWeight).toBe("700");
    expect(style.textDecoration).toBe("none");
    expect(style.position).toBe("static");
    expect(style.paddingTop).toBe("6px");
    expect(style.paddingBottom).toBe("6px");
    expect(style.paddingLeft).toBe("16px");
    expect(style.paddingRight).toBe("16px");
    expect(action).toHaveAttribute("type", "button");
    const cell = action.closest("td");
    expect(getComputedStyle(cell).padding).toBe("0px");
    expect(getComputedStyle(cell).position).toBe("relative");
    expect(getComputedStyle(cell).cursor).toBe("pointer");
    const row = action.closest("tr");
    const rowClass = [...row.classList].find((name) => name.startsWith("css-"));
    const rules = [];
    const collectRules = (items) => {
      for (const rule of items) {
        if (rule.selectorText) rules.push(rule);
        if (rule.cssRules) collectRules(rule.cssRules);
      }
    };
    for (const sheet of document.styleSheets) collectRules(sheet.cssRules);
    const color = document.createElement("span");
    color.style.color = uiTableColors.nameHover;
    const neutralColor = color.style.color;
    for (const state of [":hover", ":has(button:focus-visible)"]) {
      const rule = rules.find(
        (item) =>
          item.selectorText.replace(/\s+/g, "").includes(`.${rowClass}.${rowClass}${state}`) &&
          item.selectorText.replace(/\s+/g, "").includes(">.MuiTableCell-root"),
      );
      expect(rule).toBeDefined();
      color.style.color = rule.style.getPropertyValue("background-color");
      expect(color.style.color).toBe(neutralColor);
    }
    const actionClass = [...action.classList].find((name) => name.startsWith("css-"));
    const hitArea = rules.find((item) => item.selectorText.includes(`.${actionClass}::after`));
    expect(hitArea).toBeDefined();
    expect(hitArea.style.getPropertyValue("content")).toBe('\"\"');
    expect(hitArea.style.getPropertyValue("position")).toBe("absolute");
    expect(["0", "0px"]).toContain(hitArea.style.getPropertyValue("inset"));
    expect(hitArea.style.getPropertyValue("cursor")).toBe("pointer");
    const focusRule = rules.find((item) =>
      item.selectorText.includes(`.${actionClass}:focus-visible`),
    );
    expect(focusRule?.style.getPropertyValue("outline")).toBe("2px solid");
    expect(action.querySelector(".MuiTouchRipple-root")).toBeNull();
    fireEvent.click(within(row).getByRole("cell", { name: "8", exact: true }));
    expect(contest.openDetails).not.toHaveBeenCalled();
    await user.hover(action);
    await user.click(action);
    expect(contest.openDetails).toHaveBeenLastCalledWith(contest.data.rows[0]);
    contest.openDetails.mockClear();
    await user.tab({ shift: true });
    await user.tab();
    expect(action).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(contest.openDetails).toHaveBeenCalledTimes(2);
    expect(contest.openDetails).toHaveBeenNthCalledWith(1, contest.data.rows[0]);
    expect(contest.openDetails).toHaveBeenNthCalledWith(2, contest.data.rows[0]);
    expect(action).toHaveFocus();
  },
);

test("CON-P09 kitchen archive diagnostics show brief dated causes without raw employee or source internals", () => {
  const reason =
    "История роли не согласована с рабочей датой и должностью сотрудника Петров Иван Сергеевич. Нет подтверждённых поварских часов для нагрузки сотрудника Иванов Алексей Петрович. Нет подтверждённых поварских часов для нагрузки сотрудника Петров Иван Сергеевич. Нет подтверждённых поварских часов для нагрузки сотрудника Сидорова Анна Павловна.";
  const sourceReason =
    "Почасовая нагрузка не совпадает с исходными операциями по сотрудникам, часам и типам.";
  const warnings = [
    { point_id: 1, code: "load_partial", date: "2026-11-30", message: reason },
    { point_id: 1, code: "load_partial", date: "2026-11-30", message: sourceReason },
  ];
  const selected = { ...uiContest().applied, date_start: "2026-11-30", date_end: "2026-11-30" };
  renderPresentation({
    applied: selected,
    rows: [
      participant({
        employee_id: 2558,
        employee_name: "Петров И. С.",
        rank: null,
        eligibility: "pending",
        data_status: "pending",
        reason: privateReason,
        metrics: {
          cook_seconds: 3600,
          worked_seconds: null,
          workload_min_per_hour: null,
          worked_days: null,
        },
      }),
    ],
    point: { available_period: selected, data_status: "partial", is_preliminary: true, warnings },
    meta: {
      requested_period: selected,
      calculated_period: selected,
      is_preliminary: true,
      warnings,
    },
  });
  const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  expect(within(section).queryByText(reason, { exact: true })).not.toBeInTheDocument();
  expect(
    within(section).getByText("Не подтверждена работа поваром.", { exact: true }),
  ).toBeVisible();
  openCalculationData(within(section));
  const diagnostics = within(section).getByRole("region", { name: /^Данные расчёта/ });
  expect(
    within(diagnostics).queryByText("Данные за день требуют проверки.", { exact: true }),
  ).not.toBeInTheDocument();
  expect(
    within(diagnostics).getByText("Нагрузка расходится с журналом кухни.", { exact: true }),
  ).toBeVisible();
  expect(within(diagnostics).getAllByText("30.11.2026", { exact: true })).toHaveLength(1);
  expect(diagnostics).not.toHaveTextContent(
    /day_id|1617|2558|3439|Иванов Алексей|Петров Иван|Сидорова Анна|по сотрудникам, часам и типам/,
  );
});

test("CON-P10 kitchen employees have one brief personal state while common data retains its date", () => {
  const legacy =
    "История роли сотрудника Аношин Д. С. требует проверки. Нет подтверждённых часов у Носов С. В. и Юкова А. А.";
  const first = "История роли не согласована с рабочей датой и должностью.";
  const second = "Нет подтверждённых поварских часов для нагрузки.";
  const general = "Дата 30.11.2026; заказ №10; нагрузка 2558 секунд; 38,50 мин/ч.";
  const people = [
    { id: 2558, name: "Аношин Д. С." },
    { id: 10, name: "Носов С. В." },
    { id: 38, name: "Юкова А. А." },
  ];
  const warning = {
    point_id: 1,
    code: "load_partial",
    date: "2026-11-30",
    message: legacy,
    issues: [
      { employee_id: 2558, employee_name: "Аношин Д. С.", message: first },
      ...people.map((person) => ({
        employee_id: person.id,
        employee_name: person.name,
        message: second,
      })),
      { message: general },
    ],
  };
  const selected = { ...uiContest().applied, date_start: "2026-11-30", date_end: "2026-11-30" };
  const rows = people.map((person) =>
    participant({
      employee_id: person.id,
      employee_name: person.name,
      rank: null,
      eligibility: "pending",
      data_status: "pending",
      reason: person.id === 2558 ? privateReason : "",
      metrics: {
        cook_seconds: 3600,
        worked_seconds: null,
        workload_min_per_hour: null,
        worked_days: null,
      },
    }),
  );
  renderPresentation({
    rows,
    applied: selected,
    point: { available_period: selected, data_status: "partial", warnings: [warning] },
    meta: { requested_period: selected, calculated_period: selected, warnings: [warning] },
  });
  const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  const table = within(section).getByRole("table", { name: `Участники: ${cafeName}` });
  expect(within(table).getByRole("columnheader", { name: "Состояние", exact: true })).toBeVisible();
  for (const person of people) {
    const row = within(table)
      .getByRole("button", { name: `Подробнее: ${person.name}, ${cafeName}` })
      .closest("tr");
    const state = within(row).getAllByRole("cell").at(-1);
    expect(state).toHaveTextContent("Не подтверждено отработанное время.");
    expect(state).not.toHaveTextContent(
      /Аношин|Носов|Юкова|day_id|employee_id|30\.11\.2026|Нет подтверждённых поварских часов|История роли не согласована/,
    );
  }
  expect(
    within(table).queryByText("Не подтверждена работа поваром.", { exact: true }),
  ).not.toBeInTheDocument();
  expect(
    within(table).getAllByText("Не подтверждено отработанное время.", { exact: true }),
  ).toHaveLength(3);
  openCalculationData(within(section));
  const diagnostics = within(section).getByRole("region", { name: /^Данные расчёта/ });
  expect(within(diagnostics).queryByText(legacy, { exact: true })).not.toBeInTheDocument();
  expect(within(diagnostics).queryByText(first, { exact: true })).not.toBeInTheDocument();
  expect(within(diagnostics).queryByText(second, { exact: true })).not.toBeInTheDocument();
  expect(diagnostics).not.toHaveTextContent(/Аношин|Носов|Юкова|day_id|employee_id/);
  expect(within(diagnostics).getAllByText("30.11.2026", { exact: true })).toHaveLength(1);
  expect(
    within(diagnostics).getByText("Данные за день требуют проверки.", { exact: true }),
  ).toBeVisible();
  expect(within(diagnostics).queryByText(general, { exact: true })).not.toBeInTheDocument();
});

test("CON-P11 quality keeps orphan and filtered-out personal issues readable without adding rank rows", () => {
  const orphanName = "Орлов Олег Ильич";
  const filteredName = "Носов С. В.";
  const orphanReason = "Не найдена запись о смене за выбранный день.";
  const filteredReason = "Нет подтверждённых поварских часов для нагрузки.";
  const selected = {
    ...uiContest().applied,
    nomination: "quality",
    date_start: "2026-11-30",
    date_end: "2026-11-30",
    employee_id: 2558,
  };
  const warning = {
    point_id: 1,
    code: "load_partial",
    date: "2026-11-30",
    message: "Требуется проверка записей сотрудников.",
    issues: [
      { employee_id: 999, employee_name: orphanName, message: orphanReason },
      { employee_id: 10, employee_name: filteredName, message: filteredReason },
    ],
  };
  renderPresentation({
    rows: [participant({ employee_id: 2558, employee_name: "Аношин Д. С.", rank: 8 })],
    applied: selected,
    draft: { nomination: "quality", employee_id: 2558 },
    point: {
      participants_count: 3,
      available_period: selected,
      data_status: "partial",
      warnings: [warning],
    },
    meta: { requested_period: selected, calculated_period: selected, warnings: [warning] },
  });
  const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  const table = within(section).getByRole("table", { name: `Участники: ${cafeName}` });
  expect(within(table).getAllByRole("row")).toHaveLength(2);
  expect(within(table).getByRole("cell", { name: "8", exact: true })).toBeVisible();
  expect(within(table).queryByText(orphanName)).not.toBeInTheDocument();
  expect(within(table).queryByText(filteredName)).not.toBeInTheDocument();
  openCalculationData(within(section));
  const diagnostics = within(section).getByRole("region", { name: /^Данные расчёта/ });
  for (const text of [orphanName, filteredName, orphanReason, filteredReason])
    expect(within(diagnostics).getByText(text, { exact: true })).toBeVisible();
  expect(within(diagnostics).getAllByText("30.11.2026", { exact: true })).toHaveLength(1);
  expect(diagnostics).not.toHaveTextContent(/day_id|employee_id|сотрудника 999|сотрудника 10/);
});

test.each([
  [
    "Поварская нагрузка",
    "Суммарное время за период. Повар — этап 1, этап 2, этап 3 для пиццы. Наставник — этап 1, этап 2, этап 3 для пиццы. Нагрузку по предзаказу учитываем на назначенную дату и час.",
  ],
  [
    "Отработано поваром",
    "Время работы поваром, учтённое по интервалам смены за выбранный период. Если в час предзаказа нет отработанного времени, проверяем смену и поварскую роль на начало каждого этапа приготовления. Рабочие часы не переносим.",
  ],
  [
    "Нагрузка, мин/ч",
    "Поварскую нагрузку в минутах делим на время работы поваром в часах. За период берём общие суммы. Результат округляем до двух знаков при показе.",
  ],
  ["Отработано дней", "Число дней с положительным временем работы поваром за выбранный период."],
])(
  "CON-P12 kitchen %s has a separate MetricLabel hint that does not trigger sorting",
  async (label, text) => {
    const user = userEvent.setup();
    const { contest } = renderPresentation();
    const hint = screen.getByLabelText(`Описание термина ${label}`);
    expect(hint).toHaveAttribute("tabindex", "0");
    expect(hint.closest(".MuiTableSortLabel-root")).toBeNull();
    await user.hover(hint);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(text);
    await user.click(hint);
    await user.tab({ shift: true });
    await user.tab();
    expect(hint).toHaveFocus();
    expect(contest.changeSort).not.toHaveBeenCalled();
  },
);

test.each([
  [
    "Подтверждённые ошибки",
    "Количество подтверждённых персональных ошибок за выбранный период. 0 — отсутствие ошибок подтверждено; прочерк — данных для проверки недостаточно.",
  ],
  [
    "Подтверждённые замечания",
    "Количество подтверждённых персональных замечаний за выбранный период. 0 — отсутствие замечаний подтверждено; прочерк — данных для проверки недостаточно.",
  ],
  [
    "Отработано дней",
    "Число отработанных дней сотрудника за выбранный период по данным графика, независимо от должности. Прочерк — данных недостаточно.",
  ],
])(
  "CON-Q01 quality %s has a separate accessible hint without triggering sort",
  async (label, text) => {
    const base = uiContest();
    const user = userEvent.setup();
    const { contest } = renderPresentation({
      applied: { ...base.applied, nomination: "quality" },
      draft: { nomination: "quality", employee_id: null },
    });
    const hint = screen.getByLabelText(`Описание термина ${label}`);
    expect(hint).toHaveAttribute("tabindex", "0");
    expect(hint.closest(".MuiTableSortLabel-root")).toBeNull();
    await user.hover(hint);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(text);
    await user.click(hint);
    await user.tab({ shift: true });
    await user.tab();
    expect(hint).toHaveFocus();
    expect(contest.changeSort).not.toHaveBeenCalled();
  },
);

test.each([
  [2, 0, "Есть подтверждённые ошибки."],
  [0, 3, "Есть подтверждённые замечания."],
  [2, 1, "Есть подтверждённые ошибки и замечания."],
  [null, 1, "Есть подтверждённые замечания."],
])(
  "CON-Q02 known quality counts (%s/%s) explain server disqualification consistently in row and detail",
  (errors, remarks, reason) => {
    const base = uiContest();
    const row = participant({
      rank: null,
      eligibility: "ineligible",
      reason: "Есть подтверждённые персональные ошибки или замечания.",
      metrics: { confirmed_errors: errors, confirmed_remarks: remarks, worked_days: 2 },
    });
    const { contest, rerender } = renderPresentation({
      rows: [row],
      applied: { ...base.applied, nomination: "quality" },
      draft: { nomination: "quality", employee_id: null },
    });
    const table = screen.getByRole("table", { name: `Участники: ${cafeName}` });
    expect(within(table).queryByText("Не допущен", { exact: true })).not.toBeInTheDocument();
    expect(within(table).getByText(reason, { exact: true })).toBeVisible();
    const events = [
      errors > 0
        ? {
            source: "err_order_price_users",
            kind: "error",
            quantity: errors,
            event_id: 1,
            name: "Ошибка",
            order_id: 123,
            event_date: "2026-09-01",
          }
        : null,
      remarks > 0
        ? {
            source: "fines_err",
            kind: "remark",
            quantity: remarks,
            event_id: 2,
            name: "Замечание",
            order_id: 124,
            event_date: "2026-09-02",
          }
        : null,
    ].filter(Boolean);
    rerender(
      <ContestTab
        contest={{
          ...contest,
          detail: {
            ...contest.detail,
            open: true,
            employee: row,
            data: details({
              summary: row,
              rows: events,
              events,
              days: [],
              shifts: [],
              pagination: { page: 1, per_page: 50, total: events.length },
            }),
          },
        }}
      />,
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByText("Допуск: Не допущен")).not.toBeInTheDocument();
    expect(within(dialog).getByText(reason, { exact: true })).toBeVisible();
  },
);

test("CON-Q03 mixed quality roster retains shared coverage only in calculation data and personal exceptions without an extra note", () => {
  const base = uiContest();
  const coverage = "Полнота персонального учёта ошибок не подтверждена.";
  const warning = {
    point_id: 1,
    code: "error_coverage_unconfirmed",
    date: "2026-09-01",
    message: coverage,
  };
  const rows = [
    participant({
      rank: null,
      eligibility: "ineligible",
      reason: "Есть подтверждённые персональные ошибки или замечания.",
      metrics: { confirmed_errors: 1, confirmed_remarks: 0, worked_days: 2 },
    }),
    participant({
      employee_id: 8,
      employee_name: "Петров Пётр",
      rank: null,
      eligibility: "pending",
      reason: "Нельзя подтвердить отсутствие ошибок и замечаний за весь период.",
    }),
    participant({
      employee_id: 9,
      employee_name: "Сидорова Анна",
      rank: null,
      eligibility: "pending",
      reason:
        "Нельзя подтвердить отсутствие ошибок и замечаний за весь период. Не установлена дата личного события.",
    }),
  ];
  renderPresentation({
    rows,
    point: { data_status: "partial", warnings: [warning] },
    meta: { all_participants: true, warnings: [warning] },
    applied: { ...base.applied, nomination: "quality" },
    draft: { nomination: "quality", employee_id: null },
  });
  expect(
    screen.queryByText("Места можно рассчитать после подтверждения полноты данных."),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText("Нет участников без подтверждённых ошибок и замечаний."),
  ).not.toBeInTheDocument();
  const table = screen.getByRole("table", { name: `Участники: ${cafeName}` });
  expect(
    within(table).queryByText(/Отсутствие ошибок и замечаний не подтверждено/),
  ).not.toBeInTheDocument();
  expect(within(table).getByText("Не установлена дата личного события.")).toBeVisible();
  expect(within(table).getAllByText("Требуется проверка", { exact: true })).toHaveLength(1);
  openCalculationData(within(screen.getByRole("region", { name: `Рейтинг: ${cafeName}` })));
  expect(screen.getAllByText(coverage, { exact: true })).toHaveLength(1);
  expect(within(table).queryByText(coverage, { exact: true })).not.toBeInTheDocument();
});

test("CON-Q04 quality attribution conflict is human-readable in the row, details and scoped/global calculation data", () => {
  const raw =
    "Назначение виновного отличается от дополнительного решения; используется err_order_price_users.user_id.";
  const explanation =
    "Назначение сотрудника расходится с дополнительным решением. В расчёте использована основная запись.";
  const base = uiContest();
  const row = participant({
    rank: null,
    eligibility: "ineligible",
    reason: `Есть подтверждённые персональные ошибки или замечания. ${raw}`,
    metrics: { confirmed_errors: 1, confirmed_remarks: 0, worked_days: 2 },
  });
  const { contest, rerender } = renderPresentation({
    rows: [row],
    applied: { ...base.applied, nomination: "quality" },
    draft: { nomination: "quality", employee_id: null },
  });
  const table = screen.getByRole("table", { name: `Участники: ${cafeName}` });
  expect(table).toHaveTextContent("Есть подтверждённые ошибки. Ответственного нужно сверить.");
  expect(table).not.toHaveTextContent(/err_order_price_users|user_id/);
  rerender(
    <ContestTab
      contest={{
        ...contest,
        detail: {
          ...contest.detail,
          open: true,
          employee: row,
          data: details({ summary: row, days: [], rows: [], events: [], shifts: [] }),
        },
      }}
    />,
  );
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent(explanation);
  expect(dialog).not.toHaveTextContent(/err_order_price_users|user_id/);
  expect(
    within(
      within(dialog).getByRole("group", { name: "Подтверждённые ошибки", exact: true }),
    ).getByText("1", { exact: true }),
  ).toBeVisible();
  const warning = {
    point_id: 1,
    code: "decision_mismatch",
    date: "2026-09-01",
    message: raw,
    issues: [
      { employee_id: 99, employee_name: "Петров Пётр", message: raw },
      { message: "Другое основание сохранено." },
    ],
  };
  const meta = metadata({ warnings: [warning] });
  rerender(<ContestTab contest={{ ...contest, data: list({ rows: [row], meta }) }} />);
  const region = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  openCalculationData(within(region));
  expect(region).toHaveTextContent(explanation);
  expect(region).toHaveTextContent("Другое основание сохранено.");
  expect(region).toHaveTextContent("01.09.2026");
  expect(region).not.toHaveTextContent(/err_order_price_users|user_id/);
  rerender(
    <ContestTab
      contest={{
        ...contest,
        data: list({
          rows: [],
          meta: metadata({
            points: [],
            warnings: [{ ...warning, point_id: undefined, issues: undefined }],
          }),
        }),
      }}
    />,
  );
  openCalculationData(screen);
  expect(screen.getByText(explanation, { exact: true })).toBeVisible();
  expect(screen.queryByText(/err_order_price_users|user_id/)).not.toBeInTheDocument();
});

test.each(["quality", "manager_speed", "kitchen_load", "courier"])(
  "CON-Q06 each cafe exposes only its actual %s period while requested dates/source warnings remain intact",
  (nomination) => {
    const base = uiContest();
    const selected = {
      ...base.applied,
      nomination,
      date_start: "2026-11-01",
      date_end: "2026-12-08",
    };
    const first = { date_start: "2026-11-01", date_end: "2026-12-03" };
    const second = { date_start: "2026-11-10", date_end: "2026-12-03" };
    const warning = {
      point_id: 1,
      code: nomination === "kitchen_load" ? "load_missing" : "orders_coverage_unknown",
      date: "2026-12-06",
      message: "Полнота источника заказов за период не подтверждена.",
    };
    const rows = [
      participant({ rank: 1 }),
      participant({ point_id: 2, point_name: points[1].name, employee_id: 8, rank: 2 }),
    ];
    renderPresentation({
      rows,
      applied: selected,
      draft: { nomination, employee_id: null },
      meta: {
        requested_period: selected,
        calculated_period: first,
        warnings: [warning],
        points: [
          {
            ...metadata().points[0],
            calculated_period: first,
            available_period: first,
            is_preliminary: true,
            ranked_count: 1,
          },
          {
            ...metadata().points[1],
            calculated_period: second,
            available_period: second,
            is_preliminary: true,
            ranked_count: 1,
          },
        ],
      },
    });
    expect(screen.getByText("Период: 01.11.2026 — 08.12.2026")).toBeVisible();
    const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
    expect(within(section).getByText("Рассчитанный период: 01.11.2026 — 03.12.2026")).toBeVisible();
    expect(within(section).getByText("Предварительный рейтинг", { exact: true })).toBeVisible();
    openCalculationData(within(section));
    expect(
      within(section).getByText(
        nomination === "kitchen_load" ? "Нагрузка за день не подтверждена." : warning.message,
        { exact: true },
      ),
    ).toBeVisible();
    expect(within(section).getByText("06.12.2026", { exact: true })).toBeVisible();
    expect(
      within(section).queryByText(
        /Доступные даты: 01.11.2026|Доступный период расчёта: 01.11.2026/,
      ),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: points[1].name, exact: true }));
    const other = screen.getByRole("region", { name: `Рейтинг: ${points[1].name}` });
    expect(within(other).getByText("Рассчитанный период: 10.11.2026 — 03.12.2026")).toBeVisible();
    expect(
      within(other).queryByText("Рассчитанный период: 01.11.2026 — 03.12.2026"),
    ).not.toBeInTheDocument();
  },
);

test("CON-P13 kitchen keeps only a concise state and dated human calculation causes while details retain source evidence", () => {
  const raw =
    "Нет полного подтверждённого отработанного времени. worked_sec=NULL; hours_status=partial; user_all_time_work.";
  const source =
    "Почасовая нагрузка не совпадает с исходными операциями по сотрудникам, часам и типам.";
  const row = participant({
    rank: null,
    eligibility: "pending",
    data_status: "pending",
    reason: raw,
    metrics: {
      cook_seconds: 3600,
      worked_seconds: null,
      workload_min_per_hour: null,
      worked_days: null,
    },
  });
  const warnings = [
    { point_id: 1, code: "load_partial", date: "2026-09-01", message: source },
    {
      point_id: 1,
      code: "load_partial",
      date: "2026-09-01",
      message: "worked_sec=NULL; общая проверка дня.",
    },
    {
      point_id: 1,
      code: "unknown_internal_code",
      date: "2026-09-02",
      message: "worked_sec=NULL; user_all_time_work; internal debug.",
    },
  ];
  const { contest, rerender } = renderPresentation({
    rows: [row],
    point: { data_status: "partial", warnings },
    meta: { warnings },
  });
  const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  const table = within(section).getByRole("table");
  const state = within(within(table).getAllByRole("row")[1]).getAllByRole("cell").at(-1);
  expect(state).toHaveTextContent(/^Не подтверждено отработанное время\.$/);
  expect(section).not.toHaveTextContent(
    /worked_sec|NULL|hours_status|user_all_time_work|internal debug/,
  );
  openCalculationData(within(section));
  expect(within(section).getByText("Нагрузка расходится с журналом кухни.")).toBeVisible();
  expect(within(section).getAllByText("01.09.2026", { exact: true })).toHaveLength(1);
  expect(within(section).getByText("01.09.2026", { exact: true })).toBeVisible();
  expect(
    within(section).queryByText("Данные за день требуют проверки.", { exact: true }),
  ).not.toBeInTheDocument();
  expect(section).not.toHaveTextContent(
    /worked_sec|NULL|hours_status|user_all_time_work|internal debug|по сотрудникам, часам и типам/,
  );
  rerender(
    <ContestTab
      contest={{
        ...contest,
        detail: { ...contest.detail, open: true, employee: row, data: details({ summary: row }) },
      }}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван" });
  expect(within(dialog).getByText(raw, { exact: true })).toBeVisible();
});

test("CON-P14 old archive issues do not replace a ranked kitchen employee's known current hours with a blocking state", () => {
  const warning = {
    point_id: 1,
    code: "load_partial",
    date: "2026-09-01",
    message: "Требуется проверка архива.",
    issues: [
      {
        employee_id: 7,
        employee_name: "Иванов Иван",
        message: "История роли не согласована с рабочей датой и должностью.",
      },
    ],
  };
  renderPresentation({
    point: { data_status: "partial", warnings: [warning] },
    meta: { warnings: [warning] },
  });
  const row = screen
    .getByRole("button", { name: `Подробнее: Иванов Иван, ${cafeName}` })
    .closest("tr");
  expect(within(row).getAllByRole("cell")[0]).toHaveTextContent("8");
  expect(within(row).getAllByRole("cell").at(-1)).toHaveTextContent(/^—$/);
  expect(row).not.toHaveTextContent(/Не подтверждена работа|Место не рассчитано|История роли/);
});

test.each([false, true])(
  "CON-P14B kitchen role-change workload review takes priority over outside-shift reason (%s)",
  (outsideShift) => {
    const reason = `${outsideShift ? "Есть поварские операции вне учтённых часов смены. " : ""}Нагрузка за время работы в другой роли требует сверки.`;
    renderPresentation({
      rows: [
        participant({
          rank: null,
          eligibility: "pending",
          data_status: "partial",
          reason,
          metrics: {
            cook_seconds: 1800,
            worked_seconds: 3600,
            workload_min_per_hour: null,
            worked_days: 1,
          },
        }),
      ],
      point: { data_status: "partial" },
    });
    const row = screen
      .getByRole("button", { name: `Подробнее: Иванов Иван, ${cafeName}` })
      .closest("tr");
    const cells = within(row).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent(/^—$/);
    expect(cells[4]).toHaveTextContent(/^1 ч 0 мин$/);
    expect(cells[5]).toHaveTextContent(/^—$/);
    expect(cells.at(-1)).toHaveTextContent(/^Нагрузка при смене роли требует сверки\.$/);
    expect(
      within(row).queryByText("Есть операции вне учтённой смены.", { exact: true }),
    ).not.toBeInTheDocument();
  },
);

test.each([
  [null, 7200, "Нагрузка за часть периода требует сверки.", "Нагрузка требует сверки."],
  [
    null,
    7200,
    "Почасовая нагрузка не совпадает с исходными операциями по сотрудникам, часам и типам.",
    "Нагрузка расходится с журналом кухни.",
  ],
  [
    null,
    7200,
    "Поварская роль в выбранном периоде не подтверждена.",
    "Поварская роль подтверждена не за все дни.",
  ],
  [
    null,
    0,
    "Поварская роль в выбранном периоде не подтверждена.",
    "Не подтверждена работа поваром.",
  ],
  [
    null,
    null,
    "Поварская роль в выбранном периоде не подтверждена. Нет полного подтверждённого отработанного времени.",
    "Не подтверждено отработанное время.",
  ],
  [
    null,
    null,
    "Запись о смене сотрудника не найдена; основание участия требует проверки.",
    "Не найдена смена сотрудника.",
  ],
  [8, 7200, "", "—"],
  [null, 7200, "", "Место не рассчитано"],
])(
  "CON-P14C kitchen rank %s with known hours %s shows its real blocker %s instead of outside-shift warning",
  (rank, workedSeconds, blocker, expected) => {
    const reason = `Есть поварские операции вне учтённых часов смены.${blocker ? ` ${blocker}` : ""}`;
    const warning = {
      point_id: 1,
      code: "load_partial",
      date: "2026-09-01",
      message: "Требуется проверка данных кафе.",
    };
    const row = participant({
      rank,
      reason,
      eligibility: rank == null ? "pending" : "eligible",
      data_status: "partial",
      metrics: {
        cook_seconds: 3600,
        worked_seconds: workedSeconds,
        workload_min_per_hour: rank == null ? null : 30,
        worked_days: workedSeconds > 0 ? 1 : null,
      },
    });
    renderPresentation({
      rows: [row],
      point: { data_status: "partial", warnings: [warning] },
      meta: { warnings: [warning] },
    });
    const shown = screen
      .getByRole("button", { name: `Подробнее: Иванов Иван, ${cafeName}` })
      .closest("tr");
    const cells = within(shown).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent(rank == null ? /^—$/ : /^8$/);
    expect(cells.at(-1).textContent).toBe(expected);
    expect(shown).not.toHaveTextContent(/Есть операции вне|Есть поварские операции/);
  },
);

test("CON-P14D kitchen blockers remain specific after switching cafes and outside-shift evidence stays in personal details", () => {
  const outside = "Есть поварские операции вне учтённых часов смены.";
  const first = participant({ rank: 1, reason: outside });
  const second = participant({
    point_id: 2,
    point_name: points[1].name,
    employee_id: 8,
    employee_name: "Другой повар",
    rank: null,
    reason: `${outside} Нагрузка за часть периода требует сверки.`,
  });
  const meta = metadata();
  const { contest, rerender } = renderPresentation({
    rows: [first, second],
    meta: { points: meta.points },
  });
  const firstRow = screen
    .getByRole("button", { name: `Подробнее: Иванов Иван, ${cafeName}` })
    .closest("tr");
  expect(within(firstRow).getAllByRole("cell").at(-1)).toHaveTextContent(/^—$/);
  fireEvent.click(screen.getByRole("tab", { name: points[1].name, exact: true }));
  const secondRow = screen
    .getByRole("button", { name: `Подробнее: Другой повар, ${points[1].name}` })
    .closest("tr");
  expect(within(secondRow).getAllByRole("cell").at(-1)).toHaveTextContent(
    /^Нагрузка требует сверки\.$/,
  );
  rerender(
    <ContestTab
      contest={{
        ...contest,
        detail: {
          ...contest.detail,
          open: true,
          employee: second,
          data: details({ summary: second, meta }),
        },
      }}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Детализация: Другой повар" });
  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    "Нагрузка за часть периода требует сверки.",
  );
  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    "Есть операции вне подтверждённых часов работы поваром.",
  );
});

test.each([
  [8, null, "Предварительный рейтинг"],
  [8, 3, "Предварительный рейтинг"],
  [0, null, "Неполные данные"],
  [8, 3, "Ошибка данных", "error"],
])(
  "CON-P15 kitchen cafe-wide ranked_count %s keeps its status under employee filtering (visible rank %s)",
  (rankedCount, rank, label, dataStatus = "partial") => {
    const row = participant({
      rank,
      reason: rank == null ? "Нет полного подтверждённого отработанного времени." : "",
      metrics: {
        cook_seconds: 3600,
        worked_seconds: rank == null ? null : 7200,
        workload_min_per_hour: rank == null ? null : 30,
        worked_days: rank == null ? null : 1,
      },
    });
    renderPresentation({
      rows: [row],
      applied: { ...uiContest().applied, employee_id: 7 },
      draft: { nomination: "kitchen_load", employee_id: 7 },
      point: {
        participants_count: 9,
        ranked_count: rankedCount,
        data_status: dataStatus,
        is_preliminary: true,
      },
      meta: { is_preliminary: true },
    });
    const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
    expect(within(section).getByText(label, { exact: true })).toBeVisible();
    if (rankedCount > 0)
      expect(
        within(section).queryByText("Неполные данные", { exact: true }),
      ).not.toBeInTheDocument();
    else
      expect(
        within(section).queryByText("Предварительный рейтинг", { exact: true }),
      ).not.toBeInTheDocument();
    const tableRow = within(section)
      .getByRole("button", { name: `Подробнее: Иванов Иван, ${cafeName}` })
      .closest("tr");
    expect(within(tableRow).getAllByRole("cell")[0]).toHaveTextContent(rank == null ? "—" : "3");
  },
);

test("CON-P16 reviewed kitchen load keeps the cafe and date while a personal review state stays concise", () => {
  const warning = {
    point_id: 1,
    code: "load_reviewed",
    date: "2026-09-01",
    message: "Техническое подтверждение сверки журнала.",
  };
  const otherWarning = {
    point_id: 2,
    code: "load_missing",
    date: "2026-09-02",
    message: "Нет подтверждённой нагрузки за день.",
  };
  const rows = [
    participant({ rank: 3, reason: "Нагрузка за часть периода требует сверки." }),
    participant({
      point_id: 2,
      point_name: points[1].name,
      employee_id: 8,
      employee_name: "Другой повар",
      rank: null,
    }),
  ];
  renderPresentation({
    rows,
    meta: {
      is_preliminary: true,
      warnings: [warning, otherWarning],
      points: [
        {
          ...metadata().points[0],
          ranked_count: 1,
          is_preliminary: true,
          data_status: "partial",
          warnings: [warning],
        },
        {
          ...metadata().points[1],
          ranked_count: 0,
          is_preliminary: true,
          data_status: "partial",
          warnings: [otherWarning],
        },
      ],
    },
  });
  const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  expect(within(section).getByText("Предварительный рейтинг", { exact: true })).toBeVisible();
  const row = within(section)
    .getByRole("button", { name: `Подробнее: Иванов Иван, ${cafeName}` })
    .closest("tr");
  expect(within(row).getAllByRole("cell").at(-1)).toHaveTextContent(/^Нагрузка требует сверки\.$/);
  expect(section).not.toHaveTextContent(/Техническое подтверждение|Нагрузка за часть периода/);
  openCalculationData(within(section));
  expect(
    within(section).getByText("Нагрузка сверена с журналом кухни.", { exact: true }),
  ).toBeVisible();
  expect(within(section).getByText("01.09.2026", { exact: true })).toBeVisible();
  expect(within(section).queryByText("02.09.2026", { exact: true })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: points[1].name, exact: true }));
  const other = screen.getByRole("region", { name: `Рейтинг: ${points[1].name}` });
  expect(within(other).getByText("Неполные данные", { exact: true })).toBeVisible();
  openCalculationData(within(other));
  expect(
    within(other).getByText("Нагрузка за день не подтверждена.", { exact: true }),
  ).toBeVisible();
  expect(within(other).getByText("02.09.2026", { exact: true })).toBeVisible();
  expect(other).not.toHaveTextContent(/Нагрузка сверена с журналом кухни|01\.09\.2026/);
});

test.each(["quality", "manager_speed", "courier"])(
  "CON-P17 %s uses its own preliminary status with ranked metadata",
  (nomination) => {
    renderPresentation({
      applied: { ...uiContest().applied, nomination },
      draft: { nomination, employee_id: null },
      point: { ranked_count: 8, is_preliminary: true, data_status: "partial" },
      meta: { is_preliminary: true },
    });
    const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
    expect(within(section).getByText("Предварительный рейтинг", { exact: true })).toBeVisible();
    expect(within(section).queryByText("Неполные данные", { exact: true })).not.toBeInTheDocument();
  },
);

test.each([
  ["Дней ответственным", /назначен ответственным за кафе/],
  ["Заказов с измерением", /корректным временем оформления и отдачи/],
  ["Заказы дольше 40 минут", /строго больше 40 минут\. Ровно 40 минут не учитывается/],
  ["Среднее время отдачи", /Справочный показатель, на место не влияет/],
])(
  "CON-M01 manager %s provides a keyboard-accessible independent metric hint",
  async (label, explanation) => {
    const base = uiContest();
    const user = userEvent.setup();
    const { contest } = renderPresentation({
      applied: { ...base.applied, nomination: "manager_speed" },
      draft: { nomination: "manager_speed", employee_id: null },
    });
    const hint = screen.getByLabelText(`Описание термина ${label}`);
    expect(hint).toHaveAttribute("tabindex", "0");
    expect(hint.closest(".MuiTableSortLabel-root")).toBeNull();
    await user.hover(hint);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(explanation);
    if (label === "Заказов с измерением")
      expect(screen.getByRole("tooltip")).toHaveTextContent(/что произошло раньше/);
    if (label === "Среднее время отдачи")
      expect(screen.getByRole("tooltip")).toHaveTextContent(/включая предзаказы, выданные вовремя/);
    if (label === "Заказы дольше 40 минут") {
      expect(screen.getByRole("tooltip")).toHaveTextContent(/позже назначенного времени/);
      expect(screen.getByRole("tooltip")).toHaveTextContent(
        "Для места число таких заказов делится на дни ответственным. Чем меньше результат, тем выше место. При равном результате место общее.",
      );
    }
    await user.click(hint);
    await user.tab({ shift: true });
    await user.tab();
    expect(hint).toHaveFocus();
    expect(contest.changeSort).not.toHaveBeenCalled();
  },
);

test("CON-M02 manager table preserves roles, server places, unknowns, dated warnings and specific reasons", () => {
  const base = uiContest();
  const specific = "Есть заказы без корректного времени для проверки порога 40 минут.";
  const general = "Недостаточно однозначно назначенных заказов с валидным временем.";
  const warning = {
    point_id: 1,
    date: "2026-09-01",
    code: "orders_coverage_unknown",
    message: "Сведения о части заказов требуют проверки.",
  };
  const row = participant({
    rank: null,
    eligibility: "pending",
    data_status: "partial",
    role: "Старший менеджер",
    reason: `${specific} ${general}`,
    metrics: {
      responsible_days: 2,
      measured_orders: 0,
      orders_over_40: null,
      handoff_avg_seconds: null,
    },
  });
  const { contest } = renderPresentation({
    rows: [row],
    applied: { ...base.applied, nomination: "manager_speed" },
    draft: { nomination: "manager_speed", employee_id: null },
    point: { ranked_count: 0, data_status: "partial", is_preliminary: true, warnings: [warning] },
    meta: { warnings: [warning] },
  });
  const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  const table = within(section).getByRole("table", { name: `Участники: ${cafeName}` });
  const headers = within(table).getAllByRole("columnheader");
  for (const index of [0, 1, 3, 4, 5, 6])
    expect(headers[index]).toHaveClass("MuiTableCell-alignLeft");
  const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
  expect(cells[0]).toHaveTextContent("—");
  expect(cells[2]).toHaveTextContent("Старший менеджер");
  expect(cells[2]).toHaveStyle({ fontSize: "16px" });
  expect(cells[3]).toHaveTextContent("2");
  expect(cells[4]).toHaveTextContent("0");
  expect(cells[5]).toHaveTextContent("—");
  expect(cells[6]).toHaveTextContent("—");
  const employeeButton = within(cells[1]).getByRole("button");
  expect(employeeButton).toHaveStyle({ fontSize: "16px", fontWeight: "700" });
  const reason = within(cells[7]).getByText(specific, { exact: true });
  expect(reason).toHaveStyle({ fontSize: "16px", fontWeight: "400" });
  expect(within(table).queryByText(general)).not.toBeInTheDocument();
  expect(reason.closest(".MuiChip-root")).toBeNull();
  fireEvent.click(employeeButton);
  expect(contest.openDetails).toHaveBeenLastCalledWith(row);
  fireEvent.click(within(headers[5]).getByRole("button"));
  expect(contest.changeSort).toHaveBeenLastCalledWith("orders_over_40", "asc");
  expect(within(section).getByText("Неполные данные", { exact: true })).toBeVisible();
  expect(
    within(section).queryByText("Предварительный рейтинг", { exact: true }),
  ).not.toBeInTheDocument();
  openCalculationData(within(section));
  expect(within(section).getByText(warning.message, { exact: true })).toBeVisible();
  expect(within(section).getByText("01.09.2026", { exact: true })).toBeVisible();
});

test.each([
  [undefined, ""],
  [
    "Недостаточно однозначно назначенных заказов с валидным временем.",
    "Недостаточно однозначно назначенных заказов с валидным временем.",
  ],
  [
    "Есть заказы без корректного времени для проверки порога 40 минут.",
    "Есть заказы без корректного времени для проверки порога 40 минут.",
  ],
  [
    "Есть заказы без корректного времени для проверки порога 40 минут. Недостаточно однозначно назначенных заказов с валидным временем. Неизвестная личная причина.",
    "Есть заказы без корректного времени для проверки порога 40 минут. Неизвестная личная причина.",
  ],
])(
  "CON-M03 managerReason retains independent meaning and removes only a simultaneous generic duplicate",
  (input, output) => {
    expect(managerReason(input)).toBe(output);
  },
);

test("CON-M04 manager detail keeps only the personal missing-measurement count while cafe diagnostics remain above the ranking", () => {
  const base = uiContest();
  const common = {
    point_id: 1,
    code: "manager_orders_without_measurement",
    message: "Заказов без замера: 392. Для мест учитываются только заказы с корректным временем.",
  };
  const other = {
    point_id: 1,
    code: "source_error",
    date: "2026-09-01",
    message: "Сведения о части исходных заказов требуют проверки.",
  };
  const row = participant({
    rank: 1,
    data_status: "partial",
    reason: "Заказов без замера: 12.",
    metrics: {
      responsible_days: 2,
      measured_orders: 50,
      orders_over_40: 2,
      handoff_avg_seconds: 1200,
    },
  });
  const meta = metadata({
    warnings: [common, other],
    points: [
      { ...metadata().points[0], warnings: [common, other], ranked_count: 1, is_preliminary: true },
    ],
  });
  const { contest, rerender } = renderPresentation({
    rows: [row],
    applied: { ...base.applied, nomination: "manager_speed" },
    draft: { nomination: "manager_speed", employee_id: null },
    meta,
  });
  const ranking = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
  openCalculationData(within(ranking));
  expect(within(ranking).getByText(common.message, { exact: true })).toBeVisible();
  const detail = details({ summary: row, meta, rows: [], days: [], shifts: [] });
  rerender(
    <ContestTab
      contest={{
        ...contest,
        detail: { ...contest.detail, open: true, employee: row, data: detail },
      }}
    />,
  );
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("Заказов без замера: 12.", { exact: true })).toBeVisible();
  openCalculationData(within(dialog));
  expect(within(dialog).getByText(other.message, { exact: true })).toBeVisible();
  expect(within(dialog).queryByText(/392/)).not.toBeInTheDocument();
  expect(within(dialog).queryByText(/Для мест учитываются только заказы/)).not.toBeInTheDocument();
});

test.each([
  [1, "partial", "Предварительный рейтинг"],
  [0, "partial", "Неполные данные"],
  [1, "error", "Ошибка данных"],
])(
  "CON-Q05 errors-only quality keeps ranked_count %s/data %s meaningful without suppressing warnings",
  (ranked, status, label) => {
    const warning = {
      point_id: 1,
      code: "source_error",
      message: "Не все необходимые источники доступны.",
    };
    const row = participant({
      rank: null,
      eligibility: "pending",
      reason: "Нельзя подтвердить отсутствие ошибок за весь период.",
      metrics: { confirmed_errors: null, confirmed_remarks: null, worked_days: 2 },
    });
    renderPresentation({
      rows: [row],
      applied: { ...uiContest().applied, nomination: "quality", employee_id: 7 },
      draft: { nomination: "quality", employee_id: 7 },
      point: {
        participants_count: 2,
        ranked_count: ranked,
        data_status: status,
        is_preliminary: true,
      },
      meta: { quality_remarks_included: false, warnings: [warning] },
    });
    const section = screen.getByRole("region", { name: `Рейтинг: ${cafeName}` });
    expect(within(section).getByText(label, { exact: true })).toBeVisible();
    const table = within(section).getByRole("table", { name: `Участники: ${cafeName}` });
    expect(within(table).queryByText(/Отсутствие ошибок не подтверждено/)).not.toBeInTheDocument();
    expect(within(table).getByText("Требуется проверка", { exact: true })).toBeVisible();
    openCalculationData(within(section));
    expect(within(section).getByText(warning.message, { exact: true })).toBeVisible();
  },
);
