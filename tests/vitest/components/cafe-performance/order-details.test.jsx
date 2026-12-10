import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, renderWithProviders, screen, waitFor, within } from "../../render";
import OrderDetailsModal from "@/components/shared/order/OrderDetailsModal";

const order = {
  order: { order_id: 123, sum_order: 100 },
  order_items: [],
  err_order: { order_desc: "Прежняя жалоба", text_win: "Прежнее решение" },
};

afterEach(cleanup);

test("CON-O01 optional confirmed evidence appears above the order and replaces only the legacy bottom complaint", () => {
  renderWithProviders(
    <OrderDetailsModal
      open
      onClose={() => {}}
      order={{ ...order, order: { ...order.order, order_id: 1001 } }}
      orderNumber="00001"
      errorContent={
        <section aria-label="Основания выбранной ошибки">Подтверждённое назначение</section>
      }
    />,
  );
  const evidence = screen.getByRole("region", { name: "Основания выбранной ошибки" });
  expect(evidence).toBeVisible();
  expect(
    evidence.compareDocumentPosition(screen.getByRole("table", { name: "Состав заказа" })) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.queryByText("История ошибки заказа")).not.toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Заказ №00001" })).toBeVisible();
});

test("CON-O02 existing order modal consumers retain the bottom complaint without an override", () => {
  renderWithProviders(
    <OrderDetailsModal
      open
      onClose={() => {}}
      order={{ ...order, order: { ...order.order, type_order_: 1, fake_dom: 1 } }}
    />,
  );
  expect(screen.getByRole("button", { name: "История ошибки заказа" })).toBeVisible();
  expect(screen.getByRole("table", { name: "Состав заказа" })).toBeVisible();
  expect(screen.getByText("Домофон работает")).toBeVisible();
});

test("CON-O04 scoped order loading/error preserve visible evidence without invented order contents and can close or retry", () => {
  const onClose = vi.fn();
  const onRetry = vi.fn();
  const props = {
    open: true,
    onClose,
    onRetry,
    order,
    collapseOrderItems: true,
    hideIntercom: true,
    errorContent: (
      <section aria-label="Основания выбранной ошибки">Подтверждённое назначение</section>
    ),
  };
  const { rerender } = renderWithProviders(
    <OrderDetailsModal
      {...props}
      loading
    />,
  );
  expect(screen.getByRole("region", { name: "Основания выбранной ошибки" })).toBeVisible();
  expect(screen.getByRole("status", { name: "Загрузка заказа" })).toBeVisible();
  expect(screen.queryByText("Позиции заказа не найдены.")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Состав заказа" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "закрыть" }));
  expect(onClose).toHaveBeenCalledOnce();
  rerender(
    <OrderDetailsModal
      {...props}
      error="Ошибка получения заказа"
    />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("Ошибка получения заказа");
  expect(screen.queryByRole("status", { name: "Загрузка заказа" })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Основания выбранной ошибки" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Повторить", exact: true }));
  expect(onRetry).toHaveBeenCalledOnce();
  rerender(
    <OrderDetailsModal
      {...props}
      order={{ ...order, order: { ...order.order, type_order_: 1, fake_dom: 1 } }}
    />,
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByText("Домофон работает")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Состав заказа", exact: true })).toBeVisible();
});

test.each([
  { name: "empty contents", items: [] },
  {
    name: "populated contents",
    items: [{ id: 1, name: "Проверяемая позиция", count: 2, price: 50 }],
  },
])(
  "CON-O03 Quality $name start closed, open with unchanged rows/totals and close independently of evidence",
  async ({ items }) => {
    renderWithProviders(
      <OrderDetailsModal
        open
        onClose={() => {}}
        order={{ ...order, order_items: items }}
        collapseOrderItems
        errorContent={
          <section aria-label="Основания выбранной ошибки">Подтверждённое назначение</section>
        }
      />,
    );
    const toggle = screen.getByRole("button", { name: "Состав заказа", exact: true });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls");
    expect(screen.queryByRole("table", { name: "Состав заказа" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Основания выбранной ошибки" })).toBeVisible();
    fireEvent.click(toggle);
    const table = await screen.findByRole("table", { name: "Состав заказа" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(toggle.getAttribute("aria-controls"))).toContainElement(table);
    expect(within(table).getByText("Итого")).toBeVisible();
    expect(within(table).getByRole("cell", { name: /100/ })).toBeVisible();
    if (items.length) {
      expect(within(table).getByText("Проверяемая позиция")).toBeVisible();
      expect(within(table).getByText("2 шт.")).toBeVisible();
    } else expect(within(table).getByText("Позиции заказа не найдены.")).toBeVisible();
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(screen.queryByRole("table", { name: "Состав заказа" })).not.toBeInTheDocument(),
    );
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("region", { name: "Основания выбранной ошибки" })).toBeVisible();
  },
);
