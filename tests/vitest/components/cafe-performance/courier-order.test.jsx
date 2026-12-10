import {
  act,
  cleanup,
  fireEvent,
  renderHook,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from "../../render";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import userEvent from "@testing-library/user-event";
import { server } from "../../network";
import useCafePerformanceController from "@/components/bi/cafe_performance/useCafePerformanceController";
import useCafePerformanceStore from "@/components/bi/cafe_performance/useCafePerformanceStore";
import CafePerformance from "@/components/bi/cafe_performance/CafePerformance";
import CourierOrderEvidence from "@/components/bi/cafe_performance/components/CourierOrderEvidence";
import OrderDetailsModal from "@/components/shared/order/OrderDetailsModal";
import {
  baseUrl,
  bootstrap,
  config,
  deferred,
  details,
  list,
  metadata,
  participant,
  points,
} from "./fixtures";

vi.mock("@/components/bi/cafe_performance/tabs/DashboardTab", () => ({
  default: () => <div>Прежний дашборд</div>,
}));
vi.mock("@/components/bi/cafe_performance/tabs/KitchenTab", () => ({ default: () => null }));
vi.mock("@/components/bi/cafe_performance/tabs/LeadersTab", () => ({ default: () => null }));
vi.mock("@/components/bi/cafe_performance/tabs/QualityTab", () => ({ default: () => null }));
vi.mock("@/components/bi/cafe_performance/tabs/DeliveryTab", () => ({ default: () => null }));
vi.mock("@/components/bi/cafe_performance/components/EmployeeDetailsModal", () => ({
  default: () => null,
}));
vi.mock("@/components/bi/cafe_performance/components/SlaCategoryDetailsModal", () => ({
  default: () => null,
}));
vi.mock("@/components/bi/cafe_performance/components/MetricDetailsModal", () => ({
  default: () => null,
}));

const courier = participant({
  role: "Курьер",
  metrics: { delivered_orders: 64, confirmed_errors: 0, waiting_remarks: 1 },
});
const delivered = {
  date: "2026-09-01",
  order_id: 123,
  order_number: "00001",
  given_time_present: false,
};
const event = {
  event_date: "2026-09-02",
  order_id: 456,
  order_number: "00002",
  event_id: 500,
  source: "fines_err",
  confirmed_at: "2026-09-02 12:00:00",
  kind: "remark",
  quantity: 1,
  name: "Замечание об ожидании",
  waiting: true,
};
const unclassified = { ...event, event_id: 501, order_id: 789, order_number: "00003" };
let requests;
let respondOrder;

beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-07T10:00:00+04:00"));
  useCafePerformanceStore.setState(useCafePerformanceStore.getInitialState(), true);
  requests = [];
  respondOrder = (payload) => ({
    order: {
      order_id: payload.order_id,
      type_order_: 1,
      type_order: "Доставка",
      type_order_addr_new: "Тестовый адрес",
      number: "+7 900 000-00-00",
      fake_dom: 1,
      sum_order: 100,
    },
    order_items: [{ id: 1, name: "Тестовая позиция", count: 1, price: 100 }],
    err_order: { order_desc: "Обращение клиента", text_win: "Решение по обращению" },
  });
  server.use(
    http.post(`${baseUrl}/:method`, async ({ request, params }) => {
      const data = JSON.parse(new URLSearchParams(await request.text()).get("data"));
      const response =
        params.method === "get_all"
          ? bootstrap(true)
          : params.method === "get_contest"
            ? list({ rows: [courier], meta: metadata({ nomination: data.nomination }) })
            : params.method === "get_contest_details"
              ? details({
                  summary: courier,
                  rows: [delivered],
                  days: [
                    { date: "2026-09-01", delivered_orders: 60 },
                    { date: "2026-09-02", delivered_orders: 4 },
                  ],
                  shifts: [],
                  events: [event],
                  unclassified_events: [unclassified],
                  pagination: { page: data.page, per_page: data.per_page, total: 64 },
                  meta: metadata({ nomination: "courier" }),
                })
              : { st: true, rows: [], meta: {} };
      return HttpResponse.json({ data: response });
    }),
    http.post("http://chef.test/api/site_clients/get_order", async ({ request }) => {
      const payload = JSON.parse(new URLSearchParams(await request.text()).get("data"));
      requests.push(payload);
      const response = await respondOrder(payload);
      return response instanceof HttpResponse ? response : HttpResponse.json({ data: response });
    }),
  );
});
afterEach(() => {
  cleanup();
  useCafePerformanceStore.setState(useCafePerformanceStore.getInitialState(), true);
});

async function openCourier() {
  const view = renderHook(() => useCafePerformanceController());
  await waitFor(() => expect(useCafePerformanceStore.getState().bootstrapped).toBe(true));
  act(() => view.result.current.setTab(5));
  await waitFor(() => expect(view.result.current.contest.data?.st).toBe(true));
  act(() => view.result.current.contest.changeNomination("courier"));
  act(() => view.result.current.contest.apply());
  await waitFor(() => expect(view.result.current.contest.applied?.nomination).toBe("courier"));
  await waitFor(() => expect(view.result.current.contest.loading).toBe(false));
  await act(async () => {
    await view.result.current.contest.openDetails(courier);
  });
  return view;
}

test.each(["rows", "events", "unclassified_events"])(
  "CON-CO01 a trusted courier %s order opens immediately and retains its exact source row",
  async (source) => {
    const pending = deferred();
    respondOrder = async (payload) => {
      await pending.promise;
      return { order: { order_id: payload.order_id }, order_items: [] };
    };
    const { result } = await openCourier();
    const row = result.current.contest.detail.data[source][0];
    let opening;
    act(() => {
      opening = result.current.contest.openOrder({
        point_id: 1,
        order_id: row.order_id,
        courierEvidence: row,
      });
    });
    expect(result.current.orderDetails.open).toBe(true);
    expect(result.current.orderDetails.loading).toBe(true);
    expect(result.current.orderDetails.order).toEqual({
      order: { order_id: row.order_id },
      contestCourierEvidence: row,
    });
    await waitFor(() => expect(requests).toEqual([{ point_id: 1, order_id: row.order_id }]));
    await act(async () => {
      pending.resolve();
      await opening;
    });
    expect(result.current.orderDetails.order.contestCourierEvidence).toBe(row);
    expect(result.current.orderDetails.order).not.toHaveProperty("contestQualityEvents");
    expect(result.current.orderDetails.loading).toBe(false);
  },
);

test.each(["close-order", "close-detail", "tab", "permission", "date", "page"])(
  "CON-CO02 late courier response stays closed after %s invalidates the source",
  async (kind) => {
    const pending = deferred();
    respondOrder = async (payload) => {
      await pending.promise;
      return { order: { order_id: payload.order_id } };
    };
    const { result } = await openCourier();
    const row = result.current.contest.detail.data.rows[0];
    let opening;
    act(() => {
      opening = result.current.contest.openOrder({
        point_id: 1,
        order_id: row.order_id,
        courierEvidence: row,
      });
    });
    await waitFor(() => expect(requests).toHaveLength(1));
    if (kind === "close-order") act(() => result.current.orderDetails.closeOrder());
    if (kind === "close-detail") act(() => result.current.contest.closeDetails());
    if (kind === "tab") act(() => result.current.setTab(0));
    if (kind === "permission")
      act(() =>
        useCafePerformanceStore.setState({ contestConfig: { ...config, can_view: false } }),
      );
    if (kind === "date")
      await act(async () => {
        await result.current.contest.changeDetailDate("2026-09-02");
      });
    if (kind === "page")
      await act(async () => {
        await result.current.contest.changeDetailPage(1, 50);
      });
    await act(async () => {
      pending.resolve();
      await opening;
    });
    expect(result.current.orderDetails.open).toBe(false);
    expect(result.current.orderDetails.order).toBeNull();
  },
);

test("CON-CO03 invalid courier row or foreign order is rejected without making a request", async () => {
  const { result } = await openCourier();
  const row = result.current.contest.detail.data.rows[0];
  for (const input of [
    { point_id: 1, order_id: row.order_id, courierEvidence: { ...row } },
    { point_id: 1, order_id: 999, courierEvidence: row },
    { point_id: 2, order_id: row.order_id, courierEvidence: row },
  ]) {
    await act(async () => {
      await result.current.contest.openOrder(input);
    });
  }
  expect(requests).toHaveLength(0);
  expect(result.current.orderDetails.open).toBe(false);
});

test("CON-CO04 courier error and retry keep the visible source without inventing full order data", async () => {
  respondOrder = () =>
    requests.length === 1
      ? new HttpResponse(null, { status: 500 })
      : { order: { order_id: 123 }, order_items: [] };
  const { result } = await openCourier();
  const row = result.current.contest.detail.data.rows[0];
  await act(async () => {
    await result.current.contest.openOrder({ point_id: 1, order_id: 123, courierEvidence: row });
  });
  expect(result.current.orderDetails.open).toBe(true);
  expect(result.current.orderDetails.error).toBe("Ошибка получения заказа");
  expect(result.current.orderDetails.order.contestCourierEvidence).toBe(row);
  expect(result.current.orderDetails.order.order_items).toBeUndefined();
  await act(async () => {
    await result.current.orderDetails.retry();
  });
  expect(result.current.orderDetails.error).toBe("");
  expect(requests).toHaveLength(2);
  expect(result.current.orderDetails.order.contestCourierEvidence).toBe(row);
});

test("CON-CO05 event-only courier context shows its real date/source without a fabricated delivery marker", () => {
  renderWithProviders(<CourierOrderEvidence order={event} />);
  const evidence = screen.getByRole("region", { name: "Заказ курьера в конкурсе" });
  expect(within(evidence).getByText("02.09.2026", { exact: true })).toBeVisible();
  expect(within(evidence).getByText("Реестр замечаний", { exact: true })).toBeVisible();
  expect(within(evidence).queryByText("Метка выдачи", { exact: true })).not.toBeInTheDocument();
});

async function openCourierScreen() {
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Номинация" }));
  fireEvent.click(screen.getByRole("option", { name: "Мастер логистики", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  await screen.findByRole("columnheader", { name: /Выполненные доставки/ });
  fireEvent.click(
    screen.getByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` }),
  );
}

test.each([
  ["rows", "00001", 123],
  ["events", "00002", 456],
])(
  "CON-CO06 real courier %s navigation opens a loading order shell before the fetch resolves",
  async (source, number, orderId) => {
    const user = userEvent.setup();
    const pending = deferred();
    respondOrder = async (payload) => {
      await pending.promise;
      return {
        order: { order_id: payload.order_id, sum_order: 100 },
        order_items: [],
        err_order: { order_desc: "Обращение клиента" },
      };
    };
    await openCourierScreen();
    const employee = await screen.findByRole("dialog", { name: "Детализация: Иванов Иван" });
    const openDay = async (keyboard = false) => {
      const dayButton = within(employee).getByRole("button", {
        name: "Доставки за 01.09.2026",
        exact: true,
      });
      if (keyboard) {
        dayButton.focus();
        expect(dayButton).toHaveFocus();
        await user.keyboard(" ");
      } else fireEvent.click(dayButton.closest("tr"));
      return screen.findByRole("dialog", { name: "Доставки за 01.09.2026", exact: true });
    };
    const closeDay = async () => {
      const dayDialog = screen.getByRole("dialog", { name: "Доставки за 01.09.2026", exact: true });
      fireEvent.click(
        within(dayDialog).getByRole("button", { name: "Закрыть доставки", exact: true }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole("dialog", { name: "Доставки за 01.09.2026", exact: true }),
        ).not.toBeInTheDocument(),
      );
      expect(
        within(employee).getByRole("button", { name: "Доставки за 01.09.2026", exact: true }),
      ).toBeVisible();
      expect(
        within(employee).getByRole("button", { name: "Доставки за 02.09.2026", exact: true }),
      ).toBeVisible();
    };
    const orderSource = source === "rows" ? await openDay() : employee;
    fireEvent.click(
      await within(orderSource).findByRole("button", {
        name: `Открыть заказ ${number}`,
        exact: true,
      }),
    );
    const dialog = await screen.findByRole("dialog", { name: `Заказ №${number}` });
    const evidence = within(dialog).getByRole("region", { name: "Заказ курьера в конкурсе" });
    expect(evidence).toBeVisible();
    expect(within(dialog).getByRole("status", { name: "Загрузка заказа" })).toBeVisible();
    expect(
      within(dialog).queryByRole("button", { name: "Состав заказа", exact: true }),
    ).not.toBeInTheDocument();
    if (source === "rows") expect(within(evidence).getByText("Нет", { exact: true })).toBeVisible();
    else expect(within(evidence).getByText("Реестр замечаний", { exact: true })).toBeVisible();
    await waitFor(() => expect(requests).toEqual([{ point_id: 1, order_id: orderId }]));
    await act(async () => {
      pending.resolve();
    });
    const items = await within(dialog).findByRole("button", { name: "Состав заказа", exact: true });
    expect(items).toHaveAttribute("aria-expanded", "false");
    expect(within(dialog).queryByText("Обещали", { exact: true })).not.toBeInTheDocument();
    expect(within(dialog).getAllByRole("button", { name: "История ошибки заказа" })).toHaveLength(
      1,
    );
    expect(evidence).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "закрыть", exact: true }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: `Заказ №${number}` })).not.toBeInTheDocument(),
    );
    const alternateNumber = source === "rows" ? "00002" : "00001";
    const alternateId = source === "rows" ? 456 : 123;
    if (source === "rows") {
      expect(
        screen.getByRole("dialog", { name: "Доставки за 01.09.2026", exact: true }),
      ).toBeVisible();
      await closeDay();
    }
    const alternateSource = source === "events" ? await openDay(true) : employee;
    fireEvent.click(
      await within(alternateSource).findByRole("button", {
        name: `Открыть заказ ${alternateNumber}`,
        exact: true,
      }),
    );
    const nextOrder = await screen.findByRole("dialog", { name: `Заказ №${alternateNumber}` });
    expect(
      within(nextOrder).getByRole("region", { name: "Заказ курьера в конкурсе" }),
    ).toBeVisible();
    await within(nextOrder).findByRole("button", { name: "Состав заказа", exact: true });
    expect(requests).toEqual([
      { point_id: 1, order_id: orderId },
      { point_id: 1, order_id: alternateId },
    ]);
    fireEvent.click(within(nextOrder).getByRole("button", { name: "закрыть", exact: true }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: `Заказ №${alternateNumber}` }),
      ).not.toBeInTheDocument(),
    );
    if (source === "events") await closeDay();
    expect(
      within(employee).queryByRole("combobox", { name: "День детализации" }),
    ).not.toBeInTheDocument();
    expect(
      within(employee).queryByRole("button", { name: /^Все доставки/ }),
    ).not.toBeInTheDocument();
    expect(
      within(employee).queryByRole("table", { name: "Доставленные заказы" }),
    ).not.toBeInTheDocument();
    expect(
      within(employee).queryByText("Смены сотрудника", { exact: true }),
    ).not.toBeInTheDocument();
  },
  15_000,
);

test("CON-CO08 the day popup pages 60 deliveries, restores both days, and opens a second-day order locally", async () => {
  const deliveries = Array.from({ length: 64 }, (_, index) => ({
    ...delivered,
    order_id: index === 0 ? delivered.order_id : 1000 + index,
    order_number: String(index + 1).padStart(5, "0"),
    date: index < 60 ? "2026-09-01" : "2026-09-02",
  }));
  const detailRequests = [];
  server.use(
    http.post(`${baseUrl}/get_contest_details`, async ({ request }) => {
      detailRequests.push(JSON.parse(new URLSearchParams(await request.text()).get("data")));
      return HttpResponse.json({
        data: details({
          summary: courier,
          rows: deliveries,
          days: [
            { date: "2026-09-01", delivered_orders: 60 },
            { date: "2026-09-02", delivered_orders: 4 },
          ],
          shifts: [],
          events: [],
          unclassified_events: [],
          pagination: { page: 1, per_page: 64, total: 64 },
          meta: metadata({ nomination: "courier", all_orders: true }),
        }),
      });
    }),
  );
  await openCourierScreen();
  const employee = await screen.findByRole("dialog", { name: "Детализация: Иванов Иван" });
  fireEvent.click(
    await within(employee).findByRole("button", { name: "Доставки за 01.09.2026", exact: true }),
  );
  const firstDay = await screen.findByRole("dialog", {
    name: "Доставки за 01.09.2026",
    exact: true,
  });
  const firstTable = await within(firstDay).findByRole("table", {
    name: "Доставленные заказы",
    exact: true,
  });
  expect(firstTable.tBodies[0].rows).toHaveLength(50);
  expect(
    within(firstTable.tBodies[0].rows[0]).getByRole("button", {
      name: "Открыть заказ 00001",
      exact: true,
    }),
  ).toBeVisible();
  fireEvent.click(
    within(firstDay).getByRole("button", { name: "Следующая страница детализации", exact: true }),
  );
  await waitFor(() => expect(firstTable.tBodies[0].rows).toHaveLength(10));
  const lastRow = within(firstTable.tBodies[0].rows[9]);
  expect(lastRow.getByRole("button", { name: "Открыть заказ 00060", exact: true })).toBeVisible();
  expect(
    within(firstTable).queryByRole("button", { name: "Открыть заказ 00001", exact: true }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(firstDay).getByRole("button", { name: "Закрыть доставки", exact: true }));
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Доставки за 01.09.2026", exact: true }),
    ).not.toBeInTheDocument(),
  );
  expect(
    within(employee).getByRole("button", { name: "Доставки за 01.09.2026", exact: true }),
  ).toBeVisible();
  fireEvent.click(
    within(employee).getByRole("button", { name: "Доставки за 02.09.2026", exact: true }),
  );
  const secondDay = await screen.findByRole("dialog", {
    name: "Доставки за 02.09.2026",
    exact: true,
  });
  const secondTable = within(secondDay).getByRole("table", {
    name: "Доставленные заказы",
    exact: true,
  });
  expect(secondTable.tBodies[0].rows).toHaveLength(4);
  expect(
    within(secondDay).queryByRole("button", {
      name: "Следующая страница детализации",
      exact: true,
    }),
  ).not.toBeInTheDocument();
  expect(
    within(secondDay).queryByRole("status", { name: "Загрузка доставок" }),
  ).not.toBeInTheDocument();
  fireEvent.click(
    within(secondDay).getByRole("button", { name: "Открыть заказ 00061", exact: true }),
  );
  const order = await screen.findByRole("dialog", { name: "Заказ №00061", exact: true });
  expect(within(order).getByRole("region", { name: "Заказ курьера в конкурсе" })).toHaveTextContent(
    "02.09.2026",
  );
  await within(order).findByRole("button", { name: "Состав заказа", exact: true });
  expect(requests).toEqual([{ point_id: 1, order_id: 1060 }]);
  expect(detailRequests).toHaveLength(1);
  expect(detailRequests[0]).toMatchObject({ all_orders: true });
  expect(detailRequests[0]).not.toHaveProperty("date");
  fireEvent.click(within(order).getByRole("button", { name: "закрыть", exact: true }));
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Заказ №00061", exact: true }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.getByRole("dialog", { name: "Доставки за 02.09.2026", exact: true })).toBeVisible();
  fireEvent.click(within(secondDay).getByRole("button", { name: "Закрыть доставки", exact: true }));
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Доставки за 02.09.2026", exact: true }),
    ).not.toBeInTheDocument(),
  );
  expect(
    within(employee).getByRole("button", { name: "Доставки за 01.09.2026", exact: true }),
  ).toBeVisible();
  expect(
    within(employee).getByRole("button", { name: "Доставки за 02.09.2026", exact: true }),
  ).toBeVisible();
  expect(detailRequests).toHaveLength(1);
}, 15_000);

test.each([
  [{}, false, null],
  [{ time_to_client: " ", time: " ", text_time: "Доставка до " }, false, null],
  [{ time_to_client: "15:40" }, false, "15:40"],
  [{ time: "15:55", text_time: "Доставка до " }, false, "Доставка до 15:55"],
  [
    { time_to_client: "15:40", time: "15:55", text_time: "Доставка до " },
    false,
    "15:40 / Доставка до 15:55",
  ],
  [{ is_preorder: 1, time_to_client: "15:40", time: "15:55" }, false, null],
  [{ time_to_client: "15:40", time: "15:55" }, true, null],
])(
  "CON-CO07 promised time %j hides empty fragments and preserves existing scope (%s)",
  (time, hidden, expected) => {
    renderWithProviders(
      <OrderDetailsModal
        open
        onClose={() => {}}
        order={{ order: { order_id: 123, ...time }, order_items: [] }}
        hideDeliveryDetails={hidden}
      />,
    );
    if (expected) {
      expect(screen.getByText("Обещали", { exact: true })).toBeVisible();
      expect(screen.getByText(expected, { exact: true })).toBeVisible();
    } else expect(screen.queryByText("Обещали", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText("/", { exact: true })).not.toBeInTheDocument();
  },
);
