import { fireEvent, renderWithProviders, screen, within } from "../../render";
import { expect, test, vi } from "vitest";
import ContestMeta, { contestDateTime } from "@/components/bi/cafe_performance/contest/ContestMeta";
import ContestTab from "@/components/bi/cafe_performance/tabs/ContestTab";
import ContestDetailsModal from "@/components/bi/cafe_performance/components/ContestDetailsModal";
import { details, list, metadata, participant, points, uiContest } from "./fixtures";

const day = { date_start: "2026-12-07", date_end: "2026-12-07" };

function renderRating(meta, rows = [participant()]) {
  const contest = {
    ...uiContest(),
    applied: { ...uiContest().applied, ...meta.requested_period },
    data: list({ rows, meta }),
    changeNomination: vi.fn(),
    changeEmployee: vi.fn(),
    loadParticipants: vi.fn(),
    openDetails: vi.fn(),
    changeSort: vi.fn(),
    changePage: vi.fn(),
  };
  return renderWithProviders(<ContestTab contest={contest} />);
}

function openCalculationData(scope) {
  const button = scope.getByRole("button", { name: /^Данные расчёта/ });
  expect(button).toHaveAttribute("aria-expanded", "false");
  expect(button).toHaveAttribute("aria-controls");
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  return scope.getByRole("region", { name: /^Данные расчёта/ });
}

test.each([
  ["2026-12-07T08:29:13Z", "12:29"],
  ["2026-12-06T22:29:33Z", "02:29"],
  ["2026-12-07 12:29:13", "12:29"],
])(
  "CON-M01 single-day header uses Samara time without repeating the same date (%s)",
  (calculatedAt, time) => {
    renderWithProviders(
      <ContestMeta
        meta={metadata({
          requested_period: day,
          calculated_period: day,
          calculated_at: calculatedAt,
        })}
      />,
    );
    const period = screen.getByText(/^Период:/);
    const calculated = screen.getByText(/^Рассчитано:/);
    expect(period).toHaveTextContent("07.12.2026");
    expect(calculated).toHaveTextContent(time);
    expect(calculated).not.toHaveTextContent("07.12.2026");
    expect(calculated.textContent).not.toMatch(/\d{2}:\d{2}:\d{2}/);
  },
);

test.each([
  ["2026-12-07T21:05:55Z", "08.12.2026, 01:05"],
  ["2026-12-06T18:05:55Z", "06.12.2026, 22:05"],
])("CON-M02 different Samara calculation day stays explicit (%s)", (calculatedAt, expected) => {
  renderWithProviders(
    <ContestMeta
      meta={metadata({
        requested_period: day,
        calculated_period: day,
        calculated_at: calculatedAt,
      })}
    />,
  );
  expect(screen.getByText(/^Период:/)).toHaveTextContent("07.12.2026");
  expect(screen.getByText(/^Рассчитано:/)).toHaveTextContent(expected);
  expect(screen.getByText(/^Рассчитано:/).textContent).not.toMatch(/\d{2}:\d{2}:\d{2}/);
});

test("CON-M03 null coverage has a clear point-level limitation without empty date captions", () => {
  const meta = metadata({
    requested_period: day,
    calculated_period: null,
    is_preliminary: true,
    points: [
      {
        ...metadata().points[0],
        data_status: "partial",
        is_preliminary: true,
        available_period: null,
        warnings: [],
      },
    ],
    warnings: [],
  });
  renderRating(meta, [
    participant({
      rank: null,
      data_status: "partial",
      eligibility: "pending",
      metrics: {
        cook_seconds: 3600,
        worked_seconds: null,
        workload_min_per_hour: null,
        worked_days: null,
      },
    }),
  ]);
  const region = screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` });
  expect(
    within(region).queryByText("Данные за выбранный период не подтверждены."),
  ).not.toBeInTheDocument();
  openCalculationData(within(region));
  expect(within(region).getByText("Данные за выбранный период не подтверждены.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  expect(screen.getByRole("cell", { name: "1 ч 0 мин", exact: true })).toBeVisible();
  expect(screen.queryByText(/Не установлен/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^Доступные даты:/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^Доступный период расчёта:/)).not.toBeInTheDocument();
});

test("CON-M04 a known shorter coverage range remains beside its cafe without a duplicate global caption", () => {
  const selected = { date_start: "2026-11-26", date_end: "2026-12-07" };
  const available = { date_start: "2026-11-26", date_end: "2026-11-27" };
  const meta = metadata({
    requested_period: selected,
    calculated_period: available,
    is_preliminary: true,
    points: [
      {
        ...metadata().points[0],
        data_status: "partial",
        is_preliminary: true,
        available_period: available,
      },
    ],
  });
  renderRating(meta);
  const region = screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` });
  expect(within(region).queryByText(/^Доступные даты:/)).not.toBeInTheDocument();
  openCalculationData(within(region));
  expect(within(region).getByText("Доступные даты: 26.11.2026 — 27.11.2026")).toBeVisible();
  expect(screen.queryByText(/^Доступный период расчёта:/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Не установлен/)).not.toBeInTheDocument();
});

test("CON-M05 different cafe coverage ranges remain assigned to the correct cafe", () => {
  const meta = metadata({
    requested_period: { date_start: "2026-11-26", date_end: "2026-12-07" },
    calculated_period: { date_start: "2026-11-26", date_end: "2026-12-03" },
    points: [
      {
        ...metadata().points[0],
        available_period: { date_start: "2026-11-26", date_end: "2026-11-27" },
        data_status: "partial",
        is_preliminary: true,
      },
      {
        ...metadata().points[1],
        available_period: { date_start: "2026-12-01", date_end: "2026-12-03" },
        data_status: "partial",
        is_preliminary: true,
      },
    ],
  });
  renderRating(meta);
  openCalculationData(within(screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` })));
  expect(
    within(screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` })).getByText(
      "Доступные даты: 26.11.2026 — 27.11.2026",
    ),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: points[1].name, exact: true }));
  openCalculationData(within(screen.getByRole("region", { name: `Рейтинг: ${points[1].name}` })));
  expect(
    within(screen.getByRole("region", { name: `Рейтинг: ${points[1].name}` })).getByText(
      "Доступные даты: 01.12.2026 — 03.12.2026",
    ),
  ).toBeVisible();
});

test("CON-M06 unknown coverage keeps one collapsed hours reason without rule prose or raw cafe IDs", () => {
  const warning = {
    point_id: 1,
    code: "hours_unconfirmed",
    message: "Отработанное время за период подтверждено не полностью.",
  };
  const rules = {
    code: "rules_provisional",
    message:
      "Используется предварительная версия правил расчёта; окончательные итоги не утверждены.",
  };
  const meta = metadata({
    requested_period: day,
    calculated_period: null,
    is_preliminary: true,
    rules_confirmed: false,
    warnings: [warning, rules],
    points: [
      {
        ...metadata().points[0],
        available_period: null,
        data_status: "partial",
        is_preliminary: true,
        warnings: [warning],
      },
    ],
  });
  renderRating(meta);
  const region = screen.getByRole("region", { name: `Рейтинг: ${points[0].name}` });
  expect(within(region).queryByText(warning.message)).not.toBeInTheDocument();
  expect(within(region).getAllByRole("button", { name: /^Данные расчёта/ })).toHaveLength(1);
  openCalculationData(within(region));
  expect(within(region).getAllByText(warning.message)).toHaveLength(1);
  expect(within(region).getByText("Предварительный рейтинг", { exact: true })).toBeVisible();
  expect(
    within(region).queryByText(/Правила расчёта ещё не утверждены|предварительная версия правил/),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/Кафе №1/)).not.toBeInTheDocument();
});

test("CON-M07 courier detail disclosures retain real causes and dates without technical cafe-number prefixes", () => {
  const warnings = [
    {
      point_id: 1,
      code: "missing_order",
      date: "2026-09-01",
      message: "Не найден связанный заказ №42.",
    },
    {
      point_id: 1,
      code: "unknown_role",
      date: "2026-09-02",
      message: "Дата назначения роли не установлена.",
    },
  ];
  const data = details({
    summary: participant({
      role: "Курьер",
      metrics: { delivered_orders: 0, confirmed_errors: 0, waiting_remarks: 0 },
    }),
    rows: [],
    days: [],
    pagination: { page: 1, per_page: 50, total: 0 },
    meta: metadata({ warnings, is_preliminary: true }),
  });
  const base = uiContest();
  const contest = {
    ...base,
    applied: { ...base.applied, nomination: "courier" },
    detail: { ...base.detail, open: true, employee: data.summary, data },
    closeDetails: vi.fn(),
    changeDetailDate: vi.fn(),
    changeDetailPage: vi.fn(),
    retryDetails: vi.fn(),
  };
  renderWithProviders(<ContestDetailsModal contest={contest} />);
  const dialog = screen.getByRole("dialog", { name: "Детализация: Иванов Иван" });
  expect(within(dialog).queryByText(/Не найден связанный заказ №42\./)).not.toBeInTheDocument();
  expect(
    within(dialog).queryByText(/Дата назначения роли не установлена\./),
  ).not.toBeInTheDocument();
  const causes = within(openCalculationData(within(dialog)));
  expect(causes.getByText(/Не найден связанный заказ №42\./)).toBeVisible();
  expect(causes.getByText(/Дата назначения роли не установлена\./)).toBeVisible();
  expect(causes.getByText(/01\.09\.2026/)).toBeVisible();
  expect(causes.getByText(/02\.09\.2026/)).toBeVisible();
  expect(within(dialog).getAllByText(/Не найден связанный заказ №42\./)).toHaveLength(1);
  expect(within(dialog).getByText(new RegExp(points[0].name))).toBeVisible();
  expect(within(dialog).queryByText(/Кафе №1/)).not.toBeInTheDocument();
});

test("CON-M08 removing header seconds does not remove source order/event seconds", () => {
  expect(contestDateTime("2026-12-07 12:40:01")).toContain("12:40:01");
});
