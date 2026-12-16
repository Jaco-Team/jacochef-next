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
import { server } from "../../network";
import useCafePerformanceController from "@/components/bi/cafe_performance/useCafePerformanceController";
import useCafePerformanceStore from "@/components/bi/cafe_performance/useCafePerformanceStore";
import CafePerformance from "@/components/bi/cafe_performance/CafePerformance";
import ManagerOrderEvidence from "@/components/bi/cafe_performance/components/ManagerOrderEvidence";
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

const measuredOrder = {
  order_id: 123,
  order_number: "00001",
  date: "2026-09-01",
  created_at: "2026-09-01 10:00:00",
  given_at: "2026-09-01 10:40:59",
  created_timestamp_raw: 1788242400,
  given_timestamp_raw: 1788244906,
  over_40_duration_seconds: 2506,
  handoff_seconds: 2459,
  over_40: true,
  assignment_source: "main_user_day",
  preorder: false,
  long_candidate: true,
};
const manager = participant({
  role: "Ответственный за смену",
  metrics: {
    responsible_days: 1,
    measured_orders: 1,
    orders_over_40: 1,
    handoff_avg_seconds: 2459,
    handoff_measured_orders: 1,
    handoff_measured_days: 1,
  },
});
const fullOrder = {
  order: {
    order_id: 123,
    type_order: "Доставка",
    type_order_: 1,
    type_order_addr_new: "Тестовый адрес",
    number: "+7 900 000-00-00",
    time_order: "01.09.2026 10:00",
    fake_dom: 1,
    sum_order: 100,
    sdacha: 500,
    comment: "Комментарий клиента",
    promo_name: "Тестовое промо",
    check_pos_drive: { comment: "Довоз" },
    delete_reason: "Удалён после оформления",
    date_time_delete: "01.09.2026 11:00",
  },
  order_items: [{ id: 1, name: "Тестовая позиция", count: 1, price: 100 }],
  err_order: { order_desc: "Посторонняя жалоба", text_win: "Решение по жалобе" },
};
let orderRequests;
let respondOrder;
let respondDetails;

function managerDetails(payload = {}) {
  return details({
    summary: manager,
    rows: [measuredOrder],
    days: [],
    shifts: [],
    pagination: { page: payload.page || 1, per_page: payload.per_page || 50, total: 60 },
    meta: metadata({ nomination: "manager_speed" }),
  });
}

beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-07T10:00:00+04:00"));
  useCafePerformanceStore.setState(useCafePerformanceStore.getInitialState(), true);
  orderRequests = [];
  respondOrder = () => fullOrder;
  respondDetails = managerDetails;
  server.use(
    http.post(`${baseUrl}/:method`, async ({ request, params }) => {
      const data = JSON.parse(new URLSearchParams(await request.text()).get("data"));
      const response =
        params.method === "get_all"
          ? bootstrap(true)
          : params.method === "get_contest"
            ? list({ rows: [manager], meta: metadata({ nomination: data.nomination }) })
            : params.method === "get_contest_details"
              ? await respondDetails(data)
              : { st: true, rows: [], meta: {} };
      return HttpResponse.json({ data: response });
    }),
    http.post("http://chef.test/api/site_clients/get_order", async ({ request }) => {
      const payload = JSON.parse(new URLSearchParams(await request.text()).get("data"));
      orderRequests.push(payload);
      const response = await respondOrder(payload);
      return response instanceof HttpResponse ? response : HttpResponse.json({ data: response });
    }),
  );
});
afterEach(() => {
  cleanup();
  useCafePerformanceStore.setState(useCafePerformanceStore.getInitialState(), true);
});

async function openManager() {
  const view = renderHook(() => useCafePerformanceController());
  await waitFor(() => expect(useCafePerformanceStore.getState().bootstrapped).toBe(true));
  act(() => view.result.current.setTab(5));
  await waitFor(() => expect(view.result.current.contest.data?.st).toBe(true));
  act(() => view.result.current.contest.changeNomination("manager_speed"));
  act(() => view.result.current.contest.apply());
  await waitFor(() =>
    expect(view.result.current.contest.applied?.nomination).toBe("manager_speed"),
  );
  await waitFor(() => expect(view.result.current.contest.loading).toBe(false));
  await act(async () => {
    await view.result.current.contest.openDetails(manager);
  });
  return { ...view, row: view.result.current.contest.detail.data.rows[0] };
}

test.each(["success", "error", "mismatch", "retry"])(
  "CON-MO01 manager %s opens its trusted measurement immediately and retains it through order loading",
  async (scenario) => {
    const pending = deferred();
    respondOrder = async () => {
      await pending.promise;
      if (["error", "retry"].includes(scenario) && orderRequests.length === 1)
        return new HttpResponse(null, { status: 500 });
      return scenario === "mismatch"
        ? { ...fullOrder, order: { ...fullOrder.order, order_id: 999 } }
        : fullOrder;
    };
    const { result, row } = await openManager();
    let opening;
    act(() => {
      opening = result.current.contest.openOrder({ point_id: 1, order_id: 123, managerOrder: row });
    });
    expect(result.current.orderDetails.open).toBe(true);
    expect(result.current.orderDetails.loading).toBe(true);
    expect(result.current.orderDetails.order).toEqual({
      order: { order_id: 123 },
      contestManagerOrder: row,
    });
    await waitFor(() => expect(orderRequests).toEqual([{ point_id: 1, order_id: 123 }]));
    await act(async () => {
      pending.resolve();
      await opening;
    });
    expect(result.current.orderDetails.open).toBe(true);
    expect(result.current.orderDetails.loading).toBe(false);
    expect(result.current.orderDetails.order.contestManagerOrder).toBe(row);
    if (["error", "mismatch", "retry"].includes(scenario)) {
      expect(result.current.orderDetails.error).toBe("Ошибка получения заказа");
      expect(result.current.orderDetails.order.order_items).toBeUndefined();
      if (scenario !== "retry") return;
      await act(async () => {
        await result.current.orderDetails.retry();
      });
      expect(orderRequests).toHaveLength(2);
      expect(result.current.orderDetails.error).toBe("");
    }
    expect(result.current.orderDetails.order.order_items).toEqual(fullOrder.order_items);
    expect(result.current.orderDetails.order).not.toHaveProperty("contestQualityEvents");
  },
);

test.each(["close-order", "close-detail", "tab", "permission"])(
  "CON-MO02 delayed manager order cannot return after %s",
  async (invalidation) => {
    const pending = deferred();
    respondOrder = async () => {
      await pending.promise;
      return fullOrder;
    };
    const { result, row } = await openManager();
    let opening;
    act(() => {
      opening = result.current.contest.openOrder({ point_id: 1, order_id: 123, managerOrder: row });
    });
    await waitFor(() => expect(orderRequests).toHaveLength(1));
    if (invalidation === "close-order") act(() => result.current.orderDetails.closeOrder());
    if (invalidation === "close-detail") act(() => result.current.contest.closeDetails());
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
    expect(result.current.orderDetails.loading).toBe(false);
  },
);

test.each(["clone", "wrong-order", "foreign-point"])(
  "CON-MO03 manager %s is rejected before fetching any order",
  async (kind) => {
    const { result, row } = await openManager();
    await act(async () => {
      await result.current.contest.openOrder({
        point_id: kind === "foreign-point" ? 2 : 1,
        order_id: kind === "wrong-order" ? 124 : 123,
        managerOrder: kind === "clone" ? { ...row } : row,
      });
    });
    expect(orderRequests).toHaveLength(0);
    expect(result.current.orderDetails.open).toBe(false);
  },
);

test("CON-MO04 pending manager page invalidates an open order and blocks clicks from the old visible basis", async () => {
  const orderPending = deferred();
  respondOrder = async () => {
    await orderPending.promise;
    return fullOrder;
  };
  const { result, row } = await openManager();
  let opening;
  act(() => {
    opening = result.current.contest.openOrder({ point_id: 1, order_id: 123, managerOrder: row });
  });
  await waitFor(() => expect(orderRequests).toHaveLength(1));
  const pagePending = deferred();
  respondDetails = () => pagePending.promise;
  let paging;
  act(() => {
    paging = result.current.contest.changeDetailPage(1, 50);
  });
  await waitFor(() => expect(result.current.contest.detail.pageLoading).toBe(true));
  expect(result.current.orderDetails.open).toBe(false);
  await act(async () => {
    await result.current.contest.openOrder({ point_id: 1, order_id: 123, managerOrder: row });
  });
  expect(orderRequests).toHaveLength(1);
  await act(async () => {
    pagePending.resolve(managerDetails({ page: 2, per_page: 50 }));
    orderPending.resolve();
    await paging;
    await opening;
  });
  expect(result.current.orderDetails.open).toBe(false);
  expect(result.current.orderDetails.order).toBeNull();
});

test("CON-MO05 manager measurement separates the two durations, actual dates and readable threshold times", () => {
  renderWithProviders(<ManagerOrderEvidence order={measuredOrder} />);
  const evidence = screen.getByRole("region", { name: "Замер заказа для конкурса" });
  expect(within(evidence).getByText("41 мин 46 сек", { exact: true })).toBeVisible();
  expect(within(evidence).getByText("40 мин 59 сек", { exact: true })).toBeVisible();
  expect(within(evidence).getByText("Больше 40 минут", { exact: true })).toBeVisible();
  expect(within(evidence).getByText("Ответственный за день", { exact: true })).toBeVisible();
  expect(within(evidence).getByText("10:00:00", { exact: true })).not.toBeVisible();
  fireEvent.click(within(evidence).getByText("Время оформления и выдачи", { selector: "summary" }));
  expect(within(evidence).getByText("01.09.2026 10:00:00", { exact: true })).toBeVisible();
  expect(within(evidence).getByText("01.09.2026 10:40:59", { exact: true })).toBeVisible();
  expect(within(evidence).getByText(/Показатели могут различаться/)).toBeVisible();
  fireEvent.click(within(evidence).getByText("Время для проверки порога", { selector: "summary" }));
  expect(within(evidence).getByText("10:00:00", { exact: true })).toBeVisible();
  expect(within(evidence).getByText("10:41:46", { exact: true })).toBeVisible();
  expect(evidence).not.toHaveTextContent(String(measuredOrder.created_timestamp_raw));
});

test.each([
  [0, "10:42:00", false, "Точно в срок", "Предзаказ · вовремя, без нарушения"],
  [-75, "10:43:15", false, "Раньше на 1 мин 15 сек", "Предзаказ · вовремя, без нарушения"],
  [1, "10:41:59", true, "Позже на 1 сек", "Предзаказ · нарушение"],
])("manager preorder respects the supplied decision with a %s second deviation", (delta, planned, over, deviation, status) => {
  const order = {
    ...measuredOrder,
    preorder: true,
    created_at: "2026-08-31 18:20:00",
    preorder_at: `2026-09-01 ${planned}`,
    given_at: "2026-09-01 10:42:00",
    first_item_started_at: "2026-09-01 10:00:00",
    table_started_at: "2026-09-01 10:12:00",
    measurement_started_at: "2026-09-01 10:00:00",
    preorder_delta_seconds: delta,
    over_40: over,
    over_40_duration_seconds: 2520,
    handoff_seconds: 2520,
  };
  renderWithProviders(<ManagerOrderEvidence order={order} />);
  expect(screen.getByText(status)).toBeVisible();
  expect(screen.getByText(deviation)).toBeVisible();
  const deadline = screen.getByText("Назначено на").parentElement;
  expect(within(deadline).getByText(`01.09.2026 ${planned}`)).toBeVisible();
  expect(screen.getAllByText("42 мин")).toHaveLength(2);
  expect(screen.queryByText("Не больше 40 минут")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Как рассчитано время предзаказа"));
  expect(screen.getByText(/что произошло раньше/)).toBeVisible();
  expect(screen.getByText("01.09.2026 10:12:00")).toBeVisible();
  expect(screen.getAllByText("01.09.2026 10:00:00")).toHaveLength(2);
  expect(screen.getByText("31.08.2026 18:20:00")).toBeVisible();
  expect(screen.queryByText("Время для проверки порога")).not.toBeInTheDocument();
  expect(screen.queryByText(/Показатели могут различаться/)).not.toBeInTheDocument();
});

test("non-kitchen sales explain their exclusion without showing timing or a gap", () => {
  renderWithProviders(
    <ManagerOrderEvidence
      order={{
        ...measuredOrder,
        measurement_source: "no_kitchen",
        long_candidate: false,
        handoff_seconds: null,
        over_40: null,
        over_40_duration_seconds: null,
      }}
    />,
  );
  expect(screen.getByText("Без приготовления")).toBeVisible();
  expect(screen.getByText(/не входят в замеры, среднее время отдачи и число пропусков/)).toBeVisible();
  expect(screen.queryByText("Время для порога 40 минут")).not.toBeInTheDocument();
  expect(screen.queryByText("Нет замера")).not.toBeInTheDocument();
});

test("unconfirmed reversed timestamps stay missing and expose the raw schedule for comparison", () => {
  renderWithProviders(
    <ManagerOrderEvidence
      order={{
        ...measuredOrder,
        measurement_source: "full_dates",
        given_timestamp_raw: 10,
        created_timestamp_raw: 80000,
        given_at: null,
        handoff_seconds: null,
        over_40: null,
        over_40_duration_seconds: null,
      }}
    />,
  );
  expect(screen.getByText("Нет замера")).toBeVisible();
  expect(screen.getByText(/полные даты и время/)).toBeVisible();
  fireEvent.click(screen.getByText("Время оформления и выдачи", { selector: "summary" }));
  expect(screen.queryByText(/Показатели могут различаться/)).not.toBeInTheDocument();
  expect(screen.getByText("Исходное время в графике")).toBeVisible();
});

test("manager preorder keeps missing measurements and deviation unknown", () => {
  renderWithProviders(
    <ManagerOrderEvidence
      order={{
        ...measuredOrder,
        preorder: true,
        preorder_delta_seconds: null,
        over_40: null,
        over_40_duration_seconds: null,
        handoff_seconds: null,
      }}
    />,
  );
  expect(screen.getByText("Предзаказ · нет замера")).toBeVisible();
  const deviation = screen.getByText("Отклонение от срока").parentElement;
  expect(within(deviation).getByText("—")).toBeVisible();
  expect(screen.queryByText("Точно в срок")).not.toBeInTheDocument();
});

test.each([
  [46800, 46860, "13:00:00", "13:01:00"],
  [0, null, "—", "—"],
  ["1788242400", 1788292800, "10:00:00", "00:00:00"],
  ["13:00:00", "23:59:59", "13:00:00", "23:59:59"],
  [86399, 86400, "23:59:59", "—"],
  [-1, "invalid", "—", "—"],
  ["1e3", "0x10", "—", "—"],
])(
  "CON-MO05T threshold source %s / %s has human times without recalculating the supplied durations",
  (created, given, start, end) => {
    renderWithProviders(
      <ManagerOrderEvidence
        order={{ ...measuredOrder, created_timestamp_raw: created, given_timestamp_raw: given }}
      />,
    );
    fireEvent.click(screen.getByText("Время оформления и выдачи", { selector: "summary" }));
    fireEvent.click(screen.getByText("Время для проверки порога", { selector: "summary" }));
    for (const [label, expected] of [
      ["Оформление", start],
      ["Выдача", end],
    ]) {
      const field = screen.getByText(label, { selector: "dt", exact: true }).parentElement;
      expect(within(field).getByText(expected, { selector: "dd", exact: true })).toBeVisible();
    }
    expect(screen.getByText("41 мин 46 сек", { exact: true })).toBeVisible();
    expect(screen.getByText("40 мин 59 сек", { exact: true })).toBeVisible();
    expect(screen.getByText("01.09.2026 10:40:59", { exact: true })).toBeVisible();
  },
);

test("CON-MO06 scoped manager order keeps type/deletion and collapses items without customer details or unrelated complaint", async () => {
  const props = { open: true, onClose: vi.fn(), order: fullOrder, orderNumber: "00001" };
  const { rerender } = renderWithProviders(
    <OrderDetailsModal
      {...props}
      hideDeliveryDetails
      showOrderType
      hideCustomerDetails
      hideIntercom
      collapseOrderItems
      errorContent={<ManagerOrderEvidence order={measuredOrder} />}
    />,
  );
  expect(screen.getByRole("dialog", { name: "Заказ №00001" })).toBeVisible();
  expect(screen.getByText("Доставка", { exact: true })).toBeVisible();
  expect(screen.getByText(/Заказ удалён/)).toBeVisible();
  for (const text of [
    "Тестовый адрес",
    "+7 900 000-00-00",
    "Комментарий клиента",
    "Тестовое промо",
    "Довоз",
    "Сдача",
    "Домофон работает",
    "История ошибки заказа",
  ])
    expect(screen.queryByText(text, { exact: true })).not.toBeInTheDocument();
  const items = screen.getByRole("button", { name: "Состав заказа", exact: true });
  expect(items).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(items);
  expect(await screen.findByRole("table", { name: "Состав заказа" })).toBeVisible();
  expect(screen.getByText("Тестовая позиция", { exact: true })).toBeVisible();
  rerender(<OrderDetailsModal {...props} />);
  for (const text of [
    "+7 900 000-00-00",
    "Комментарий клиента",
    "Тестовое промо",
    "Довоз",
    "Сдача",
    "Домофон работает",
  ]) {
    screen.getAllByText(text, { exact: true }).forEach((item) => expect(item).toBeVisible());
  }
  expect(screen.getByRole("button", { name: "История ошибки заказа" })).toBeVisible();
});

test("CON-MO07 the real contest page opens manager evidence before the full order arrives", async () => {
  const pending = deferred();
  respondOrder = async () => {
    await pending.promise;
    return fullOrder;
  };
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Номинация" }));
  fireEvent.click(screen.getByRole("option", { name: "Скорость и точность", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  await screen.findByRole("columnheader", { name: /Заказы дольше 40 минут/ });
  fireEvent.click(
    screen.getByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Открыть заказ 00001" }));
  const orderDialog = await screen.findByRole("dialog", { name: "Заказ №00001" });
  expect(
    within(orderDialog).getByRole("region", { name: "Замер заказа для конкурса" }),
  ).toBeVisible();
  expect(within(orderDialog).getByRole("status", { name: "Загрузка заказа" })).toBeVisible();
  expect(
    within(orderDialog).queryByRole("button", { name: "Состав заказа", exact: true }),
  ).not.toBeInTheDocument();
  await act(async () => {
    pending.resolve();
  });
  await within(orderDialog).findByRole("button", { name: "Состав заказа", exact: true });
  expect(within(orderDialog).queryByText("Домофон работает")).not.toBeInTheDocument();
  expect(within(orderDialog).queryByText("История ошибки заказа")).not.toBeInTheDocument();
}, 15_000);

test("CON-MO08 full-period manager data switches days locally beyond page one and opens the correct current order", async () => {
  const firstDay = Array.from({ length: 51 }, (_, index) => ({
    ...measuredOrder,
    order_id: 1000 + index,
    order_number: `FIRST-${index + 1}`,
    over_40: index < 2,
    over_40_duration_seconds: index < 2 ? 2506 : 1200,
  }));
  const nextDay = {
    ...measuredOrder,
    order_id: 2000,
    order_number: "NEXT-DAY",
    date: "2026-09-02",
    created_at: "2026-09-02 10:00:00",
    given_at: "2026-09-02 10:01:00",
    created_timestamp_raw: 1788328800,
    given_timestamp_raw: 1788328860,
    over_40: false,
    over_40_duration_seconds: 60,
    handoff_seconds: 60,
  };
  const allRows = [...firstDay, nextDay];
  const summary = {
    ...manager,
    metrics: { ...manager.metrics, responsible_days: 2, measured_orders: 52, orders_over_40: 2 },
  };
  const detailRequests = [];
  respondDetails = (payload) => {
    detailRequests.push(payload);
    return details({
      summary,
      rows: allRows,
      shifts: [],
      events: [],
      unclassified_events: [],
      days: [
        { date: "2026-09-01", measured_orders: 51, orders_over_40: 2, handoff_avg_seconds: 2459 },
        { date: "2026-09-02", measured_orders: 1, orders_over_40: 0, handoff_avg_seconds: 60 },
      ],
      pagination: { page: 1, per_page: allRows.length, total: allRows.length },
      meta: metadata({ nomination: "manager_speed", all_orders: true }),
    });
  };
  respondOrder = () => ({ ...fullOrder, order: { ...fullOrder.order, order_id: 2000 } });
  renderWithProviders(<CafePerformance />);
  await screen.findByText("Прежний дашборд");
  fireEvent.click(screen.getByRole("tab", { name: "Конкурс", exact: true }));
  await screen.findByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Номинация" }));
  fireEvent.click(screen.getByRole("option", { name: "Скорость и точность", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  await screen.findByRole("columnheader", { name: /Заказы дольше 40 минут/ });
  fireEvent.click(
    screen.getByRole("button", { name: `Подробнее: Иванов Иван, ${points[0].name}` }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Детализация: Иванов Иван" });
  const orders = await within(dialog).findByRole("table", {
    name: "Заказы менеджера",
    exact: true,
  });
  expect(orders.tBodies[0].rows).toHaveLength(50);
  expect(orders.rows).toHaveLength(51);
  expect(
    within(orders).queryByRole("button", { name: "Открыть заказ NEXT-DAY" }),
  ).not.toBeInTheDocument();
  expect(detailRequests).toHaveLength(1);
  expect(detailRequests[0]).toMatchObject({ all_orders: true, point_id: 1, employee_id: 7 });
  expect(detailRequests[0]).not.toHaveProperty("date");
  const dayPicker = within(dialog).getByRole("combobox", { name: "День детализации" });
  const chooseDay = (name) => {
    fireEvent.mouseDown(dayPicker);
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name, exact: true }));
    expect(detailRequests).toHaveLength(1);
    expect(
      within(dialog).queryByText("Загрузка детализации…", { exact: true }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("status", { name: "Загрузка заказов" }),
    ).not.toBeInTheDocument();
  };
  chooseDay("02.09.2026");
  const currentOrders = within(dialog).getByRole("table", {
    name: "Заказы менеджера",
    exact: true,
  });
  expect(currentOrders.tBodies[0].rows).toHaveLength(1);
  expect(currentOrders.rows).toHaveLength(2);
  expect(
    within(currentOrders).getByRole("button", { name: "Открыть заказ NEXT-DAY" }),
  ).toBeVisible();
  expect(
    within(currentOrders).queryByRole("button", { name: "Открыть заказ FIRST-1" }),
  ).not.toBeInTheDocument();
  const dayTable = within(dialog).getByRole("table", { name: "Результаты по дням", exact: true });
  expect(within(dayTable).getByRole("cell", { name: "02.09.2026", exact: true })).toBeVisible();
  expect(
    within(dayTable).queryByRole("cell", { name: "01.09.2026", exact: true }),
  ).not.toBeInTheDocument();
  const dayRow = within(dayTable)
    .getByRole("cell", { name: "02.09.2026", exact: true })
    .closest("tr");
  expect(within(dayRow).getByRole("cell", { name: "1", exact: true })).toBeVisible();
  expect(within(dayRow).getByRole("cell", { name: "1 мин", exact: true })).toBeVisible();
  const total = within(dayTable).getByRole("row", { name: /^Итого за весь период/ });
  expect(within(total).getByText("52", { exact: true })).toBeVisible();
  chooseDay("Весь период");
  const periodOrders = within(dialog).getByRole("table", { name: "Заказы менеджера", exact: true });
  expect(periodOrders.tBodies[0].rows).toHaveLength(50);
  expect(periodOrders.rows).toHaveLength(51);
  chooseDay("02.09.2026");
  fireEvent.click(
    within(within(dialog).getByRole("table", { name: "Заказы менеджера" })).getByRole("button", {
      name: "Открыть заказ NEXT-DAY",
    }),
  );
  const orderDialog = await screen.findByRole("dialog", { name: "Заказ №NEXT-DAY" });
  expect(
    within(orderDialog).getByRole("region", { name: "Замер заказа для конкурса" }),
  ).toBeVisible();
  await waitFor(() => expect(orderRequests).toEqual([{ point_id: 1, order_id: 2000 }]));
  await within(orderDialog).findByRole("button", { name: "Состав заказа", exact: true });
  expect(detailRequests).toHaveLength(1);
}, 15_000);
