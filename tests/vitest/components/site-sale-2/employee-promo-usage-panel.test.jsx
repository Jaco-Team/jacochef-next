import { beforeEach, expect, test, vi } from "vitest";
import { EmployeePromoUsagePanel } from "@/components/site_sale_2/EmployeePromoUsagePanel";
import { renderWithProviders, screen, fireEvent, waitFor, within } from "../../render";

const cities = [
  { id: 1, name: "Тольятти" },
  { id: 2, name: "Самара" },
];
const appointments = [
  { id: 8, name: "Курьер" },
  { id: 1, name: "Программист" },
];
const points = [
  { id: 1, name: "Цветной 1" },
  { id: 2, name: "Молодёжная 2" },
];
const templates = [
  { config: { id: 15, promo_city: 0, promo_appointment_id: 0, is_active: 0 } },
  { config: { id: 6, promo_city: 0, promo_appointment_id: 8, is_active: 0 } },
  { scheduled_config: { id: 7, promo_city: 0, promo_appointment_id: 1, is_active: 0 } },
  { config: { id: 2, promo_city: 1, promo_appointment_id: 0 } },
];
const catalogs = { cities, appointments, points, templates };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T15:00:00+04:00"));
});

function filterControl(label) {
  return within(
    screen.getByText(label, { selector: "label", exact: true }).closest(".MuiFormControl-root"),
  ).getByRole("combobox");
}

async function select(label, value) {
  fireEvent.mouseDown(filterControl(label));
  fireEvent.click(await screen.findByRole("option", { name: value, exact: true }));
}

async function selectDay(index, day) {
  fireEvent.click(screen.getAllByRole("button", { name: /Choose date/ })[index]);
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("gridcell", { name: day, exact: true }));
  const accept = within(dialog).queryByRole("button", { name: "OK", exact: true });
  if (accept) fireEvent.click(accept);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

test("template precedes cafe and combined filters send template point and changed dates with all reset", async () => {
  const onLoad = vi.fn();
  renderWithProviders(
    <EmployeePromoUsagePanel
      {...catalogs}
      onLoad={onLoad}
    />,
  );
  await waitFor(() =>
    expect(onLoad).toHaveBeenCalledWith({
      template_id: 0,
      point_id: 0,
      date_start: "2026-12-01",
      date_end: "2026-12-02",
    }),
  );
  const controls = screen.getAllByRole("combobox");
  expect(controls[0]).toBe(filterControl("Шаблон"));
  expect(controls[1]).toBe(filterControl("Кафе выдачи"));
  await select("Шаблон", "Программист");
  await select("Кафе выдачи", "Молодёжная 2");
  await selectDay(0, "2");
  await selectDay(1, "3");
  expect(onLoad).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  expect(onLoad).toHaveBeenLastCalledWith({
    template_id: 7,
    point_id: 2,
    date_start: "2026-12-02",
    date_end: "2026-12-03",
  });
  await select("Шаблон", "Все шаблоны");
  await select("Кафе выдачи", "Все кафе");
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  expect(onLoad).toHaveBeenLastCalledWith({
    template_id: 0,
    point_id: 0,
    date_start: "2026-12-02",
    date_end: "2026-12-03",
  });
});

function row(id, name, template) {
  return {
    id,
    employee_name: name,
    employee_promo_config_id: template?.id || 999,
    template,
    promo_name: `КОД${id}`,
    point_id: 1,
    issue_date: "2026-12-02",
    is_used: false,
    orders_count: 0,
    original_amount: 0,
    discounted_amount: 0,
    discount_amount: 0,
  };
}

function assertTemplateCell(employee, name, category) {
  const cells = within(screen.getByText(employee, { exact: true }).closest("tr")).getAllByRole(
    "cell",
  );
  expect(within(cells[1]).getByText(name, { exact: true })).toBeVisible();
  if (category) expect(within(cells[1]).getByText(category, { exact: true })).toBeVisible();
  else {
    expect(within(cells[1]).queryByText("Территория", { exact: true })).not.toBeInTheDocument();
    expect(within(cells[1]).queryByText("По должности", { exact: true })).not.toBeInTheDocument();
  }
}

test("table labels issued templates and displays API filtered summary then empty response", async () => {
  const onLoad = vi.fn();
  const rows = [
    { ...row(1, "Курьер Иван", { id: 6, promo_city: 0, promo_appointment_id: 8 }), point_id: 0 },
    row(2, "Сотрудник города", { id: 2, promo_city: 1, promo_appointment_id: 0 }),
    {
      ...row(3, "Сотрудник сети", { id: 15, promo_city: 0, promo_appointment_id: 0 }),
      point_id: 999,
    },
    { ...row(4, "Старый шаблон", null), point_id: null },
  ];
  const { rerender } = renderWithProviders(
    <EmployeePromoUsagePanel
      {...catalogs}
      onLoad={onLoad}
      stats={{ summary: { issued_count: 4 }, rows }}
    />,
  );
  expect(screen.getByRole("columnheader", { name: "Шаблон", exact: true })).toBeVisible();
  assertTemplateCell("Курьер Иван", "Курьер", "По должности");
  expect(
    within(screen.getByText("Курьер Иван", { exact: true }).closest("tr")).getByRole("cell", {
      name: "Без кафе",
      exact: true,
    }),
  ).toBeVisible();
  assertTemplateCell("Сотрудник города", "Тольятти", "Территория");
  assertTemplateCell("Сотрудник сети", "Вся сеть", "Территория");
  assertTemplateCell("Старый шаблон", "Шаблон №999", null);
  expect(
    within(screen.getByText("Сотрудник сети", { exact: true }).closest("tr")).getByRole("cell", {
      name: "#999",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    within(screen.getByText("Старый шаблон", { exact: true }).closest("tr")).getAllByRole(
      "cell",
    )[4],
  ).toHaveTextContent("—");
  await select("Шаблон", "Курьер");
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  expect(onLoad).toHaveBeenLastCalledWith(expect.objectContaining({ template_id: 6 }));
  const filtered = {
    ...rows[0],
    is_used: true,
    orders_count: 2,
    original_amount: 800,
    discounted_amount: 600,
    discount_amount: 200,
  };
  rerender(
    <EmployeePromoUsagePanel
      {...catalogs}
      onLoad={onLoad}
      stats={{
        summary: {
          issued_count: 1,
          used_count: 1,
          orders_count: 2,
          original_amount: 800,
          discounted_amount: 600,
          discount_amount: 200,
        },
        rows: [filtered],
      }}
    />,
  );
  expect(screen.queryByText("Сотрудник города", { exact: true })).not.toBeInTheDocument();
  expect(screen.getByText("Записей: 1")).toBeVisible();
  for (const [label, value] of [
    ["Выписано", "1"],
    ["Исходная стоимость", "800,00 ₽"],
    ["Стоимость со скидкой", "600,00 ₽"],
    ["Размер скидки", "200,00 ₽"],
  ]) {
    expect(
      screen.getAllByText(label, { exact: true })[0].closest(".MuiPaper-root"),
    ).toHaveTextContent(value);
  }
  expect(screen.getByText(/100,0% · заказов: 2/)).toBeVisible();
  rerender(
    <EmployeePromoUsagePanel
      {...catalogs}
      onLoad={onLoad}
      stats={{
        summary: {
          issued_count: 0,
          used_count: 0,
          orders_count: 0,
          original_amount: 0,
          discounted_amount: 0,
          discount_amount: 0,
        },
        rows: [],
      }}
    />,
  );
  expect(screen.getByText("За выбранный период выдач нет")).toBeVisible();
  expect(screen.getByText("Записей: 0")).toBeVisible();
  expect(screen.queryByText("Курьер Иван", { exact: true })).not.toBeInTheDocument();
  expect(filterControl("Шаблон")).toHaveTextContent("Курьер");
});
