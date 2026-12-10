import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import JacoSelect from "@/design-system/shared/ui/JacoSelect";
import baseTheme from "@/src/theme";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import EmployeePromosPage from "@/components/site_sale_2/EmployeePromosPage";
import {
  renderWithProviders,
  screen,
  fireEvent,
  waitFor,
  within,
  cleanup,
  act,
} from "../../render";
import { server } from "../../network";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn() } }));
vi.mock("next/router", () => ({ useRouter: () => router }));

// Per-character typing is slow on CI runners; a timed-out test keeps running and breaks the next one.
vi.setConfig({ testTimeout: 20_000 });

const base = "http://chef.test/api/site_sale_2";
let requests;
let available;
let templates;
let activeConfig;
let pendingConfig;
let appointments;
let restoreScrollbarEnvironment;

function config(id, appointment = 0, city = 0) {
  return {
    id,
    promo_appointment_id: appointment,
    promo_city: city,
    is_active: 1,
    effective_date: "2026-11-23",
    promo_in_count: 2,
    promo_action: 1,
    promo_type_sale: 3,
    count_promo: 10,
    promo_type: 2,
    promo_summ: 0,
    promo_summ_to: 750,
    promo_type_order: 4,
    for_number: 1,
    time_start: "11:00",
    time_end: "19:00",
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T09:00:00+04:00"));
  router.push.mockReset();
  router.replace.mockReset();
  requests = [];
  available = true;
  activeConfig = null;
  pendingConfig = null;
  appointments = [
    { id: 33, name: "Региональный управляющий" },
    { id: 46, name: "Директор" },
    { id: 47, name: "Ревизор" },
  ];
  templates = [
    { promo_city: 1, promo_appointment_id: 0, config: config(10, 0, 1) },
    { promo_city: 0, promo_appointment_id: 33, config: config(20, 33) },
  ];
  server.use(
    http.get("http://chef.test/sanctum/csrf-cookie", () => {
      document.cookie = "XSRF-TOKEN=employee-promos; path=/";
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${base}/get_all_for_new`, () =>
      HttpResponse.json({
        data: {
          points: [],
          cities: [
            { id: 1, name: "Тольятти" },
            { id: 2, name: "Самара" },
          ],
          items: [],
          cats: [],
          promo_action_list: [
            { id: 1, name: "Скидку" },
            { id: 3, name: "Товар за цену" },
          ],
          promo_sale_list: [{ id: 1, name: 10 }],
        },
      }),
    ),
    http.post(`${base}/get_all`, () => HttpResponse.json({ data: { acces: {} } })),
    http.post(`${base}/get_employee_promo_configs`, async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      const data = JSON.parse(body.get("data"));
      requests.push({ method: "get_employee_promo_configs", data });
      return HttpResponse.json({
        data: {
          st: true,
          config: activeConfig,
          scheduled_config: pendingConfig,
          templates,
          config_history: [],
          history: [],
          appointments,
          appointment_templates_available: available,
        },
      });
    }),
    http.post(`${base}/save_employee_promo_config`, async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      requests.push({ method: "save_employee_promo_config", data: JSON.parse(body.get("data")) });
      return HttpResponse.json({ data: { st: true, text: "Изменения сохранены" } });
    }),
  );
});

async function select(label, value) {
  const control = screen.getByRole("combobox", { name: label });
  if (control.tagName === "INPUT") {
    fireEvent.click(control);
    fireEvent.change(control, { target: { value } });
  } else {
    fireEvent.mouseDown(control);
  }
  fireEvent.click(await screen.findByRole("option", { name: value, exact: true }));
}

async function openCreate() {
  renderWithProviders(<EmployeePromosPage mode="create" />);
  await screen.findByRole("combobox", { name: "Категория шаблона" });
}

test("can create appointment template when all cities are occupied; excludes an existing appointment", async () => {
  templates.push({ promo_city: 2, promo_appointment_id: 0, config: config(11, 0, 2) });
  await openCreate();
  expect(screen.getByRole("combobox", { name: "Категория шаблона" })).toHaveTextContent(
    "По должности",
  );
  expect(screen.getByRole("combobox", { name: "Должность" })).toHaveValue("Директор");
  const availabilityAlert = screen.getByRole("alert");
  expect(
    within(availabilityAlert).getByText(
      "Для всех городов шаблоны уже созданы. «Вся сеть» недоступна, пока активны городские шаблоны.",
    ),
  ).toBeVisible();
  expect(
    within(availabilityAlert).queryByText("Сохранение шаблонов по должностям пока недоступно."),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Количество активаций"), { target: { value: "3" } });
  const category = screen.getByRole("combobox", { name: "Категория шаблона" });
  fireEvent.mouseDown(category);
  const unavailableTerritory = await screen.findByRole("option", {
    name: "Территория",
    exact: true,
  });
  expect(unavailableTerritory).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByRole("option", { name: "По должности", exact: true })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
  fireEvent.click(unavailableTerritory);
  expect(screen.getByLabelText("Количество активаций")).toHaveValue("3");
  expect(category).toHaveTextContent("По должности");
  expect(requests.some((row) => row.method === "save_employee_promo_config")).toBe(false);
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Должность" }));
  expect(
    screen.queryByRole("option", { name: "Региональный управляющий" }),
  ).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("option", { name: "Ревизор" }));
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(requests.find((row) => row.method === "save_employee_promo_config")?.data).toMatchObject(
      {
        promo_appointment_id: 47,
        promo_city: 0,
        promo_point: 0,
        config_id: 0,
      },
    ),
  );
  expect(router.push).toHaveBeenCalledWith("/site_sale_2/employee_promos/appointment-47");
});

test("changing scope and appointment preserves entered form fields", async () => {
  await openCreate();
  fireEvent.change(screen.getByLabelText("Количество активаций"), { target: { value: "3" } });
  await select("Категория шаблона", "По должности");
  await select("Должность", "Ревизор");
  expect(screen.getByLabelText("Количество активаций")).toHaveValue("3");
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(requests.find((row) => row.method === "save_employee_promo_config")?.data).toMatchObject(
      {
        promo_appointment_id: 47,
        promo_city: 0,
        promo_in_count: "3",
      },
    ),
  );
});

test("before schema availability appointment save is disabled but territory remains editable", async () => {
  available = false;
  await openCreate();
  expect(screen.getByRole("button", { name: "Сохранить шаблон" })).toBeEnabled();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await select("Категория шаблона", "По должности");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Сохранить шаблон" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  expect(requests.some((row) => row.method === "save_employee_promo_config")).toBe(false);
  await select("Категория шаблона", "Территория");
  expect(screen.getByRole("button", { name: "Сохранить шаблон" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(requests.find((row) => row.method === "save_employee_promo_config")?.data).toMatchObject(
      {
        promo_appointment_id: 0,
        promo_city: 2,
      },
    ),
  );
});

test("editing appointment uses the matching scope and its saved config id", async () => {
  activeConfig = config(20, 33);
  renderWithProviders(
    <EmployeePromosPage
      initialPromoCity={0}
      initialPromoAppointment={33}
    />,
  );
  const title = await screen.findByText("Шаблон: Региональный управляющий");
  expect(within(title.parentElement).getByText("По должности", { exact: true })).toBeVisible();
  expect(requests[0].data).toEqual({ promo_city: 0, promo_appointment_id: 33 });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(requests.find((row) => row.method === "save_employee_promo_config")?.data).toMatchObject(
      {
        promo_appointment_id: 33,
        promo_city: 0,
        config_id: 20,
      },
    ),
  );
});

test("list pairs template names and categories and preserves territory and appointment routes", async () => {
  appointments.push({ id: 8, name: "Курьер" });
  templates = [
    { promo_city: 0, promo_appointment_id: 0, config: { ...config(30), is_active: 0 } },
    { promo_city: 0, promo_appointment_id: 8, config: { ...config(6, 8), is_active: 0 } },
    { promo_city: 1, promo_appointment_id: 0, config: config(10, 0, 1) },
    { promo_city: 2, promo_appointment_id: 0, config: config(11, 0, 2) },
  ];
  renderWithProviders(<EmployeePromosPage />);
  await screen.findByRole("columnheader", { name: "Шаблон", exact: true });
  for (const [name, category, route] of [
    ["Вся сеть", "Территория", "0"],
    ["Курьер", "По должности", "appointment-8"],
    ["Тольятти", "Территория", "1"],
    ["Самара", "Территория", "2"],
  ]) {
    const cell = screen.getByText(name, { exact: true }).closest("td");
    expect(within(cell).getByText(category, { exact: true })).toBeVisible();
    fireEvent.click(cell);
    expect(router.push).toHaveBeenLastCalledWith(`/site_sale_2/employee_promos/${route}`);
  }
});

test("duplicate appointment refusal keeps draft values and does not navigate", async () => {
  server.use(
    http.post(`${base}/save_employee_promo_config`, async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      requests.push({ method: "save_employee_promo_config", data: JSON.parse(body.get("data")) });
      return HttpResponse.json({
        data: { st: false, text: "Для этой должности шаблон уже существует" },
      });
    }),
  );
  await openCreate();
  await select("Категория шаблона", "По должности");
  fireEvent.change(screen.getByLabelText("Количество активаций"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await screen.findByText("Для этой должности шаблон уже существует");
  expect(screen.getByLabelText("Количество активаций")).toHaveValue("3");
  expect(screen.getByRole("combobox", { name: "Должность" })).toHaveValue("Директор");
  expect(router.push).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
});

test("editing scheduled appointment version keeps its id and effective date", async () => {
  activeConfig = config(20, 33);
  pendingConfig = { ...config(21, 33), effective_date: "2026-12-03" };
  templates[1].scheduled_config = pendingConfig;
  renderWithProviders(
    <EmployeePromosPage
      initialPromoCity={0}
      initialPromoAppointment={33}
    />,
  );
  await screen.findByText("Шаблон: Региональный управляющий");
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(requests.find((row) => row.method === "save_employee_promo_config")?.data).toMatchObject(
      {
        promo_appointment_id: 33,
        config_id: 21,
        effective_date: "2026-12-03",
      },
    ),
  );
});

test("existing legacy city template stays editable before appointment schema availability", async () => {
  available = false;
  activeConfig = config(10, 0, 1);
  templates.push({ promo_city: 2, promo_appointment_id: 0, config: config(11, 0, 2) });
  delete activeConfig.promo_appointment_id;
  renderWithProviders(<EmployeePromosPage initialPromoCity={1} />);
  const title = await screen.findByText("Шаблон: Тольятти");
  expect(within(title.parentElement).getByText("Территория", { exact: true })).toBeVisible();
  expect(screen.getByRole("button", { name: "Сохранить шаблон" })).toBeEnabled();
  expect(screen.getByLabelText("Количество активаций")).toHaveValue("2");
  expect(
    screen.queryByText("Сохранение шаблонов по должностям пока недоступно."),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(requests.find((row) => row.method === "save_employee_promo_config")?.data).toMatchObject(
      {
        promo_appointment_id: 0,
        promo_city: 1,
        config_id: 10,
        promo_in_count: 2,
        promo_summ_to: 750,
        promo_type_order: 4,
        time_start: "11:00",
        time_end: "19:00",
      },
    ),
  );
  expect(router.push).not.toHaveBeenCalled();
});

test("no free appointments keeps appointment category visible disabled and territory usable", async () => {
  templates.push(
    { promo_city: 0, promo_appointment_id: 46, config: config(21, 46) },
    { promo_city: 0, promo_appointment_id: 47, config: config(22, 47) },
  );
  await openCreate();
  expect(screen.getByRole("combobox", { name: "Категория шаблона" })).toHaveTextContent(
    "Территория",
  );
  expect(screen.getByRole("combobox", { name: "Территория нового шаблона" })).toHaveTextContent(
    "Самара",
  );
  expect(
    within(screen.getByRole("alert")).getByText(
      "Для всех доступных должностей шаблоны уже созданы.",
    ),
  ).toBeVisible();
  const category = screen.getByRole("combobox", { name: "Категория шаблона" });
  const saveButton = screen.getByRole("button", { name: "Сохранить шаблон" });
  fireEvent.mouseDown(category);
  const unavailableAppointment = await screen.findByRole("option", {
    name: "По должности",
    exact: true,
  });
  expect(unavailableAppointment).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByRole("option", { name: "Территория", exact: true })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
  fireEvent.click(unavailableAppointment);
  expect(category).toHaveTextContent("Территория");
  expect(saveButton).toBeEnabled();
  expect(requests.some((row) => row.method === "save_employee_promo_config")).toBe(false);
});

test("active network keeps territory disabled and appointment chooser usable", async () => {
  templates = [{ promo_city: 0, promo_appointment_id: 0, config: config(30) }];
  await openCreate();
  expect(screen.getByRole("combobox", { name: "Должность" })).toHaveValue(
    "Региональный управляющий",
  );
  expect(
    within(screen.getByRole("alert")).getByText(
      "Есть активный шаблон «Вся сеть», поэтому создать городской нельзя.",
    ),
  ).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Категория шаблона" })).toHaveTextContent(
    "По должности",
  );
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категория шаблона" }));
  expect(await screen.findByRole("option", { name: "Территория", exact: true })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("typing unmatched text and clearing the search never replaces selected appointment id", async () => {
  await openCreate();
  await select("Категория шаблона", "По должности");
  const input = screen.getByRole("combobox", { name: "Должность" });
  expect(input).toHaveAttribute("placeholder", "Поиск должности");
  expect(input).toHaveValue("Директор");
  const user = userEvent.setup();
  await user.click(input);
  await user.clear(input);
  await user.type(input, "Несуществующая должность");
  await screen.findByText("Должность не найдена");
  expect(screen.queryAllByRole("option")).toHaveLength(0);
  await user.clear(input);
  await user.keyboard("{Backspace}");
  expect(await screen.findByRole("option", { name: "Директор", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.queryByRole("button", { name: /Clear|Очистить/ })).not.toBeInTheDocument();
  await user.type(input, "Произвольный текст");
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(requests.find((row) => row.method === "save_employee_promo_config")?.data).toMatchObject(
      {
        promo_appointment_id: 46,
        promo_city: 0,
      },
    ),
  );
});

test("same-name appointments stay distinct by id when searching and selecting", async () => {
  appointments.push({ id: 48, name: "Ревизор" });
  await openCreate();
  await select("Категория шаблона", "По должности");
  const user = userEvent.setup();
  const input = screen.getByRole("combobox", { name: "Должность" });
  await user.click(input);
  await user.clear(input);
  await user.type(input, "ревиз");
  const matches = await screen.findAllByRole("option", { name: "Ревизор", exact: true });
  expect(matches).toHaveLength(2);
  fireEvent.click(matches[1]);
  fireEvent.click(screen.getByRole("button", { name: "Показать должности" }));
  const reopened = await screen.findAllByRole("option", { name: "Ревизор", exact: true });
  expect(reopened[0]).toHaveAttribute("aria-selected", "false");
  expect(reopened[1]).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Должность" }), { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(
      requests.find((row) => row.method === "save_employee_promo_config")?.data
        .promo_appointment_id,
    ).toBe(48),
  );
});

test("long appointment list retains catalogue entries and has bounded internal scrolling", async () => {
  appointments.push(
    ...Array.from({ length: 35 }, (_item, index) => ({
      id: index + 100,
      name: `Должность ${index + 1}`,
    })),
    { id: 200, name: "В декрете" },
  );
  await openCreate();
  await select("Категория шаблона", "По должности");
  fireEvent.click(screen.getByRole("button", { name: "Показать должности" }));
  const listbox = await screen.findByRole("listbox");
  const style = getComputedStyle(listbox);
  expect(style.maxHeight).toBe("min(320px, calc(100dvh - 160px))");
  expect(style.overflowY).toBe("auto");
  expect(screen.getAllByRole("option")).toHaveLength(38);
  expect(screen.getByRole("option", { name: "В декрете", exact: true })).toBeInTheDocument();
});

test("empty appointment catalogue keeps appointment category disabled and territory usable", async () => {
  appointments = [];
  await openCreate();
  expect(within(screen.getByRole("alert")).getByText("Список должностей пуст.")).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Территория нового шаблона" })).toHaveTextContent(
    "Самара",
  );
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категория шаблона" }));
  expect(screen.getByRole("option", { name: "По должности", exact: true })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("appointment search supports ArrowDown Enter and Escape without changing selection to query text", async () => {
  await openCreate();
  await select("Категория шаблона", "По должности");
  const user = userEvent.setup();
  const input = screen.getByRole("combobox", { name: "Должность" });
  await user.click(input);
  await user.clear(input);
  await user.type(input, "Ревизор");
  await screen.findByRole("option", { name: "Ревизор", exact: true });
  await user.keyboard("{ArrowDown}{Enter}");
  expect(input).toHaveValue("Ревизор");
  expect(input).toHaveAttribute("aria-expanded", "false");
  await user.clear(input);
  await user.type(input, "Нет совпадений");
  await screen.findByText("Должность не найдена");
  await user.keyboard("{Escape}");
  expect(input).toHaveAttribute("aria-expanded", "false");
  await user.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
  await waitFor(() =>
    expect(
      requests.find((row) => row.method === "save_employee_promo_config")?.data
        .promo_appointment_id,
    ).toBe(47),
  );
});

test("territory restriction stays visible while unavailable appointment saving remains blocked", async () => {
  available = false;
  templates.push({ promo_city: 2, promo_appointment_id: 0, config: config(11, 0, 2) });
  await openCreate();
  const alerts = screen.getAllByRole("alert");
  expect(alerts).toHaveLength(1);
  expect(
    within(alerts[0]).getByText(
      "Для всех городов шаблоны уже созданы. «Вся сеть» недоступна, пока активны городские шаблоны.",
    ),
  ).toBeVisible();
  expect(alerts[0]).toHaveTextContent(
    /^Для всех городов шаблоны уже созданы\. «Вся сеть» недоступна, пока активны городские шаблоны\.$/,
  );
  expect(screen.getByRole("button", { name: "Сохранить шаблон" })).toBeDisabled();
  expect(requests.some((row) => row.method === "save_employee_promo_config")).toBe(false);
});

test("occupied inactive territories show occupancy without claiming active blockers", async () => {
  templates = [0, 1, 2].map((city) => ({
    promo_city: city,
    promo_appointment_id: 0,
    config: { ...config(30 + city, 0, city), is_active: 0 },
  }));
  await openCreate();
  expect(screen.getByRole("combobox", { name: "Категория шаблона" })).toHaveTextContent(
    "По должности",
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    /^В категории шаблона «Территория» все доступные шаблоны уже созданы\.$/,
  );
  expect(screen.getByRole("button", { name: "Сохранить шаблон" })).toBeEnabled();
});

test("existing inactive network and active cities show occupied category before activation rules", async () => {
  templates.push(
    { promo_city: 0, promo_appointment_id: 0, config: { ...config(30), is_active: 0 } },
    { promo_city: 2, promo_appointment_id: 0, config: config(11, 0, 2) },
  );
  await openCreate();
  expect(screen.getByRole("combobox", { name: "Категория шаблона" })).toHaveTextContent(
    "По должности",
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    /^В категории шаблона «Территория» все доступные шаблоны уже созданы\.$/,
  );
  expect(screen.getByRole("button", { name: "Сохранить шаблон" })).toBeEnabled();
});

test("category and appointment arrows retain equal intended inset while closed and open", async () => {
  await openCreate();
  await select("Категория шаблона", "По должности");
  const category = screen.getByRole("combobox", { name: "Категория шаблона" });
  const categoryIcon = category.closest(".MuiInputBase-root").querySelector(".MuiSelect-icon");
  const input = screen.getByRole("combobox", { name: "Должность" });
  const appointmentRoot = input.closest(".MuiAutocomplete-root");
  const adornment = appointmentRoot.querySelector(".MuiAutocomplete-endAdornment");
  const indicator = appointmentRoot.querySelector(".MuiAutocomplete-popupIndicator");
  const field = input.closest(".MuiOutlinedInput-root");
  expect(getComputedStyle(categoryIcon).right).toBe("12px");
  expect(getComputedStyle(adornment).right).toBe("12px");
  expect(getComputedStyle(indicator).marginRight).toBe("0px");
  expect(getComputedStyle(field).height).toBe("44px");
  fireEvent.click(screen.getByRole("button", { name: "Показать должности" }));
  await screen.findByRole("listbox");
  expect(getComputedStyle(adornment).right).toBe("12px");
  expect(getComputedStyle(indicator).marginRight).toBe("0px");
  expect(getComputedStyle(field).height).toBe("44px");
});

afterEach(() => {
  cleanup();
  restoreScrollbarEnvironment?.();
  restoreScrollbarEnvironment = undefined;
});

function emulateDocumentScrollbar() {
  const originalStyle = document.body.style.cssText;
  const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
  const clientWidth = vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(980);
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 });
  document.body.style.overflow = "auto";
  document.body.style.paddingRight = "7px";
  restoreScrollbarEnvironment = () => {
    clientWidth.mockRestore();
    if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
    else delete window.innerWidth;
    document.body.style.cssText = originalStyle;
  };
  return () => {
    expect(document.body.style.overflow).toBe("auto");
    expect(document.body.style.paddingRight).toBe("7px");
  };
}

test("local category menu preserves existing body overflow and padding on open select and close", async () => {
  const expectBodyStable = emulateDocumentScrollbar();
  await openCreate();
  expectBodyStable();
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категория шаблона" }));
  await screen.findByRole("listbox");
  expectBodyStable();
  fireEvent.click(screen.getByRole("option", { name: "По должности", exact: true }));
  await screen.findByRole("combobox", { name: "Должность" });
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  expectBodyStable();
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категория шаблона" }));
  fireEvent.keyDown(await screen.findByRole("listbox"), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  expectBodyStable();
  expect(requests.some((row) => row.method === "save_employee_promo_config")).toBe(false);
});

test("ordinary promo benefit select inside the module preserves body styles while changing value", async () => {
  const expectBodyStable = emulateDocumentScrollbar();
  await openCreate();
  const benefit = within(
    screen.getByText("Промокод даёт", { selector: "label" }).closest(".MuiFormControl-root"),
  ).getByRole("combobox");
  fireEvent.mouseDown(benefit);
  await screen.findByRole("option", { name: "Товар за цену", exact: true });
  expectBodyStable();
  fireEvent.click(screen.getByRole("option", { name: "Товар за цену", exact: true }));
  await waitFor(() => expect(benefit).toHaveTextContent("Товар за цену"));
  expectBodyStable();
  expect(requests.some((row) => row.method === "save_employee_promo_config")).toBe(false);
});

test("parent theme stays intact and a select outside the module keeps normal scroll locking", async () => {
  const expectBodyStable = emulateDocumentScrollbar();
  const parentTheme = createTheme(baseTheme, {
    components: {
      MuiMenu: {
        defaultProps: { transitionDuration: 0 },
      },
    },
  });
  const originalTheme = JSON.stringify(parentTheme);
  renderWithProviders(
    <ThemeProvider theme={parentTheme}>
      <EmployeePromosPage mode="create" />
      <JacoSelect
        label="Внешний выбор"
        value="1"
        options={[{ id: "1", name: "Обычный пункт" }]}
        allowNone={false}
      />
    </ThemeProvider>,
  );
  await screen.findByRole("combobox", { name: "Категория шаблона" });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Категория шаблона" }));
  await screen.findByRole("listbox");
  expectBodyStable();
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  expectBodyStable();
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Внешний выбор" }));
  await screen.findByRole("option", { name: "Обычный пункт", exact: true });
  expect(document.body.style.overflow).toBe("hidden");
  expect(document.body.style.paddingRight).toBe("27px");
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  await waitFor(expectBodyStable);
  expect(JSON.stringify(parentTheme)).toBe(originalTheme);
  expect(parentTheme.components.MuiMenu.defaultProps.disableScrollLock).toBeUndefined();
});

test("statistics receives template catalogues and sends selected template through actual page API client", async () => {
  appointments.push({ id: 1, name: "Программист" });
  templates.push({ promo_city: 0, promo_appointment_id: 1, config: config(7, 1) });
  server.use(
    http.post(`${base}/get_employee_promo_stats`, async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      const data = JSON.parse(body.get("data"));
      requests.push({ method: "get_employee_promo_stats", data });
      return HttpResponse.json({
        data: {
          st: true,
          summary: {
            issued_count: 1,
            used_count: 0,
            orders_count: 0,
            original_amount: 0,
            discounted_amount: 0,
            discount_amount: 0,
          },
          rows: [
            {
              id: 100,
              employee_name: "Сотрудник для статистики",
              employee_promo_config_id: 7,
              template: { id: 7, promo_city: 0, promo_appointment_id: 1 },
              promo_name: "СТАТ100",
              point_id: 0,
              issue_date: "2026-12-02",
            },
          ],
        },
      });
    }),
  );
  renderWithProviders(<EmployeePromosPage />);
  await screen.findByRole("columnheader", { name: "Шаблон", exact: true });
  fireEvent.click(screen.getByRole("tab", { name: "Статистика", exact: true }));
  const templateLabel = await screen.findByText("Шаблон", { selector: "label", exact: true });
  const templateControl = within(templateLabel.closest(".MuiFormControl-root")).getByRole(
    "combobox",
  );
  await waitFor(() =>
    expect(requests.find((entry) => entry.method === "get_employee_promo_stats")?.data).toEqual({
      template_id: 0,
      point_id: 0,
      date_start: "2026-12-01",
      date_end: "2026-12-02",
    }),
  );
  fireEvent.mouseDown(templateControl);
  fireEvent.click(await screen.findByRole("option", { name: "Программист", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  await waitFor(() =>
    expect(
      requests.filter((entry) => entry.method === "get_employee_promo_stats").at(-1)?.data,
    ).toEqual({ template_id: 7, point_id: 0, date_start: "2026-12-01", date_end: "2026-12-02" }),
  );
  const employeeRow = (await screen.findByText("Сотрудник для статистики")).closest("tr");
  const templateCell = within(employeeRow).getAllByRole("cell")[1];
  expect(within(templateCell).getByText("Программист", { exact: true })).toBeVisible();
  expect(within(templateCell).getByText("По должности", { exact: true })).toBeVisible();
});

test.each([
  {
    scope: "appointment",
    appointment: 33,
    configId: 20,
    title: "Региональный управляющий",
    schemaAvailable: true,
  },
  {
    scope: "legacy network",
    appointment: 0,
    configId: 30,
    title: "Вся сеть",
    schemaAvailable: false,
  },
])(
  "$scope edit keeps draft after refusal and reloads the same saved scope after retry",
  async ({ appointment, configId, title, schemaAvailable }) => {
    available = schemaAvailable;
    activeConfig = config(configId, appointment);
    if (!appointment) delete activeConfig.promo_appointment_id;
    templates = [{ promo_city: 0, promo_appointment_id: appointment, config: activeConfig }];
    let saveAttempts = 0;
    server.use(
      http.post(`${base}/save_employee_promo_config`, async ({ request }) => {
        const body = new URLSearchParams(await request.text());
        requests.push({ method: "save_employee_promo_config", data: JSON.parse(body.get("data")) });
        saveAttempts += 1;
        if (saveAttempts === 1) {
          return HttpResponse.json({
            data: { st: false, text_err: "Сохранение временно недоступно" },
          });
        }
        activeConfig = { ...activeConfig, promo_in_count: 4 };
        return HttpResponse.json({ data: { st: true, text: "Изменения сохранены" } });
      }),
    );
    renderWithProviders(
      <EmployeePromosPage
        initialPromoCity={0}
        initialPromoAppointment={appointment}
      />,
    );
    await screen.findByText(`Шаблон: ${title}`);
    fireEvent.change(screen.getByLabelText("Количество активаций"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
    await screen.findByText("Сохранение временно недоступно");
    expect(screen.getByLabelText("Количество активаций")).toHaveValue("3");
    expect(requests.filter((entry) => entry.method === "get_employee_promo_configs")).toHaveLength(
      1,
    );
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();

    expect(saveAttempts).toBe(1);
    // The existing form keeps its click guard for 300ms after save completion.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить шаблон" }));
    await waitFor(() => expect(screen.getByLabelText("Количество активаций")).toHaveValue("4"));
    const saves = requests.filter((entry) => entry.method === "save_employee_promo_config");
    expect(saves).toHaveLength(2);
    for (const { data } of saves) {
      expect(data).toMatchObject({
        config_id: configId,
        promo_appointment_id: appointment,
        promo_city: 0,
        promo_point: 0,
        promo_where: 1,
        promo_in_count: "3",
      });
    }
    const loads = requests.filter((entry) => entry.method === "get_employee_promo_configs");
    expect(loads).toHaveLength(2);
    expect(loads[1].data).toEqual({ promo_city: 0, promo_appointment_id: appointment });
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  },
);

test("statistics refusal retains loaded rows and selected template until a successful retry", async () => {
  appointments.push({ id: 1, name: "Программист" });
  templates.push({ promo_city: 0, promo_appointment_id: 1, config: config(7, 1) });
  let statsAttempts = 0;
  server.use(
    http.post(`${base}/get_employee_promo_stats`, async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      requests.push({ method: "get_employee_promo_stats", data: JSON.parse(body.get("data")) });
      statsAttempts += 1;
      if (statsAttempts === 2) {
        return HttpResponse.json({
          data: { st: false, text_err: "Статистика временно недоступна" },
        });
      }
      return HttpResponse.json({
        data: {
          st: true,
          summary: {
            issued_count: statsAttempts === 1 ? 12 : 1,
            used_count: 1,
            orders_count: 1,
            original_amount: 570,
            discounted_amount: 513,
            discount_amount: 57,
          },
          rows: [
            {
              id: 100,
              employee_name: statsAttempts === 1 ? "Прежний результат" : "Результат после повтора",
              employee_promo_config_id: 7,
              template: { id: 7, promo_city: 0, promo_appointment_id: 1 },
              promo_name: "СТАТ100",
              point_id: 0,
              issue_date: "2026-12-02",
              is_used: true,
              orders_count: 1,
              original_amount: 570,
              discounted_amount: 513,
              discount_amount: 57,
            },
          ],
        },
      });
    }),
  );
  renderWithProviders(<EmployeePromosPage />);
  await screen.findByRole("columnheader", { name: "Шаблон", exact: true });
  fireEvent.click(screen.getByRole("tab", { name: "Статистика", exact: true }));
  await screen.findByText("Прежний результат", { exact: true });
  const templateControl = within(
    screen.getByText("Шаблон", { selector: "label", exact: true }).closest(".MuiFormControl-root"),
  ).getByRole("combobox");
  fireEvent.mouseDown(templateControl);
  fireEvent.click(await screen.findByRole("option", { name: "Программист", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  await screen.findByText("Статистика временно недоступна");
  expect(screen.getByText("Прежний результат", { exact: true })).toBeVisible();
  expect(
    within(screen.getByText("Выписано", { exact: true }).closest(".MuiPaper-root")).getByText(
      "12",
      { exact: true },
    ),
  ).toBeVisible();
  expect(templateControl).toHaveTextContent("Программист");

  fireEvent.click(screen.getByRole("button", { name: "Показать", exact: true }));
  await screen.findByText("Результат после повтора", { exact: true });
  expect(screen.queryByText("Прежний результат", { exact: true })).not.toBeInTheDocument();
  expect(
    within(screen.getByText("Выписано", { exact: true }).closest(".MuiPaper-root")).getByText("1", {
      exact: true,
    }),
  ).toBeVisible();
  expect(templateControl).toHaveTextContent("Программист");
  const loads = requests.filter((entry) => entry.method === "get_employee_promo_stats");
  expect(loads).toHaveLength(3);
  for (const entry of loads.slice(1)) {
    expect(entry.data).toEqual({
      template_id: 7,
      point_id: 0,
      date_start: "2026-12-01",
      date_end: "2026-12-02",
    });
  }
});
