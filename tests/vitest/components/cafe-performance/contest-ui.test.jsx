import { fireEvent, renderWithProviders, screen, within } from "../../render";
import { expect, test, vi } from "vitest";
import ContestTab from "@/components/bi/cafe_performance/tabs/ContestTab";
import { buildContestParticipants } from "@/components/bi/cafe_performance/contest/model";
import { details, list, metadata, participant, points, uiContest } from "./fixtures";

// Полные таблицы и страница рисуются долго: на медленном раннере CI 5 секунд не хватает.
vi.setConfig({ testTimeout: 20_000 });

function renderContest(extra = {}) {
  const handlers = Object.fromEntries(
    [
      "changeNomination",
      "changeEmployee",
      "loadParticipants",
      "apply",
      "retry",
      "changePage",
      "changeSort",
      "openDetails",
      "closeDetails",
      "changeDetailDate",
      "changeDetailPage",
      "retryDetails",
    ].map((name) => [name, vi.fn()]),
  );
  const contest = { ...uiContest(), ...handlers, ...extra };
  const onOrderOpen = vi.fn();
  const view = (state) => <ContestTab contest={state} onOrderOpen={onOrderOpen} />;
  const showDetails = contest.canView && contest.detail.open;
  const rendered = renderWithProviders(
    view(showDetails ? { ...contest, detail: { ...contest.detail, open: false } } : contest),
  );
  if (contest.canView) fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  if (showDetails) rendered.rerender(view(contest));
  return { ...rendered, contest, onOrderOpen };
}

function oneCafeList(rows, total = rows.length, pointExtra = {}) {
  return list({
    rows,
    pagination: { page: 1, per_page: Math.max(1, total), total },
    meta: metadata({
      points: [{ ...metadata().points[0], participants_count: total, ...pointExtra }],
    }),
  });
}

function verifiedAdmissionList(rows, total = rows.length, pointExtra = {}) {
  const data = oneCafeList(rows, total, pointExtra);
  data.meta.source_status = Object.fromEntries(
    [
      "roster",
      "role_history",
      "users",
      "roles",
      "orders:1",
      "order_bounds:1",
      "errors:1",
      "decisions:1",
      "remarks",
      "v2:1",
    ].map((source) => [source, true]),
  );
  return data;
}

function openCalculationData(scope = screen) {
  const button = scope.getByRole("button", { name: /^Данные расчёта/ });
  expect(button).toHaveAttribute("aria-expanded", "false");
  expect(button).toHaveAttribute("aria-controls");
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  return button;
}

test("CON-V01 cafe tabs preserve the API rank instead of numbering filtered rows", () => {
  renderContest({
    data: list({
      rows: [
        participant(),
        participant({
          point_id: 2,
          point_name: points[1].name,
          employee_id: 8,
          employee_name: "Петров Пётр",
          rank: 1,
        }),
      ],
    }),
  });
  const first = screen.getByRole("table", { name: `Участники: ${points[0].name}` });
  expect(within(first).getByRole("cell", { name: "8", exact: true })).toBeVisible();
  expect(
    screen.queryByRole("table", { name: `Участники: ${points[1].name}` }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: points[1].name, exact: true }));
  const second = screen.getByRole("table", { name: `Участники: ${points[1].name}` });
  expect(within(second).getByRole("cell", { name: "1", exact: true })).toBeVisible();
});

test("CON-V02 known zero, unknown time and duration over 24 hours are rendered accurately", () => {
  renderContest({
    data: list({
      rows: [
        participant({
          metrics: {
            cook_seconds: 98100,
            worked_seconds: null,
            workload_min_per_hour: 0,
            worked_days: 0,
          },
        }),
      ],
    }),
  });
  const table = screen.getByRole("table", { name: `Участники: ${points[0].name}` });
  expect(within(table).getByText("27 ч 15 мин")).toBeVisible();
  const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
  expect(cells[4]).toHaveTextContent("—");
  expect(cells[5]).toHaveTextContent(/^0,00$/);
  expect(cells[6]).toHaveTextContent(/^0$/);
});

test.each([
  ["kitchen_load", "Нагрузка, мин/ч"],
  ["quality", "Подтверждённые ошибки"],
  ["manager_speed", "Заказы дольше 40 минут"],
  ["courier", "Выполненные доставки"],
])(
  "CON-V03 %s uses its metric columns and preserves nomination-relevant exception/admission",
  (nomination, metric) => {
    const base = uiContest();
    const kitchen = nomination === "kitchen_load";
    renderContest({
      draft: { nomination, employee_id: null },
      applied: { ...base.applied, nomination },
      data: list({
        rows: [
          participant({
            eligibility: kitchen ? "pending" : "ineligible",
            rank: null,
            reason: kitchen
              ? "Нет полного подтверждённого отработанного времени."
              : "Есть подтверждённая ошибка",
            metrics: kitchen
              ? {
                  cook_seconds: 3600,
                  worked_seconds: null,
                  workload_min_per_hour: null,
                  worked_days: null,
                }
              : { delivered_orders: 120, confirmed_errors: 1, waiting_remarks: 0 },
          }),
        ],
      }),
    });
    expect(
      screen.getByRole("heading", {
        name: base.config.nominations.find((item) => item.id === nomination).name,
        exact: true,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("columnheader", {
        name: new RegExp(metric.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      }),
    ).toBeVisible();
    if (nomination === "courier" || nomination === "quality")
      expect(screen.queryByText("Не допущен", { exact: true })).not.toBeInTheDocument();
    expect(
      screen.getByText(
        kitchen
          ? "Не подтверждено отработанное время."
          : nomination === "quality"
            ? "Есть подтверждённые ошибки."
            : "Есть подтверждённая ошибка",
      ),
    ).toBeVisible();
  },
);

test("CON-V04 every selected cafe remains reachable even with no matching employee rows", () => {
  renderContest();
  expect(screen.getByRole("tab", { name: points[1].name, exact: true })).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: points[1].name, exact: true }));
  expect(screen.getByRole("region", { name: `Рейтинг: ${points[1].name}` })).toBeVisible();
  expect(
    within(screen.getByRole("region", { name: `Рейтинг: ${points[1].name}` })).getByText(
      points[1].name,
      { exact: true },
    ),
  ).toBeVisible();
});

test("CON-V05 partial data warns with date/source reason and never displays a final rank", () => {
  renderContest({
    data: list({
      rows: [
        participant({
          rank: null,
          eligibility: "pending",
          data_status: "partial",
          reason: "Нет полного подтверждённого отработанного времени.",
        }),
      ],
      meta: metadata({
        is_preliminary: true,
        points: metadata().points.map((point) =>
          point.point_id === 1 ? { ...point, data_status: "partial", is_preliminary: true } : point,
        ),
        warnings: [
          {
            point_id: 1,
            date: "2026-09-01",
            code: "load_partial",
            message: "Сверка нагрузки не завершена",
          },
        ],
      }),
    }),
  });
  expect(screen.getByText("Неполные данные", { exact: true })).toBeVisible();
  expect(screen.queryByText(/Сверка нагрузки не завершена/)).not.toBeInTheDocument();
  openCalculationData(within(screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` })));
  expect(screen.getByText("Данные за день требуют проверки.")).toBeVisible();
  expect(
    within(screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` })).getByText(
      /01\.09\.2026/,
    ),
  ).toBeVisible();
  expect(screen.getByText("Не подтверждено отработанное время.")).toBeVisible();
});

test("CON-V06 changed draft keeps the applied period and one immediately visible heading notice", () => {
  renderContest({ dirty: true });
  expect(screen.getAllByRole("status", { name: "Фильтры изменены", exact: true })).toHaveLength(1);
  expect(screen.getByRole("status", { name: "Фильтры изменены", exact: true })).toBeVisible();
  expect(screen.queryByRole("img", { name: "Фильтры изменены" })).not.toBeInTheDocument();
  expect(screen.queryByText(/Показан результат:/)).not.toBeInTheDocument();
  expect(screen.getByText(/Период: 01\.09\.2026 — 02\.09\.2026/)).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Период конкурса", exact: true }),
  ).not.toBeInTheDocument();
});

test("CON-V07 loading and errors replace earlier personal results and offer retry", () => {
  const { contest, rerender } = renderContest({ error: "Ошибка загрузки конкурса" });
  expect(screen.queryByRole("button", { name: /Подробнее:/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Повторить загрузку", exact: true }));
  expect(contest.retry).toHaveBeenCalledOnce();
  rerender(<ContestTab contest={{ ...contest, error: "", loading: true }} />);
  expect(screen.getByRole("progressbar")).toBeVisible();
  expect(screen.queryByRole("button", { name: /Подробнее:/ })).not.toBeInTheDocument();
});

test("CON-V08 an authorized empty response is distinguished from unavailable sources", () => {
  renderContest({
    data: list({
      rows: [],
      pagination: { page: 1, per_page: 50, total: 0 },
      meta: metadata({
        points: points.map((point) => ({
          point_id: point.id,
          point_name: point.name,
          data_status: "complete",
          participants_count: 0,
          is_preliminary: false,
          warnings: [],
        })),
      }),
    }),
  });
  expect(screen.getAllByText(/нет участников/i).length).toBeGreaterThan(0);
  expect(
    screen.queryByRole("button", { name: "Повторить загрузку", exact: true }),
  ).not.toBeInTheDocument();
});

test("CON-V09 permission withdrawal hides all stale personal rows and details", () => {
  renderContest({
    canView: false,
    detail: {
      open: true,
      employee: participant(),
      data: details(),
      loading: false,
      error: "",
      page: 0,
      perPage: 50,
      date: null,
    },
  });
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.queryByText("Иванов Иван")).not.toBeInTheDocument();
});

test("CON-V10 row and numeric sort actions delegate unchanged participant and metric", () => {
  const { contest } = renderContest();
  fireEvent.click(
    screen.getByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` }),
  );
  expect(contest.openDetails).toHaveBeenCalledWith(contest.data.rows[0]);
  const sort = screen.getByRole("button", { name: /Нагрузка, мин\/ч/ });
  fireEvent.click(sort);
  expect(contest.changeSort).toHaveBeenCalledWith(
    "workload_min_per_hour",
    expect.stringMatching(/asc|desc/),
  );
});

test("CON-V11 nomination navigation preserves page scrolling and delegates draft changes", () => {
  const originalStyle = document.body.style.cssText;
  const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
  const clientWidth = vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(980);
  let unmount;
  try {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 });
    document.body.style.overflow = "auto";
    document.body.style.paddingRight = "7px";
    const expectBodyStable = () => {
      expect(document.body.style.overflow).toBe("auto");
      expect(document.body.style.paddingRight).toBe("7px");
    };
    const rendered = renderContest({
      participants: {
        options: buildContestParticipants([participant()]),
        loading: false,
        loaded: true,
        error: "",
      },
    });
    const { contest } = rendered;
    unmount = rendered.unmount;
    expectBodyStable();
    const navigation = within(screen.getByRole("navigation", { name: "Номинация" }));
    fireEvent.click(navigation.getByRole("button", { name: "Король кухни", pressed: true }));
    expect(contest.changeNomination).not.toHaveBeenCalled();
    fireEvent.click(navigation.getByRole("button", { name: "Мастер логистики", pressed: false }));
    expect(contest.changeNomination).toHaveBeenCalledWith("courier");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expectBodyStable();
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Сотрудник" }));
    expect(contest.loadParticipants).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("option", { name: "Иванов Иван", exact: true }));
    expect(contest.changeEmployee).toHaveBeenCalledWith(7);
    expectBodyStable();
  } finally {
    unmount?.();
    clientWidth.mockRestore();
    if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
    else delete window.innerWidth;
    document.body.style.cssText = originalStyle;
  }
});

test("CON-V12 kitchen detail shows daily/hour basis and recorded shifts without treating missing hours as zero", () => {
  const { contest } = renderContest({
    detail: {
      open: true,
      employee: participant(),
      data: details(),
      loading: false,
      error: "",
      page: 0,
      perPage: 50,
      date: null,
    },
  });
  const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван" });
  expect(within(dialog).getByRole("table", { name: "Нагрузка по дням и часам" })).toBeVisible();
  expect(within(dialog).getByText("Смены и записанные интервалы")).toBeVisible();
  expect(within(dialog).getAllByText("27 ч 15 мин").length).toBeGreaterThan(0);
  fireEvent.click(
    within(dialog).getByText("Смены и записанные интервалы", { selector: "summary" }),
  );
  expect(within(dialog).getByText(/10:00.*18:00/)).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: "Закрыть детализацию", exact: true }));
  expect(contest.closeDetails).toHaveBeenCalledOnce();
});

test("CON-V13 courier orders preserve display zeroes and open in the employee cafe", () => {
  const base = uiContest();
  const row = participant({
    role: "Курьер",
    metrics: { delivered_orders: 120, confirmed_errors: 0, waiting_remarks: 0 },
  });
  const { onOrderOpen, contest } = renderContest({
    draft: { nomination: "courier", employee_id: null },
    applied: { ...base.applied, nomination: "courier" },
    detail: {
      open: true,
      employee: row,
      data: details({
        summary: row,
        rows: [
          {
            date: "2026-09-01",
            order_id: 123,
            order_number: "00001",
            kind: "delivery",
            given_time_present: true,
          },
        ],
      }),
      loading: false,
      error: "",
      page: 0,
      perPage: 50,
      date: "2026-09-01",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Открыть заказ 00001" }));
  expect(onOrderOpen).toHaveBeenCalledWith({
    point_id: 1,
    order_id: 123,
    courierEvidence: contest.detail.data.rows[0],
  });
});

test("CON-V14 detail errors keep the modal open with retry but hide previous rows", () => {
  const { contest } = renderContest({
    detail: {
      open: true,
      employee: participant(),
      data: details(),
      loading: false,
      error: "Не удалось прочитать детализацию",
      page: 0,
      perPage: 50,
      date: null,
    },
  });
  const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван" });
  expect(within(dialog).queryByText("По дням")).not.toBeInTheDocument();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Повторить детализацию", exact: true }),
  );
  expect(contest.retryDetails).toHaveBeenCalledOnce();
});

test.each(["kitchen_load", "quality"])(
  "CON-V15 %s mobile drawer has one named dialog and an icon close in its separate header",
  (nomination) => {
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
    const base = uiContest();
    const { contest } = renderContest({
      applied: { ...base.applied, nomination },
      draft: { nomination, employee_id: null },
      detail: {
        open: true,
        employee: participant(),
        data: details(),
        loading: false,
        error: "",
        page: 0,
        perPage: 50,
        date: null,
      },
    });
    const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван", exact: true });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    const close = within(dialog).getByRole("button", { name: "Закрыть детализацию", exact: true });
    expect(close).toHaveTextContent(/^$/);
    const header = close.closest("header");
    expect(header).toContainElement(
      within(dialog).getByText("Детализация: Иванов Иван", { exact: true }),
    );
    expect(header).not.toContainElement(within(dialog).getByText(/^Период результата:/));
    const period = within(dialog).getByText("Период результата: 01.09.2026 — 02.09.2026", {
      exact: true,
    });
    const calculated = within(dialog).getByText("Рассчитано: 07.12.2026, 10:00", { exact: true });
    expect(period).toBeVisible();
    expect(calculated).toBeVisible();
    expect(period).not.toContainElement(calculated);
    expect(period).not.toHaveTextContent("·");
    expect(
      within(dialog).queryByText("Закрыть детализацию", { exact: true }),
    ).not.toBeInTheDocument();
    fireEvent.click(close);
    expect(contest.closeDetails).toHaveBeenCalledOnce();
  },
);

test.each([0, null])(
  "CON-V16 quality detail distinguishes confirmed zero (%s) from incomplete event coverage",
  (count) => {
    const base = uiContest();
    const row = participant({
      metrics: { confirmed_errors: count, confirmed_remarks: count, worked_days: 2 },
    });
    renderContest({
      draft: { nomination: "quality", employee_id: null },
      applied: { ...base.applied, nomination: "quality" },
      detail: {
        open: true,
        employee: row,
        data: details({ summary: row, rows: [], days: [], events: [] }),
        loading: false,
        error: "",
        page: 0,
        perPage: 50,
        date: null,
      },
    });
    const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван" });
    if (count === 0) {
      expect(within(dialog).getByText("Подтверждённых ошибок за период нет.")).toBeVisible();
      expect(within(dialog).getByText("Подтверждённых замечаний за период нет.")).toBeVisible();
    } else {
      expect(
        within(dialog).queryByText("Подтверждённых ошибок за период нет."),
      ).not.toBeInTheDocument();
      expect(
        within(
          within(dialog).getByRole("group", { name: "Подтверждённые ошибки", exact: true }),
        ).getByText("—", { exact: true }),
      ).toBeVisible();
    }
  },
);

test("CON-V17 day filter and details pagination delegate their values while the full-period summary stays visible", () => {
  const base = uiContest();
  const { contest, rerender } = renderContest({
    draft: { nomination: "courier", employee_id: null },
    applied: { ...base.applied, nomination: "courier" },
    detail: {
      open: true,
      employee: participant(),
      data: details({
        days: [{ date: "2026-09-01", delivered_orders: 100 }],
        rows: [
          {
            date: "2026-09-01",
            order_id: 123,
            order_number: "00001",
            kind: "delivery",
            given_time_present: true,
          },
        ],
        pagination: { page: 1, per_page: 50, total: 100 },
      }),
      loading: false,
      error: "",
      page: 0,
      perPage: 50,
      date: null,
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Доставки за 01.09.2026" }));
  expect(contest.changeDetailDate).toHaveBeenCalledWith("2026-09-01");
  rerender(
    <ContestTab contest={{ ...contest, detail: { ...contest.detail, date: "2026-09-01" } }} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Следующая страница детализации" }));
  expect(contest.changeDetailPage).toHaveBeenCalledWith(1, 50);
  fireEvent.click(screen.getByRole("button", { name: "Закрыть доставки" }));
  expect(contest.changeDetailDate).toHaveBeenCalledWith(null);
  rerender(<ContestTab contest={contest} />);
  expect(
    within(screen.getByRole("group", { name: "Место за весь период", exact: true })).getByText(
      "8",
      { exact: true },
    ),
  ).toBeVisible();
});

test("CON-V18 compact metadata keeps calculation time without duplicating technical fields", () => {
  renderContest();
  expect(screen.getByText(/^Период:/)).toHaveTextContent("01.09.2026 — 02.09.2026");
  expect(screen.getByText(/^Рассчитано:/)).toHaveTextContent("07.12.2026, 10:00");
  expect(screen.queryByText(/Рассчитано:.*10:00:00/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Обновлено:/)).not.toBeInTheDocument();
  expect(screen.getAllByText(/^Период:/)).toHaveLength(1);
  expect(
    screen.queryByText(/Версия правил:|Часовой пояс:|Источник обновлён:/),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Король кухни", exact: true })).toBeVisible();
});

test("CON-V19 failed participant catalog has its own retry action", () => {
  const { contest } = renderContest({
    participants: { options: [], loading: false, error: "Каталог недоступен" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Повторить список сотрудников", exact: true }),
  );
  expect(contest.loadParticipants).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: /Подробнее:/ })).toBeVisible();
});

test("CON-V20 a selected employee remains visible and clearable before the refreshed catalog arrives", () => {
  const { contest, rerender } = renderContest({
    draft: { nomination: "kitchen_load", employee_id: 701 },
    participants: {
      options: [{ id: 701, name: "Выбранный Иван", label: "Выбранный Иван" }],
      loading: false,
      error: "",
    },
    data: list({ rows: [participant({ employee_id: 8 })] }),
  });
  expect(screen.getByRole("combobox", { name: "Сотрудник" })).toHaveValue("Выбранный Иван");
  rerender(
    <ContestTab
      contest={{ ...contest, participants: { options: [], loading: true, error: "" } }}
    />,
  );
  expect(screen.getByRole("combobox", { name: "Сотрудник" })).toHaveValue("Выбранный Иван");
  fireEvent.focus(screen.getByRole("combobox", { name: "Сотрудник" }));
  fireEvent.click(screen.getByRole("button", { name: /Clear|Очистить/i }));
  expect(contest.changeEmployee).toHaveBeenCalledWith(null);
});

test("CON-C03 dropdown shows names, resolves known context and keeps identical labels independently selectable", () => {
  const options = buildContestParticipants([
    participant(),
    participant({ employee_id: 8, employee_name: "Петров Пётр", point_name: "Кафе А" }),
    participant({
      employee_id: 9,
      employee_name: "Петров Пётр",
      point_name: "Кафе Б",
      role: "Кассир",
    }),
    participant({ employee_id: 41, employee_name: "Смирнов Сергей" }),
    participant({ employee_id: 42, employee_name: "Смирнов Сергей" }),
  ]);
  const { contest } = renderContest({
    participants: { options, loading: false, loaded: true, error: "" },
  });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Сотрудник" }));
  expect(screen.getByRole("option", { name: "Иванов Иван", exact: true })).toHaveTextContent(
    /^Иванов Иван$/,
  );
  expect(screen.getByRole("option", { name: /Петров Пётр.*Кафе А/ })).toBeVisible();
  expect(screen.getByRole("option", { name: /Петров Пётр.*Кафе Б/ })).toBeVisible();
  const identical = screen.getAllByRole("option", { name: /Смирнов Сергей/ });
  expect(identical).toHaveLength(2);
  expect(identical[0].textContent).toBe(identical[1].textContent);
  for (const option of screen.getAllByRole("option"))
    expect(option).not.toHaveTextContent(/ID|#[0-9]|№[0-9]/);
  fireEvent.click(identical[1]);
  expect(contest.changeEmployee).toHaveBeenCalledWith(42);
});

test("CON-C04 unavailable selected identity has a readable placeholder rather than a visible numeric ID", () => {
  renderContest({
    draft: { nomination: "kitchen_load", employee_id: 701 },
    participants: { options: [], loading: true, error: "" },
  });
  expect(screen.getByRole("combobox", { name: "Сотрудник" })).toHaveValue("Выбранный сотрудник");
});

test("CON-C13 a server placeholder is hidden in the selected employee field and options", () => {
  const options = buildContestParticipants([
    participant({ employee_id: 9, employee_name: "Сотрудник #9" }),
  ]);
  renderContest({
    draft: { nomination: "kitchen_load", employee_id: 9 },
    participants: { options, loading: false, loaded: true, error: "" },
  });
  expect(screen.getByRole("combobox", { name: "Сотрудник" })).toHaveValue("Сотрудник");
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Сотрудник" }));
  expect(screen.getByRole("option", { name: "Сотрудник", exact: true })).not.toHaveTextContent(
    /#9|ID|№9/,
  );
});

test("CON-C14 retaining a known selection cannot relabel a different employee ID", () => {
  const { contest, rerender } = renderContest({
    draft: { nomination: "kitchen_load", employee_id: 701 },
    participants: {
      options: [{ id: 701, name: "Прежний Иван", label: "Прежний Иван" }],
      loading: false,
      error: "",
    },
  });
  expect(screen.getByRole("combobox", { name: "Сотрудник" })).toHaveValue("Прежний Иван");
  rerender(
    <ContestTab
      contest={{
        ...contest,
        draft: { nomination: "kitchen_load", employee_id: 702 },
        participants: { options: [], loading: true, error: "" },
      }}
    />,
  );
  expect(screen.getByRole("combobox", { name: "Сотрудник" })).toHaveValue("Выбранный сотрудник");
});

test.each([0, 8, 50, 69, 203])(
  "CON-V21 %s participants are all visible without list pagination",
  (total) => {
    const rows = Array.from({ length: total }, (_, index) =>
      participant({
        employee_id: index + 10,
        employee_name: `Участник ${index + 10}`,
        rank: index + 1,
      }),
    );
    renderContest({ data: oneCafeList(rows) });
    expect(screen.queryByRole("tablist", { name: "Кафе конкурса" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Участников на странице" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Следующая страница", exact: true }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/другой странице|Участников в выборке:/)).not.toBeInTheDocument();
    if (total)
      expect(
        within(screen.getByRole("table", { name: `Участники: ${points[0].name}` })).getAllByRole(
          "row",
        ),
      ).toHaveLength(total + 1);
  },
);

test("CON-V22 all four cafe rosters are complete and independently selectable without another load", () => {
  const cafes = [
    ...points,
    { id: 3, name: "Тольятти, Матросова 32" },
    { id: 6, name: "Тольятти, Цветной 1" },
  ];
  const rows = cafes.flatMap((point) =>
    Array.from({ length: 69 }, (_, index) =>
      participant({
        point_id: point.id,
        point_name: point.name,
        employee_id: point.id * 1000 + index + 1,
        employee_name: `Участник ${point.id}-${index + 1}`,
        rank: index + 1,
      }),
    ),
  );
  const { contest, container } = renderContest({
    applied: { ...uiContest().applied, point_list: cafes },
    data: list({
      rows,
      meta: metadata({
        points: cafes.map((point) => ({
          point_id: point.id,
          point_name: point.name,
          data_status: "complete",
          participants_count: 69,
          is_preliminary: false,
          warnings: [],
        })),
      }),
    }),
  });
  const tablist = screen.getByRole("tablist", { name: "Кафе конкурса" });
  expect(tablist).toBeVisible();
  for (const point of cafes) {
    fireEvent.click(within(tablist).getByRole("tab", { name: point.name, exact: true }));
    const tables = container.querySelectorAll("table");
    expect(tables).toHaveLength(1);
    const table = tables[0];
    expect(table).toHaveAccessibleName(`Участники: ${point.name}`);
    expect(table.rows).toHaveLength(70);
    const bodyRows = table.tBodies[0].rows;
    expect(bodyRows).toHaveLength(69);
    const lastRow = within(bodyRows[68]);
    expect(lastRow.getByRole("cell", { name: "69", exact: true })).toBeVisible();
    expect(
      lastRow.getByRole("button", {
        name: `Подробнее: Участник ${point.id}-69, ${point.name}`,
        exact: true,
      }),
    ).toBeVisible();
  }
  expect(contest.apply).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("combobox", { name: "Участников на странице" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/другой странице/)).not.toBeInTheDocument();
});

test("CON-V22a cafe tabs follow the cafes selected in the page filter", () => {
  const extra = { point_id: 3, point_name: "Тольятти, Матросова 32", data_status: "complete", warnings: [] };
  const rows = [participant(), participant({ point_id: 2, point_name: points[1].name, employee_id: 8 })];
  const data = list({ rows, meta: metadata({ points: [...metadata().points, extra] }) });
  const { rerender, contest } = renderContest({ data });
  const tablist = screen.getByRole("tablist", { name: "Кафе конкурса" });
  expect(within(tablist).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(
    points.map((point) => point.name),
  );
  rerender(<ContestTab contest={{ ...contest, applied: { ...contest.applied, point_list: [points[0]] } }} />);
  expect(screen.queryByRole("tablist", { name: "Кафе конкурса" })).not.toBeInTheDocument();
  expect(screen.getByRole("table", { name: `Участники: ${points[0].name}` })).toBeVisible();
});

test("CON-V23 selected cafe survives details/return and falls back when removed from the selected set", () => {
  const other = participant({
    point_id: 2,
    point_name: points[1].name,
    employee_id: 8,
    employee_name: "Петров Пётр",
    rank: 17,
  });
  const { contest, rerender } = renderContest({ data: list({ rows: [participant(), other] }) });
  fireEvent.click(screen.getByRole("tab", { name: points[1].name, exact: true }));
  fireEvent.click(
    screen.getByRole("button", { name: `Подробнее: Петров Пётр, ${points[1].name}` }),
  );
  expect(contest.openDetails).toHaveBeenCalledWith(other);
  rerender(
    <ContestTab
      contest={{
        ...contest,
        detail: {
          ...contest.detail,
          open: true,
          employee: other,
          data: details({ summary: other }),
        },
      }}
    />,
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Закрыть детализацию",
      exact: true,
    }),
  );
  rerender(<ContestTab contest={contest} />);
  expect(screen.getByRole("table", { name: `Участники: ${points[1].name}` })).toBeVisible();
  rerender(<ContestTab contest={{ ...contest, data: oneCafeList([participant()]) }} />);
  expect(screen.queryByRole("tablist", { name: "Кафе конкурса" })).not.toBeInTheDocument();
  expect(screen.getByRole("table", { name: `Участники: ${points[0].name}` })).toBeVisible();
});

test("CON-V24 common kitchen uncertainty appears once per cafe while a unique employee exception remains", () => {
  const warning = {
    code: "hours_unconfirmed",
    date: "2026-09-01",
    message: "Отработанное время за период подтверждено не полностью.",
  };
  const common =
    "Нет полного подтверждённого отработанного времени. Данные кафе неполны; подробности приведены в предупреждениях.";
  const rows = Array.from({ length: 8 }, (_, index) =>
    participant({
      employee_id: index + 10,
      employee_name: `Участник ${index + 10}`,
      eligibility: "pending",
      data_status: "pending",
      rank: null,
      reason: `${common}${index === 3 ? " Поварская роль в выбранном периоде не подтверждена." : ""}`,
      metrics: {
        cook_seconds: 3600,
        worked_seconds: null,
        workload_min_per_hour: null,
        worked_days: null,
      },
    }),
  );
  const data = oneCafeList(rows, 8, {
    data_status: "partial",
    is_preliminary: true,
    warnings: [warning],
  });
  data.meta.is_preliminary = true;
  data.meta.warnings = [{ ...warning, point_id: 1 }];
  renderContest({ data });
  expect(screen.getAllByText("Неполные данные", { exact: true })).toHaveLength(1);
  expect(
    screen.queryByText(/Отработанное время за период подтверждено не полностью\./),
  ).not.toBeInTheDocument();
  openCalculationData(within(screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` })));
  expect(
    screen.getAllByText(/Отработанное время за период подтверждено не полностью\./),
  ).toHaveLength(1);
  expect(
    screen.queryByText(/Нет полного подтверждённого отработанного времени\./),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText(/Данные кафе неполны; подробности приведены в предупреждениях\./),
  ).not.toBeInTheDocument();
  const firstParticipant = within(
    screen.getByRole("table", { name: `Участники: ${points[0].name}` }),
  ).getAllByRole("row")[1];
  expect(within(firstParticipant).getAllByRole("cell").at(-1)).toHaveTextContent(
    "Не подтверждено отработанное время.",
  );
  expect(screen.queryByText("Не подтверждена работа поваром.")).not.toBeInTheDocument();
  expect(screen.getAllByText("Не подтверждено отработанное время.", { exact: true })).toHaveLength(
    8,
  );
  expect(screen.getAllByRole("button", { name: /^Данные расчёта/ })).toHaveLength(1);
});

test("CON-V25 courier retains every raw cafe reason and date without duplicates", () => {
  const warnings = [
    { code: "hours_unconfirmed", date: "2026-09-01", message: "Не хватает времени повара." },
    {
      code: "missing_order",
      date: "2026-09-02",
      message: "В журнале отсутствует связанный заказ №42.",
    },
  ];
  const data = oneCafeList([participant()], 1, {
    data_status: "partial",
    is_preliminary: true,
    warnings,
  });
  data.meta.warnings = warnings.map((warning) => ({ ...warning, point_id: 1 }));
  renderContest({
    data,
    applied: { ...uiContest().applied, nomination: "courier" },
    draft: { nomination: "courier", employee_id: null },
  });
  const region = screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` });
  expect(
    within(region).queryByText(/В журнале отсутствует связанный заказ №42\./),
  ).not.toBeInTheDocument();
  expect(within(region).queryByText(/Не хватает времени повара\./)).not.toBeInTheDocument();
  openCalculationData(within(region));
  expect(within(region).getByText(/В журнале отсутствует связанный заказ №42\./)).toBeVisible();
  expect(within(region).getByText(/01\.09\.2026/)).toBeVisible();
  expect(within(region).getByText(/02\.09\.2026/)).toBeVisible();
  expect(within(region).getAllByText(/Не хватает времени повара\./)).toHaveLength(1);
  expect(within(region).queryByText(/Кафе №1/)).not.toBeInTheDocument();
});

test.each(["quality", "courier"])(
  "CON-V26 %s still shows admission and known counts even when a participant is excluded",
  (nomination) => {
    const base = uiContest();
    renderContest({
      draft: { nomination, employee_id: null },
      applied: { ...base.applied, nomination },
      data: oneCafeList([
        participant({
          rank: null,
          eligibility: "ineligible",
          reason: "Подтверждена персональная ошибка.",
          metrics: {
            delivered_orders: 120,
            confirmed_errors: 1,
            confirmed_remarks: 0,
            waiting_remarks: 0,
            worked_days: 2,
          },
        }),
      ]),
    });
    expect(screen.getByRole("columnheader", { name: "Допуск и причина" })).toBeVisible();
    expect(screen.queryByText("Не допущен", { exact: true })).not.toBeInTheDocument();
    expect(
      screen.getByText(
        nomination === "quality"
          ? "Есть подтверждённые ошибки."
          : "Подтверждена персональная ошибка.",
      ),
    ).toBeVisible();
    if (nomination === "quality")
      expect(screen.getByRole("cell", { name: "1", exact: true })).toBeVisible();
    if (nomination === "courier")
      expect(screen.getByRole("cell", { name: "120", exact: true })).toBeVisible();
  },
);

test.each(["quality", "courier"])(
  "CON-V27 %s only declares no admitted participants for a confirmed complete cohort",
  (nomination) => {
    const base = uiContest();
    const rows = [
      participant({ rank: null, eligibility: "ineligible" }),
      participant({
        employee_id: 8,
        employee_name: "Второй участник",
        rank: null,
        eligibility: "ineligible",
      }),
    ];
    const emptyAdmission =
      nomination === "courier"
        ? "Нет допущенных участников."
        : "Нет участников без подтверждённых ошибок и замечаний.";
    const { contest, rerender } = renderContest({
      draft: { nomination, employee_id: null },
      applied: { ...base.applied, nomination },
      data: verifiedAdmissionList(rows),
    });
    expect(screen.getByText(emptyAdmission)).toBeVisible();
    rerender(
      <ContestTab contest={{ ...contest, data: verifiedAdmissionList(rows.slice(0, 1), 2) }} />,
    );
    expect(screen.queryByText(emptyAdmission)).not.toBeInTheDocument();
  },
);

test.each([undefined, true, false])(
  "CON-V27B quality remarks opt-out (%s) hides only excluded metrics and adjusts the no-admitted source check",
  (included) => {
    const base = uiContest();
    const row = participant({
      rank: null,
      eligibility: "ineligible",
      reason: "Есть подтверждённые ошибки.",
      metrics: { confirmed_errors: 1, confirmed_remarks: 3, worked_days: 2 },
    });
    const data = verifiedAdmissionList([row]);
    if (included !== undefined) data.meta.quality_remarks_included = included;
    data.meta.source_status.remarks = false;
    renderContest({
      applied: { ...base.applied, nomination: "quality" },
      draft: { nomination: "quality", employee_id: null },
      data,
    });
    const hint = screen.queryByLabelText("Описание термина Подтверждённые замечания");
    if (included === false) {
      expect(hint).not.toBeInTheDocument();
      expect(screen.getByText("Нет участников без подтверждённых ошибок.")).toBeVisible();
      expect(screen.getByText("Есть подтверждённые ошибки.", { exact: true })).toBeVisible();
    } else {
      expect(hint).toBeInTheDocument();
      expect(
        screen.queryByText("Нет участников без подтверждённых ошибок."),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Нет участников без подтверждённых ошибок и замечаний."),
      ).not.toBeInTheDocument();
    }
    expect(data.rows[0].metrics.confirmed_remarks).toBe(3);
  },
);

test.each(["quality", "courier"])(
  "CON-V28 %s may report no admitted participants when partial marks only known disqualification reasons",
  (nomination) => {
    const base = uiContest();
    const rows = [
      participant({
        eligibility: "ineligible",
        rank: null,
        data_status: "partial",
        reason: "Есть подтверждённая персональная ошибка.",
      }),
    ];
    const data = verifiedAdmissionList(rows, 1, { data_status: "partial", is_preliminary: true });
    data.meta.is_preliminary = true;
    renderContest({
      draft: { nomination, employee_id: null },
      applied: { ...base.applied, nomination },
      data,
    });
    expect(
      screen.getByText(
        nomination === "courier"
          ? "Нет допущенных участников."
          : "Нет участников без подтверждённых ошибок и замечаний.",
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        nomination === "quality"
          ? "Есть подтверждённая ошибка."
          : "Есть подтверждённая персональная ошибка.",
      ),
    ).toBeVisible();
  },
);

test.each(["orders_coverage_unknown", "unknown_warning", "missing_source", "failed_source"])(
  "CON-V29 an actual source gap (%s) prevents a cafe-wide conclusion about admission",
  (condition) => {
    const base = uiContest();
    const data = verifiedAdmissionList(
      [
        participant({
          eligibility: "ineligible",
          rank: null,
          data_status: "partial",
          reason: "Есть персональная ошибка.",
        }),
      ],
      1,
      { data_status: "partial", is_preliminary: true },
    );
    if (condition === "missing_source") delete data.meta.source_status.roster;
    else if (condition === "failed_source") data.meta.source_status["orders:1"] = false;
    else
      data.meta.points[0].warnings = [
        { code: condition, date: "2026-09-01", message: "Покрытие источника не подтверждено." },
      ];
    renderContest({
      draft: { nomination: "courier", employee_id: null },
      applied: { ...base.applied, nomination: "courier" },
      data,
    });
    expect(screen.queryByText("Нет допущенных участников.")).not.toBeInTheDocument();
  },
);

test("CON-S05 dropdown failure differs from confirmed empty and has one external retry", () => {
  const { contest, rerender } = renderContest({
    participants: {
      options: [],
      loading: false,
      loaded: false,
      error: "Нет доступа к выбранному кафе",
    },
  });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Сотрудник" }));
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(screen.queryByText("Не удалось загрузить список сотрудников.")).not.toBeInTheDocument();
  expect(screen.queryByText("Сотрудники не найдены", { exact: true })).not.toBeInTheDocument();
  expect(
    screen.getAllByRole("button", { name: "Повторить список сотрудников", exact: true }),
  ).toHaveLength(1);
  expect(screen.getAllByText("Нет доступа к выбранному кафе", { exact: true })).toHaveLength(1);
  rerender(
    <ContestTab
      contest={{
        ...contest,
        participants: { options: [], loading: false, loaded: true, error: "" },
      }}
    />,
  );
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Сотрудник" }));
  expect(screen.getByText("Сотрудники не найдены", { exact: true })).toBeVisible();
  expect(screen.queryByText("Не удалось загрузить список сотрудников.")).not.toBeInTheDocument();
});
