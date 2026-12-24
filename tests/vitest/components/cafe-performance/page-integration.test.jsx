import {
  act,
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
  cleanup,
} from "../../render";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import CafePerformance from "@/components/bi/cafe_performance/CafePerformance";
import useCafePerformanceStore from "@/components/bi/cafe_performance/useCafePerformanceStore";
import { server } from "../../network";
import { baseUrl, bootstrap, details, list, metadata, participant, points } from "./fixtures";

vi.mock("@/components/bi/cafe_performance/tabs/DashboardTab", () => ({
  default: () => <div>Прежний дашборд</div>,
}));
vi.mock("@/components/bi/cafe_performance/tabs/KitchenTab", () => ({
  default: () => <div>Прежняя кухня</div>,
}));
vi.mock("@/components/bi/cafe_performance/tabs/LeadersTab", () => ({
  default: () => <div>Прежние лидеры</div>,
}));
vi.mock("@/components/bi/cafe_performance/tabs/QualityTab", () => ({
  default: () => <div>Прежнее качество</div>,
}));
vi.mock("@/components/bi/cafe_performance/tabs/DeliveryTab", () => ({
  default: () => <div>Прежняя доставка</div>,
}));
vi.mock("@/components/bi/cafe_performance/components/EmployeeDetailsModal", () => ({
  default: () => null,
}));
vi.mock("@/components/bi/cafe_performance/components/SlaCategoryDetailsModal", () => ({
  default: () => null,
}));
vi.mock("@/components/bi/cafe_performance/components/MetricDetailsModal", () => ({
  default: () => null,
}));
vi.mock("@/components/shared/order/OrderDetailsModal", () => ({ default: () => null }));

// Полные таблицы и страница рисуются долго: на медленном раннере CI 5 секунд не хватает.
vi.setConfig({ testTimeout: 20_000 });
let requests;
let permission;
let startup;
let contestResponse;
beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-07T10:00:00+04:00"));
  useCafePerformanceStore.setState(useCafePerformanceStore.getInitialState(), true);
  requests = [];
  permission = true;
  startup = () => bootstrap(permission);
  contestResponse = (data) => list({ meta: metadata({ nomination: data.nomination }) });
  server.use(
    http.post(`${baseUrl}/:method`, async ({ request, params }) => {
      const form = new URLSearchParams(await request.text());
      const data = JSON.parse(form.get("data"));
      requests.push({ method: params.method, data });
      let response;
      if (params.method === "get_all") response = startup();
      else if (params.method === "get_contest") response = contestResponse(data);
      else if (params.method === "get_contest_details") response = details();
      else response = { st: true, rows: [], meta: {} };
      return HttpResponse.json({ data: response });
    }),
  );
});
afterEach(() => {
  cleanup();
  useCafePerformanceStore.setState(useCafePerformanceStore.getInitialState(), true);
});

function dateFieldError(label, message) {
  const field = screen.getByRole("group", { name: label, exact: true });
  expect(field).toHaveAttribute("aria-invalid", "true");
  expect(field).toHaveAttribute("aria-describedby");
  const descriptionIds = (field.getAttribute("aria-describedby") || "")
    .split(/\s+/)
    .filter(Boolean);
  const helper = descriptionIds
    .map((id) => document.getElementById(id))
    .find((element) => element?.textContent.includes(message));
  expect(helper).toBeVisible();
  expect(helper).toHaveAttribute("role", "alert");
  return helper;
}

// Full-page MUI interactions need local headroom when other component files run concurrently.
test("CON-P01 real page preserves old tabs and connects contest controls, common Apply and details", async () => {
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  const tabList = within(screen.getByRole("tablist"));
  expect(tabList.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
    "Дашборд",
    "Кухня",
    "Лидеры",
    "Качество",
    "Доставка",
    "Конкурс",
  ]);
  expect(requests.map((request) => request.method)).toEqual(["get_all", "get_dashboard"]);
  fireEvent.click(tabList.getByRole("tab", { name: "Конкурс", exact: true }));
  const rating = await screen.findByRole("region", { name: `Рейтинг: ${points[0].name}` });
  fireEvent.click(screen.getByRole("button", { name: "Таблица" }));
  const table = within(rating).getByRole("table", { name: `Участники: ${points[0].name}` });
  const person = within(table).getByRole("button", {
    name: `Подробнее: Иванов Иван, ${points[0].name}`,
  });
  expect(within(table).getByRole("cell", { name: "8", exact: true })).toBeVisible();
  fireEvent.click(person);
  const dialog = await screen.findByRole("dialog", { name: "Детализация: Иванов Иван" });
  const rank = await within(dialog).findByRole("group", {
    name: "Место за весь период",
    exact: true,
  });
  expect(within(rank).getByText("8", { exact: true })).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: "Закрыть детализацию", exact: true }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Мастер логистики" }));
  const dirtyHint = screen.getByRole("status", { name: "Фильтры изменены", exact: true });
  expect(dirtyHint).toBeVisible();
  expect(dirtyHint).toHaveTextContent(
    "Фильтры изменены. Нажмите «Показать», чтобы обновить данные.",
  );
  expect(screen.getAllByRole("status", { name: "Фильтры изменены", exact: true })).toHaveLength(1);
  expect(screen.queryByRole("img", { name: "Фильтры изменены" })).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Мастер логистики", exact: true })).toBeVisible();
  expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
  expect(within(table).getByRole("columnheader", { name: /Нагрузка, мин\/ч/ })).toBeVisible();
  expect(within(table).getByRole("cell", { name: "8", exact: true })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  await waitFor(() =>
    expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(2),
  );
  expect(requests.filter((request) => request.method === "get_contest")[1].data).toMatchObject({
    date_start: "2026-09-01",
    date_end: "2026-09-02",
    point_list: [{ id: 1 }, { id: 2 }],
    nomination: "courier",
    all_participants: true,
  });
  await screen.findByRole("columnheader", { name: /Выполненные доставки/ });
  expect(
    screen.queryByRole("status", { name: "Фильтры изменены", exact: true }),
  ).not.toBeInTheDocument();
}, 15_000);

test("CON-P02 real page without separate permission hides contest and never requests personal contest data", async () => {
  permission = false;
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  expect(screen.queryByRole("tab", { name: "Конкурс", exact: true })).not.toBeInTheDocument();
  expect(screen.getAllByRole("tab")).toHaveLength(5);
  expect(requests.some((request) => /^get_contest/.test(request.method))).toBe(false);
});

test.each(["kitchen_load", "courier"])(
  "CON-P02S loaded %s table sorts instantly without requests, disappearance or rank changes",
  async (nomination) => {
    const rows = [
      participant({
        employee_id: 8,
        employee_name: "Второй участник",
        rank: 9,
        metrics: {
          cook_seconds: 98100,
          worked_seconds: 196200,
          workload_min_per_hour: 10,
          worked_days: 2,
          delivered_orders: 10,
          confirmed_errors: 10,
          waiting_remarks: 0,
        },
      }),
      participant({
        employee_id: 9,
        employee_name: "Неизвестное время",
        rank: null,
        metrics: {
          cook_seconds: null,
          worked_seconds: null,
          workload_min_per_hour: null,
          worked_days: null,
          delivered_orders: null,
          confirmed_errors: null,
          waiting_remarks: null,
        },
      }),
      participant({
        employee_id: 7,
        employee_name: "Первый участник",
        rank: 2,
        metrics: {
          cook_seconds: 7200,
          worked_seconds: 14400,
          workload_min_per_hour: 2,
          worked_days: 1,
          delivered_orders: 2,
          confirmed_errors: 2,
          waiting_remarks: 0,
        },
      }),
    ];
    const original = structuredClone(rows);
    contestResponse = (payload) =>
      list({
        rows,
        meta: metadata({
          nomination: payload.nomination,
          points: [{ ...metadata().points[0], participants_count: 3 }],
        }),
      });
    renderWithProviders(<CafePerformance />);
    await screen.findByText("Прежний дашборд");
    fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
    fireEvent.click(await screen.findByRole("button", { name: "Таблица" }));
    await screen.findByRole("table", { name: `Участники: ${points[0].name}` });
    if (nomination === "courier") {
      fireEvent.click(screen.getByRole("button", { name: "Мастер логистики" }));
      fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
      await waitFor(() =>
        expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(2),
      );
      await screen.findByRole("button", { name: "Выполненные доставки", exact: true });
    }
    const reads = nomination === "courier" ? 2 : 1;
    const table = await screen.findByRole("table", { name: `Участники: ${points[0].name}` });
    const currentOrder = () =>
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getByRole("button", { name: /^Подробнее:/ }).textContent);
    const expectStableResult = () => {
      expect(screen.getByRole("table", { name: `Участники: ${points[0].name}` })).toBe(table);
      expect(screen.queryByText("Загрузка рейтинга…")).not.toBeInTheDocument();
      expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(reads);
      for (const [name, rank] of [
        ["Первый участник", "2"],
        ["Второй участник", "9"],
      ]) {
        const row = within(table)
          .getByRole("button", { name: `Подробнее: ${name}, ${points[0].name}` })
          .closest("tr");
        expect(within(row).getAllByRole("cell")[0]).toHaveTextContent(rank);
      }
    };
    fireEvent.click(
      screen.getByRole("button", {
        name: nomination === "courier" ? /^Выполненные доставки/ : /^Нагрузка, мин\/ч/,
      }),
    );
    expect(currentOrder()).toEqual(["Первый участник", "Второй участник", "Неизвестное время"]);
    expectStableResult();
    fireEvent.click(
      screen.getByRole("button", {
        name: nomination === "courier" ? /^Выполненные доставки/ : /^Нагрузка, мин\/ч/,
      }),
    );
    expect(currentOrder()).toEqual(["Второй участник", "Первый участник", "Неизвестное время"]);
    expectStableResult();
    fireEvent.click(
      screen.getByRole("button", {
        name: nomination === "courier" ? /^Подтверждённые ошибки/ : /^Поварская нагрузка/,
      }),
    );
    expect(currentOrder()).toEqual(["Первый участник", "Второй участник", "Неизвестное время"]);
    expectStableResult();
    expect(rows).toEqual(original);
  },
);

test("CON-P03 common manual dates require Apply and no contest period shortcut is offered", async () => {
  const user = userEvent.setup();
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  expect(
    screen.queryByRole("button", { name: "Период конкурса", exact: true }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  expect(
    screen.queryByRole("button", { name: "Период конкурса", exact: true }),
  ).not.toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Показать", exact: true })).toHaveLength(1);
  expect(screen.getByRole("combobox", { name: "Кафе" })).toBeVisible();
  for (const name of ["День", "Неделя", "Месяц"])
    expect(screen.getByRole("button", { name, exact: true })).toBeVisible();
  const end = within(screen.getByRole("group", { name: "Дата до", exact: true }));
  await user.click(end.getByRole("spinbutton", { name: "Day", exact: true }));
  await user.keyboard("3{Tab}");
  const start = within(screen.getByRole("group", { name: "Дата от", exact: true }));
  await user.click(start.getByRole("spinbutton", { name: "Day", exact: true }));
  await user.keyboard("2{Tab}");
  expect(useCafePerformanceStore.getState().filters).toMatchObject({
    date_start: "2026-09-02",
    date_end: "2026-09-03",
  });
  expect(screen.getByRole("status", { name: "Фильтры изменены", exact: true })).toBeVisible();
  expect(screen.getByRole("button", { name: "Период: 01.09.2026 — 02.09.2026" })).toBeVisible();
  expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  await waitFor(() =>
    expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(2),
  );
  expect(requests.filter((request) => request.method === "get_contest")[1].data).toEqual({
    date_start: "2026-09-02",
    date_end: "2026-09-03",
    point_list: [{ id: 1 }, { id: 2 }],
    nomination: "kitchen_load",
    sort_by: "rank",
    sort_dir: "asc",
    all_participants: true,
  });
  await waitFor(() =>
    expect(
      screen.queryByRole("status", { name: "Фильтры изменены", exact: true }),
    ).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("tab", { name: "Кухня", exact: true }));
  expect(
    screen.queryByRole("status", { name: "Фильтры изменены", exact: true }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Период конкурса", exact: true }),
  ).not.toBeInTheDocument();
});

test.each([
  ["День", "2026-12-07", "2026-12-07"],
  ["Неделя", "2026-12-01", "2026-12-07"],
  ["Месяц", "2026-11-08", "2026-12-07"],
])(
  "CON-P04 common %s preset keeps its existing draft-and-Apply behavior",
  async (name, dateStart, dateEnd) => {
    renderWithProviders(<CafePerformance />);
    await screen.findByText("Прежний дашборд");
    fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
    await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
    fireEvent.click(screen.getByRole("button", { name, exact: true }));
    expect(useCafePerformanceStore.getState().filters).toMatchObject({
      date_start: dateStart,
      date_end: dateEnd,
    });
    expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: "Период конкурса", exact: true }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
    await waitFor(() =>
      expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(2),
    );
    expect(requests.filter((request) => request.method === "get_contest")[1].data).toMatchObject({
      date_start: dateStart,
      date_end: dateEnd,
      point_list: [{ id: 1 }, { id: 2 }],
      nomination: "kitchen_load",
    });
  },
);

test("CON-D11 keyboard date before campaign remains visible with error and cannot submit", async () => {
  const user = userEvent.setup();
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  const start = within(screen.getByRole("group", { name: "Дата от", exact: true }));
  await user.click(start.getByRole("spinbutton", { name: "Month", exact: true }));
  await user.keyboard("8{Tab}");
  expect(useCafePerformanceStore.getState().filters.date_start).toBe("2026-08-01");
  dateFieldError("Дата от", "Допустимо: 01.09.2026 — 07.12.2026.");
  expect(screen.getByRole("group", { name: "Дата до", exact: true })).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(screen.getByRole("button", { name: "Показать", exact: true })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /Повторить/ })).not.toBeInTheDocument();
  expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
  fireEvent.click(screen.getByRole("tab", { name: "Кухня", exact: true }));
  await screen.findByText("Прежняя кухня");
  expect(screen.queryByText(/Допустимо:|Выберите даты конкурса/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Показать", exact: true })).toBeEnabled();
});

test("CON-D12 calendar disables dates after today's Samara date and before campaign starts", async () => {
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  fireEvent.click(
    within(screen.getByRole("group", { name: "Дата от", exact: true })).getByRole("button"),
  );
  const startCalendar = await screen.findByRole("dialog");
  expect(within(startCalendar).getByRole("button", { name: /Previous month/i })).toBeDisabled();
  fireEvent.keyDown(startCalendar, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "День", exact: true }));
  fireEvent.click(
    within(screen.getByRole("group", { name: "Дата до", exact: true })).getByRole("button"),
  );
  const calendar = await screen.findByRole("dialog");
  expect(within(calendar).getByRole("gridcell", { name: "8", exact: true })).toBeDisabled();
  expect(within(calendar).getByRole("button", { name: /Next month/i })).toBeDisabled();
});

test.each([
  ["31", "Дата от", "Укажите существующую дату."],
  ["3", "Дата до", "Дата начала позже даты окончания."],
])(
  "CON-D13 keyboard day %s links its short error only to the appropriate date field",
  async (day, label, issue) => {
    const user = userEvent.setup();
    renderWithProviders(<CafePerformance />);
    await screen.findByText("Прежний дашборд");
    fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
    await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
    await user.click(
      within(screen.getByRole("group", { name: "Дата от", exact: true })).getByRole("spinbutton", {
        name: "Day",
        exact: true,
      }),
    );
    await user.keyboard(`${day}{Tab}`);
    dateFieldError(label, issue);
    const other = label === "Дата от" ? "Дата до" : "Дата от";
    expect(screen.getByRole("group", { name: other, exact: true })).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(/Допустимо:|Выберите даты конкурса/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Показать", exact: true })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Повторить/ })).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
  },
);

test("CON-D14 both campaign-external dates have independent field errors and do not request the rating", async () => {
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  act(() =>
    useCafePerformanceStore.setState({
      filters: {
        ...useCafePerformanceStore.getState().filters,
        date_start: "2026-08-31",
        date_end: "2026-12-08",
      },
    }),
  );
  const start = dateFieldError("Дата от", "Допустимо: 01.09.2026 — 07.12.2026.");
  const end = dateFieldError("Дата до", "Допустимо: 01.09.2026 — 07.12.2026.");
  expect(start).not.toBe(end);
  expect(screen.getAllByRole("alert")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Показать", exact: true })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /Повторить/ })).not.toBeInTheDocument();
  expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
});

test.each([
  ["Дата от", ["сентябрь"], "date_start"],
  ["Дата до", ["ноябрь", "октябрь", "сентябрь"], "date_end"],
])(
  "CON-C01 %s calendar can navigate from October–December to September 1",
  async (label, months, field) => {
    const user = userEvent.setup();
    renderWithProviders(<CafePerformance />);
    await screen.findByText("Прежний дашборд");
    const inherited = {
      ...useCafePerformanceStore.getState().filters,
      date_start: "2026-10-01",
      date_end: "2026-12-07",
    };
    act(() => useCafePerformanceStore.setState({ filters: inherited, appliedFilters: inherited }));
    fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
    await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
    await user.click(
      within(screen.getByRole("group", { name: label, exact: true })).getByRole("button"),
    );
    const calendar = await screen.findByRole("dialog");
    const picker = within(calendar);
    const previous = picker.getByRole("button", { name: /Previous month/i });
    for (const month of months) {
      expect(previous).toBeEnabled();
      await user.click(previous);
      await waitFor(() =>
        expect(picker.getByText(new RegExp(`${month}\\s+2026`, "i"))).toBeVisible(),
      );
    }
    expect(previous).toBeDisabled();
    // MUI retains outgoing months during transitions; identify September 1 by its date, not just day number.
    const septemberFirst = new Date(2026, 8, 1).getTime();
    let firstDay;
    await waitFor(() => {
      const matches = calendar.querySelectorAll(
        `[role="gridcell"][data-timestamp="${septemberFirst}"]`,
      );
      expect(matches).toHaveLength(1);
      firstDay = matches[0];
      expect(firstDay).toBeVisible();
      expect(firstDay).toHaveTextContent(/^1$/);
      expect(firstDay).toBeEnabled();
    });
    await user.click(firstDay);
    await waitFor(() =>
      expect(useCafePerformanceStore.getState().filters[field]).toBe("2026-09-01"),
    );
    if (screen.queryByRole("dialog"))
      await user.click(within(calendar).getByRole("button", { name: "OK", exact: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
    const apply = screen.getByRole("button", { name: "Показать", exact: true });
    if (field === "date_end") {
      dateFieldError("Дата до", "Дата начала позже даты окончания.");
      expect(screen.queryByText(/Допустимо:|Выберите даты конкурса/)).not.toBeInTheDocument();
      expect(apply).toBeDisabled();
      fireEvent.click(apply);
      expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
    } else {
      expect(apply).toBeEnabled();
      fireEvent.click(apply);
      await waitFor(() =>
        expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(2),
      );
      expect(requests.filter((request) => request.method === "get_contest")[1].data).toMatchObject({
        date_start: "2026-09-01",
        date_end: "2026-12-07",
      });
    }
  },
  15_000,
);

test("CON-C09 real page opens a short-name employee picker from the full rating without duplicate API or loading text", async () => {
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
  const employee = screen.getByRole("combobox", { name: "Сотрудник" });
  fireEvent.mouseDown(employee);
  const option = await screen.findByRole("option", { name: "Иванов Иван", exact: true });
  expect(option).toHaveTextContent(/^Иванов Иван$/);
  expect(screen.queryByText("Загрузка сотрудников…", { exact: true })).not.toBeInTheDocument();
  expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
  fireEvent.click(option);
  expect(employee).toHaveValue("Иванов Иван");
  expect(screen.getByRole("status", { name: "Фильтры изменены", exact: true })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Король кухни", exact: true })).toBeVisible();
  expect(requests.filter((request) => request.method === "get_contest")).toHaveLength(1);
}, 15_000);

const allModulePoints = Array.from(
  { length: 8 },
  (_, index) =>
    points[index] || {
      id: index + 1,
      name: index === 3 ? "Самара, Проверочный адрес" : `Кафе ${index + 1}`,
    },
);
function startupWithPoints(selected = allModulePoints, pointIds = [1, 2, 3, 6]) {
  const data = bootstrap(true);
  return {
    ...data,
    points: allModulePoints,
    defaults: { ...data.defaults, point_list: selected },
    contest: { ...data.contest, point_ids: pointIds },
  };
}

test("CON-S01 real page scopes eight cafes before contest requests and preserves old full catalog", async () => {
  startup = () => startupWithPoints();
  contestResponse = () => list();
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  expect(requests.find((call) => call.method === "get_dashboard").data.point_list).toHaveLength(8);
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  const calls = requests.filter((call) => /^get_contest/.test(call.method));
  expect(calls).toHaveLength(1);
  expect(calls[0].data.point_list).toEqual([1, 2, 3, 6].map((id) => ({ id })));
  expect(useCafePerformanceStore.getState().filters.point_list.map((point) => point.id)).toEqual([
    1, 2, 3, 6,
  ]);
  expect(
    useCafePerformanceStore.getState().appliedFilters.point_list.map((point) => point.id),
  ).toEqual([1, 2, 3, 6]);
  const employee = screen.getByRole("combobox", { name: "Сотрудник" });
  fireEvent.mouseDown(employee);
  await screen.findByRole("option", { name: "Иванов Иван", exact: true });
  expect(requests.filter((call) => call.method === "get_contest")).toHaveLength(1);
  expect(requests.filter((call) => call.method === "get_contest")[0].data.point_list).toEqual(
    [1, 2, 3, 6].map((id) => ({ id })),
  );
  fireEvent.keyDown(employee, { key: "Escape" });
  const cafe = screen.getByRole("combobox", { name: "Кафе" });
  const cafeRoot = cafe.closest(".MuiAutocomplete-root");
  const campaignPoints = allModulePoints.filter((point) => [1, 2, 3, 6].includes(point.id));
  const chipNames = () =>
    [...cafeRoot.querySelectorAll(".MuiChip-root")].map((chip) => chip.textContent);
  expect(chipNames()).toEqual(campaignPoints.map((point) => point.name));
  expect(screen.queryByText("+3", { exact: true })).not.toBeInTheDocument();
  fireEvent.focus(cafe);
  fireEvent.mouseDown(cafe);
  expect(chipNames()).toEqual(campaignPoints.map((point) => point.name));
  expect(screen.queryByText("+3", { exact: true })).not.toBeInTheDocument();
  expect(
    screen.queryByRole("option", { name: campaignPoints[0].name, exact: true }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(cafeRoot).getByRole("button", { name: /Clear|Очистить/i }));
  fireEvent.keyDown(cafe, { key: "Escape" });
  fireEvent.mouseDown(cafe);
  const contestOptions = within(screen.getByRole("listbox"));
  expect(contestOptions.getAllByRole("option").map((item) => item.textContent)).toEqual(
    campaignPoints.map((point) => point.name),
  );
  expect(contestOptions.queryByRole("option", { name: /Самара/ })).not.toBeInTheDocument();
  fireEvent.keyDown(cafe, { key: "Escape" });
  fireEvent.click(screen.getByRole("tab", { name: "Кухня", exact: true }));
  await screen.findByText("Прежняя кухня");
  const oldCafe = screen.getByRole("combobox", { name: "Кафе" });
  fireEvent.focus(oldCafe);
  fireEvent.mouseDown(oldCafe);
  expect(useCafePerformanceStore.getState().points).toHaveLength(8);
  const oldOptions = within(screen.getByRole("listbox"));
  expect(oldOptions.getAllByRole("option")).toHaveLength(8);
  expect(oldOptions.getByRole("option", { name: /Самара/ })).toBeVisible();
}, 15_000);

test("CON-S02 unsupported-only cafe remains empty until the user chooses a campaign cafe", async () => {
  startup = () => startupWithPoints([allModulePoints[3]]);
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("navigation", { name: "Номинация" });
  expect(
    screen.queryByText("Выберите кафе для конкурса.", { selector: "p" }),
  ).not.toBeInTheDocument();
  expect(useCafePerformanceStore.getState().filters.point_list).toEqual([]);
  expect(useCafePerformanceStore.getState().appliedFilters.point_list).toEqual([]);
  const apply = screen.getByRole("button", { name: "Показать", exact: true });
  expect(apply).toBeDisabled();
  expect(requests.some((call) => /^get_contest/.test(call.method))).toBe(false);
  const employee = screen.getByRole("combobox", { name: "Сотрудник" });
  expect(employee).toBeDisabled();
  fireEvent.mouseDown(employee);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(
    screen.queryByText("Выберите кафе для конкурса.", { exact: true }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("Укажите обе даты.", { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Повторить/ })).not.toBeInTheDocument();
  expect(screen.queryByText("Сотрудники не найдены", { exact: true })).not.toBeInTheDocument();
  expect(requests.some((call) => /^get_contest/.test(call.method))).toBe(false);
  fireEvent.keyDown(employee, { key: "Escape" });
  const cafe = screen.getByRole("combobox", { name: "Кафе" });
  fireEvent.mouseDown(cafe);
  fireEvent.click(
    within(screen.getByRole("listbox")).getByRole("option", { name: points[0].name, exact: true }),
  );
  fireEvent.keyDown(cafe, { key: "Escape" });
  fireEvent.click(apply);
  await waitFor(() =>
    expect(requests.filter((call) => call.method === "get_contest")).toHaveLength(1),
  );
  expect(requests.find((call) => call.method === "get_contest").data.point_list).toEqual([
    { id: 1 },
  ]);
}, 15_000);

test.each([undefined, null, [1, "bad"]])(
  "CON-S03 malformed campaign metadata %j silently blocks the request",
  async (pointIds) => {
    startup = () => {
      const data = startupWithPoints(allModulePoints, pointIds);
      if (pointIds === undefined) delete data.contest.point_ids;
      return data;
    };
    renderWithProviders(<CafePerformance />);
    await screen.findByText("Прежний дашборд");
    fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
    expect(screen.getByRole("combobox", { name: "Кафе", exact: true })).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
    for (const message of [
      "Не удалось загрузить список кафе конкурса. Обновите страницу.",
      "Нет доступных вам кафе конкурса.",
      "Выберите кафе, участвующие в конкурсе.",
    ])
      expect(screen.queryByText(message, { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(requests.some((call) => /^get_contest/.test(call.method))).toBe(false);
    expect(screen.getByRole("button", { name: "Показать", exact: true })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
    expect(requests.some((call) => /^get_contest/.test(call.method))).toBe(false);
  },
);

test("CON-S07 an empty authorized cafe set stays silent and blocks data requests", async () => {
  startup = () => startupWithPoints(allModulePoints, []);
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  expect(screen.getByRole("combobox", { name: "Кафе", exact: true })).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
  for (const message of [
    "Не удалось загрузить список кафе конкурса. Обновите страницу.",
    "Нет доступных вам кафе конкурса.",
    "Выберите кафе, участвующие в конкурсе.",
  ])
    expect(screen.queryByText(message, { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Показать", exact: true })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  expect(requests.some((call) => /^get_contest/.test(call.method))).toBe(false);
});

test("CON-S04 valid dates have no persistent instruction", async () => {
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  expect(screen.queryByText(/Выберите даты конкурса с/)).not.toBeInTheDocument();
});
