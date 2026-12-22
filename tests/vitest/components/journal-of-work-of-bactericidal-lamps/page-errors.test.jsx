import React from "react";
import { setImmediate } from "node:timers/promises";
import axios from "axios";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import JournalPage from "@/pages/journal_of_work_of_bactericidal_lamps";
import { act, cleanup, fireEvent, renderWithProviders, screen, within } from "../../render";
import { server } from "../../network";
import { baseUrl, bootstrap, journal, moduleTitle, points } from "./page-fixtures";

const JournalClass = JournalPage().type;
const realNow = process.hrtime.bigint.bind(process.hrtime);
// Full-page journal renders are heavy; a timed-out test keeps running and breaks the rest of the file on slow CI runners.
vi.setConfig({ testTimeout: 20_000 });
const transportFailures = ["HTTP 500", "обрыв сети"];
let requests;
let responses;
let observedFailures;
let pendingMethods;
let responseObserver;

class ObserveRenderErrors extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    observedFailures.push({ method: "render", error });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-30T12:00:00+04:00"));
  requests = [];
  responses = [];
  observedFailures = [];
  pendingMethods = new Set();

  // Observe the original promises discarded by React lifecycle/events/timers.
  // Bodies, returned promises, API responses and component state stay unchanged.
  for (const method of ["componentDidMount", "getLamps", "add", "changeLamp", "download"]) {
    const original = JournalClass.prototype[method];
    vi.spyOn(JournalClass.prototype, method).mockImplementation(function (...args) {
      const result = original.apply(this, args);
      if (result && typeof result.then === "function") {
        pendingMethods.add(result);
        result.then(
          () => pendingMethods.delete(result),
          (error) => {
            pendingMethods.delete(result);
            observedFailures.push({ method, error });
          },
        );
      }
      return result;
    });
  }

  responseObserver = axios.interceptors.response.use(
    (response) => {
      responses.push(response.config.url);
      return response;
    },
    (error) => {
      responses.push(error.config?.url);
      return Promise.reject(error);
    },
  );
  server.use(
    http.get("http://chef.test/sanctum/csrf-cookie", () => {
      document.cookie = "XSRF-TOKEN=lamps-errors-test; path=/";
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${baseUrl}/get_all`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: bootstrap() });
    }),
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: journal() });
    }),
  );
});

afterEach(async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
    await setImmediate();
  });
  cleanup();
  vi.clearAllTimers();
  axios.interceptors.response.eject(responseObserver);
  const failures = observedFailures.map(
    ({ method, error }) =>
      new Error(`Необработанная ошибка журнала в ${method}: ${error.message}`, { cause: error }),
  );
  if (pendingMethods.size)
    failures.push(new Error(`Остались незавершённые методы журнала: ${pendingMethods.size}`));
  if (failures.length)
    throw new AggregateError(failures, failures.map((error) => error.message).join("; "));
});


// new-lamp form asks to confirm an extra lamp while the cafe already has active ones
function confirmExtraLamp() {
  const extra = screen.queryByRole("checkbox", { name: /Это дополнительная лампа/ });
  if (extra && !extra.checked) fireEvent.click(extra);
}

async function requestData(request) {
  const form = new URLSearchParams(await request.text());
  const data = JSON.parse(form.get("data"));
  requests.push({ method: form.get("method"), data });
  return data;
}

async function advance(milliseconds) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

async function waitUntil(predicate, message = "Ожидаемое состояние журнала не появилось") {
  const deadline = realNow() + 3_000_000_000n;
  while (!predicate() && observedFailures.length === 0 && realNow() < deadline) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
      await setImmediate();
    });
  }
  // afterEach always fails the owning test for every captured original error.
  if (observedFailures.length) return false;
  expect(Boolean(predicate()), message).toBe(true);
  return true;
}

function renderPage() {
  return renderWithProviders(
    <ObserveRenderErrors>
      <JournalPage />
    </ObserveRenderErrors>,
  );
}

async function openPage() {
  renderPage();
  if (!(await waitUntil(() => screen.queryByRole("heading", { name: moduleTitle })))) return false;
  await advance(500);
  if (!(await waitUntil(() => screen.queryByText("Модель: ОУФ6-08")))) return false;
  await advance(1000);
  return true;
}

function failTransport(kind) {
  return kind === "HTTP 500"
    ? HttpResponse.json({ message: "Server unavailable" }, { status: 500 })
    : HttpResponse.error();
}

function respond(method, response) {
  server.use(
    http.post(`${baseUrl}/${method}`, async ({ request }) => {
      await requestData(request);
      return response();
    }),
  );
}

function errorAlert() {
  return screen.queryByRole("alert", { hidden: true });
}

async function expectManagedError() {
  if (!(await waitUntil(errorAlert, "Ошибка должна быть показана пользователю"))) return false;
  expect(errorAlert()).toHaveTextContent(/\S/);
  expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
  await advance(1000);
  expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
  return true;
}

async function openNewLamp() {
  fireEvent.click(screen.getByRole("button", { name: "Новая лампа", exact: true }));
  await advance(250);
  confirmExtraLamp();
  fireEvent.change(screen.getByRole("textbox", { name: "Порядковый номер" }), {
    target: { value: "3" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Модель", exact: true }), {
    target: { value: "Тестовая лампа" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), {
    target: { value: "8000" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
    target: { value: "Моечная" },
  });
}

async function replaceLamp() {
  fireEvent.click(screen.getByRole("cell", { name: "22:30", exact: true }));
  await advance(250);
  await confirmReplacement(0);
}

async function confirmReplacement(previousRequests) {
  fireEvent.click(screen.getByRole("button", { name: "Замена лампы", exact: true }));
  await advance(250);
  const confirmation = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  expect(confirmation).toHaveTextContent('Точно хотите ЗАМЕНИТЬ лампу "ОУФ6-08"?');
  expect(requests.filter(({ method }) => method === "changeLamp")).toHaveLength(previousRequests);
  fireEvent.click(within(confirmation).getByRole("button", { name: "ОК", exact: true }));
  await advance(250);
}

function expectEditedActivationValues() {
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("ОУФ6-08");
  expect(screen.getByLabelText("Дата начала работы", { exact: true })).toHaveValue("2026-11-11");
  expect(screen.getByLabelText("Дата окончания работы", { exact: true })).toHaveValue("2026-11-11");
  expect(
    screen
      .getAllByRole("spinbutton", { name: /Hours/ })
      .map((field) => field.getAttribute("aria-valuenow")),
  ).toEqual(["22", "23"]);
  expect(
    screen
      .getAllByRole("spinbutton", { name: /Minutes/ })
      .map((field) => field.getAttribute("aria-valuenow")),
  ).toEqual(["30", "30"]);
}

async function chooseActivationTime(index, hours) {
  fireEvent.click(screen.getAllByRole("button", { name: /Choose date/ })[index]);
  await advance(250);
  const day = screen.queryByRole("gridcell", { name: "30", exact: true });
  if (day) fireEvent.click(day);
  fireEvent.click(
    within(screen.getByRole("listbox", { name: "Select hours" })).getByRole("option", {
      name: `${hours} hours`,
      exact: true,
    }),
  );
  fireEvent.click(
    within(screen.getByRole("listbox", { name: "Select minutes" })).getByRole("option", {
      name: "0 minutes",
      exact: true,
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "OK", exact: true }));
  await advance(250);
}

function activationFields() {
  const dialog = screen.getByRole("dialog", { name: /активации/ });
  return Array.from(dialog.querySelectorAll("input, [role=spinbutton]")).map((field) => ({
    label: field.getAttribute("aria-label"),
    value: field.value ?? field.getAttribute("aria-valuenow"),
  }));
}

test.each(transportFailures)(
  "LMP-E01 начальная %s показывает ошибку без запроса журнала",
  async (kind) => {
    respond("get_all", () => failTransport(kind));
    renderPage();
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось загрузить настройки журнала");
    expect(requests.filter(({ method }) => method === "get_all")).toHaveLength(1);
    expect(requests.some(({ method }) => method === "get_lamps")).toBe(false);
  },
);

test("LMP-E02 бизнес-отказ get_all показывает текст вместо ошибки обращения к point_list", async () => {
  respond("get_all", () =>
    HttpResponse.json({ data: { st: false, text: "Нет доступа к журналу" } }),
  );
  renderPage();
  if (!(await expectManagedError())) return;
  expect(errorAlert()).toHaveTextContent("Нет доступа к журналу");
  expect(requests.some(({ method }) => method === "get_lamps")).toBe(false);
});

test("LMP-E03 пустой список кафе оставляет безопасный пустой журнал без запроса неопределённой точки", async () => {
  respond("get_all", () => HttpResponse.json({ data: { ...bootstrap(), point_list: [] } }));
  renderPage();
  if (!(await waitUntil(() => screen.queryByRole("heading", { name: moduleTitle })))) return;
  await advance(1000);
  expect(requests.some(({ method }) => method === "get_lamps")).toBe(false);
  expect(screen.queryByRole("button", { name: "Добавить активацию" })).not.toBeInTheDocument();
  expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
});

test.each([
  ["нет data", {}],
  ["нет point_list", { data: { module_info: { name: moduleTitle }, access: {} } }],
  ["нет module_info", { data: { ...bootstrap(), module_info: null } }],
])(
  "LMP-E04 некорректный bootstrap: %s — управляемая ошибка без падения компонента",
  async (_name, payload) => {
    respond("get_all", () => HttpResponse.json(payload));
    renderPage();
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось загрузить настройки журнала");
    expect(requests.some(({ method }) => method === "get_lamps")).toBe(false);
  },
);

test.each([...transportFailures, "бизнес-отказ"])(
  "LMP-E16 начальная ошибка %s позволяет повторить загрузку настроек кнопкой обновления",
  async (kind) => {
    respond("get_all", () =>
      kind === "бизнес-отказ"
        ? HttpResponse.json({ data: { st: false, text: "Нет доступа к журналу" } })
        : failTransport(kind),
    );
    renderPage();
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent(
      kind === "бизнес-отказ" ? "Нет доступа к журналу" : "Не удалось загрузить настройки журнала",
    );
    expect(requests.some(({ method }) => method === "get_lamps")).toBe(false);
    expect(screen.queryByRole("button", { name: "Скачать файл XLS" })).not.toBeInTheDocument();

    respond("get_all", () => HttpResponse.json({ data: bootstrap() }));
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    if (!(await waitUntil(() => screen.queryByRole("heading", { name: moduleTitle })))) return;
    await advance(500);
    if (!(await waitUntil(() => screen.queryByText("Модель: ОУФ6-08")))) return;
    await advance(1000);
    expect(requests.filter(({ method }) => method === "get_all")).toHaveLength(2);
    expect(requests.filter(({ method }) => method === "get_lamps")).toEqual([
      {
        method: "get_lamps",
        data: { point_id: points[0].id, date_start: "2026-11", date_end: "2026-11" },
      },
    ]);
    expect(screen.getByRole("combobox")).toHaveTextContent(points[0].name);
    expect(screen.getByRole("button", { name: "Скачать файл XLS" })).toBeVisible();
    expect(document.title).toBe(moduleTitle);
    expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
  },
);

test("LMP-E17 обновление при пустом списке кафе повторяет настройки без запроса точки 0", async () => {
  respond("get_all", () => HttpResponse.json({ data: { ...bootstrap(), point_list: [] } }));
  renderPage();
  if (!(await waitUntil(() => screen.queryByRole("heading", { name: moduleTitle })))) return;
  await advance(1000);
  fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
  if (
    !(await waitUntil(
      () =>
        requests.filter(({ method }) => method === "get_all").length === 2 &&
        pendingMethods.size === 0,
    ))
  )
    return;
  await advance(1000);
  expect(requests.filter(({ method }) => method === "get_all")).toHaveLength(2);
  expect(requests.some(({ method }) => method === "get_lamps")).toBe(false);
  expect(screen.queryByRole("button", { name: "Добавить активацию" })).not.toBeInTheDocument();
  expect(errorAlert()).not.toBeInTheDocument();
  expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
});

test.each(transportFailures)(
  "LMP-E05 %s при начальной загрузке get_lamps показывает ошибку и завершает загрузку",
  async (kind) => {
    respond("get_lamps", () => failTransport(kind));
    renderPage();
    if (!(await waitUntil(() => screen.queryByRole("heading", { name: moduleTitle })))) return;
    await advance(500);
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось загрузить журнал");
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(1);
  },
);

test.each([
  ["нет data", {}],
  ["нет массивов при st=true", { data: { st: true } }],
  ["null вместо list", { data: { st: true, list: null, active_lamp: [] } }],
  ["null вместо active_lamp", { data: { st: true, list: [], active_lamp: null } }],
])(
  "LMP-E06 некорректный get_lamps: %s — управляемая ошибка вместо падения рендера",
  async (_name, payload) => {
    if (!(await openPage())) return;
    respond("get_lamps", () => HttpResponse.json(payload));
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось загрузить журнал");
    expect(screen.queryByText("Модель: ОУФ6-08")).not.toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "2026-11-11" })).not.toBeInTheDocument();
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(2);
  },
);

test.each(transportFailures)(
  "LMP-E12 %s при смене кафе убирает прежний журнал и позволяет повторить загрузку новой точки",
  async (kind) => {
    if (!(await openPage())) return;
    respond("get_lamps", () => failTransport(kind));
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: points[1].name }));
    await advance(500);
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось загрузить журнал");
    expect(screen.getByRole("combobox")).toHaveTextContent(points[1].name);
    expect(screen.queryByText("Модель: ОУФ6-08")).not.toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "2026-11-11" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Добавить активацию" })).not.toBeInTheDocument();
    respond("get_lamps", () => HttpResponse.json({ data: journal(points[1]) }));
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    if (!(await waitUntil(() => screen.queryByText("Модель: РБ-18-Я-ФП")))) return;
    await advance(1000);
    expect(screen.getByRole("cell", { name: "2026-11-11" })).toBeVisible();
    expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
    expect(screen.queryByText("Модель: ОУФ6-08")).not.toBeInTheDocument();
    const loads = requests.filter(({ method }) => method === "get_lamps");
    expect(loads).toHaveLength(3);
    expect(loads.slice(1).map(({ data }) => data.point_id)).toEqual([
      String(points[1].id),
      String(points[1].id),
    ]);
    expect(requests.filter(({ method }) => method === "get_all")).toHaveLength(1);
  },
);

test.each(transportFailures)(
  "LMP-E13 %s при обновлении убирает старую таблицу и восстанавливает журнал после повторного запроса",
  async (kind) => {
    if (!(await openPage())) return;
    respond("get_lamps", () => failTransport(kind));
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось загрузить журнал");
    expect(screen.queryByText("Модель: ОУФ6-08")).not.toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "2026-11-11" })).not.toBeInTheDocument();
    respond("get_lamps", () => HttpResponse.json({ data: journal() }));
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    if (!(await waitUntil(() => screen.queryByText("Модель: ОУФ6-08")))) return;
    await advance(1000);
    expect(screen.getByRole("cell", { name: "2026-11-11" })).toBeVisible();
    expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
    const loads = requests.filter(({ method }) => method === "get_lamps");
    expect(loads).toHaveLength(3);
    expect(loads.map(({ data }) => data.point_id)).toEqual([
      points[0].id,
      points[0].id,
      points[0].id,
    ]);
    expect(requests.filter(({ method }) => method === "get_all")).toHaveLength(1);
  },
);

test.each(transportFailures)(
  "LMP-E07 %s при сохранении лампы показывает ошибку и оставляет заполненную форму",
  async (kind) => {
    if (!(await openPage())) return;
    respond("add_lamp", () => failTransport(kind));
    await openNewLamp();
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось сохранить лампу");
    expect(screen.getByRole("dialog", { name: "Новая лампа", exact: true })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("3");
    expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue(
      "Тестовая лампа",
    );
    expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(8000);
    expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue("Моечная");
    expect(requests.filter(({ method }) => method === "add_lamp")).toEqual([
      {
        method: "add_lamp",
        data: {
          id: "",
          number: "3",
          name: "Тестовая лампа",
          resource: "8000",
          place: "Моечная",
          point_id: points[0].id,
        },
      },
    ]);
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(1);
  },
);

test.each([
  ["new", "HTTP 500"],
  ["new", "обрыв сети"],
  ["edit", "HTTP 500"],
  ["edit", "обрыв сети"],
])(
  "LMP-E18 сохранение лампы (%s) после %s можно повторить без потери реквизитов и ID",
  async (mode, kind) => {
    if (!(await openPage())) return;
    respond("add_lamp", () => failTransport(kind));
    if (mode === "new") {
      await openNewLamp();
    } else {
      fireEvent.click(screen.getByText("Модель: ОУФ6-08"));
      await advance(250);
      fireEvent.change(screen.getByRole("textbox", { name: "Порядковый номер" }), {
        target: { value: "3" },
      });
      fireEvent.change(screen.getByRole("textbox", { name: "Модель", exact: true }), {
        target: { value: "Тестовая лампа" },
      });
      fireEvent.change(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), {
        target: { value: "9000" },
      });
      fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
        target: { value: "Моечная" },
      });
    }
    const expected = {
      id: mode === "new" ? "" : 1,
      number: "3",
      name: "Тестовая лампа",
      resource: mode === "new" ? "8000" : "9000",
      place: "Моечная",
      point_id: points[0].id,
    };
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось сохранить лампу");
    expect(
      screen.getByRole("dialog", { name: mode === "new" ? "Новая лампа" : "Редактирование лампы" }),
    ).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue(expected.number);
    expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue(expected.name);
    expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(
      Number(expected.resource),
    );
    expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue(expected.place);
    expect(requests.filter(({ method }) => method === "add_lamp")).toEqual([
      { method: "add_lamp", data: expected },
    ]);
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(1);

    respond("add_lamp", () => HttpResponse.json({ data: { st: true } }));
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    if (!(await waitUntil(() => screen.queryByText("Успешно сохранено!")))) return;
    await advance(1000);
    if (
      !(await waitUntil(
        () => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2,
      ))
    )
      return;
    expect(requests.filter(({ method }) => method === "add_lamp")).toEqual([
      { method: "add_lamp", data: expected },
      { method: "add_lamp", data: expected },
    ]);
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(2);
    expect(requests.filter(({ method }) => method === "get_all")).toHaveLength(1);
    expect(
      screen.queryByRole("dialog", { name: mode === "new" ? "Новая лампа" : "Редактирование лампы" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
  },
);

test("LMP-E08 бизнес-отказ сохранения лампы сохраняет поля и позволяет повторить запрос после исправления ответа", async () => {
  if (!(await openPage())) return;
  respond("add_lamp", () =>
    HttpResponse.json({ data: { st: false, text: "Ошибка добавления записи" } }),
  );
  await openNewLamp();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  if (!(await expectManagedError())) return;
  expect(errorAlert()).toHaveTextContent("Ошибка добавления записи");
  expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue(
    "Тестовая лампа",
  );
  respond("add_lamp", () => HttpResponse.json({ data: { st: true } }));
  fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  if (!(await waitUntil(() => screen.queryByText("Успешно сохранено!")))) return;
  await advance(1000);
  expect(requests.filter(({ method }) => method === "add_lamp")).toHaveLength(2);
  expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(2);
  expect(screen.queryByRole("textbox", { name: "Модель", exact: true })).not.toBeInTheDocument();
});

test.each(transportFailures)(
  "LMP-E09 %s при замене лампы показывает ошибку и сохраняет открытую активацию",
  async (kind) => {
    if (!(await openPage())) return;
    respond("changeLamp", () => failTransport(kind));
    await replaceLamp();
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent(/^Не удалось заменить лампу$/);
    expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
    expectEditedActivationValues();
    expect(requests.filter(({ method }) => method === "changeLamp")).toEqual([
      { method: "changeLamp", data: { lamp_id: 1, point_id: 6 } },
    ]);
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(1);
    expect(requests.some(({ method }) => method === "add_lamp_active")).toBe(false);
  },
);

test.each(transportFailures.flatMap((kind) => ["edit", "new"].map((mode) => [kind, mode])))(
  "LMP-E19 %s при замене из режима %s позволяет подтвердить повтор с той же лампой и кафе",
  async (kind, mode) => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query) => ({
        matches: query.includes("pointer: fine"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
      })),
    );
    if (!(await openPage())) return;
    respond("changeLamp", () => failTransport(kind));
    fireEvent.click(
      mode === "edit"
        ? screen.getByRole("cell", { name: "22:30", exact: true })
        : screen.getByRole("button", { name: "Добавить активацию", exact: true }),
    );
    await advance(250);
    if (mode === "new") {
      await chooseActivationTime(0, 10);
      await chooseActivationTime(1, 12);
    } else {
      expectEditedActivationValues();
    }
    expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("ОУФ6-08");
    const fields = activationFields();
    await confirmReplacement(0);
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent(/^Не удалось заменить лампу$/);
    expect(
      screen.getByRole("heading", {
        name: mode === "edit" ? "Редактирование активации" : "Добавление активации",
      }),
    ).toBeVisible();
    expect(activationFields()).toEqual(fields);
    const expected = { method: "changeLamp", data: { lamp_id: 1, point_id: 6 } };
    expect(requests.filter(({ method }) => method === "changeLamp")).toEqual([expected]);
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(1);

    respond("changeLamp", () => HttpResponse.json({ data: { st: true } }));
    await confirmReplacement(1);
    if (!(await waitUntil(() => screen.queryByText("Успешно сохранено!")))) return;
    await advance(1000);
    if (
      !(await waitUntil(
        () => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2,
      ))
    )
      return;
    expect(requests.filter(({ method }) => method === "changeLamp")).toEqual([expected, expected]);
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(2);
    expect(requests.filter(({ method }) => method === "get_all")).toHaveLength(1);
    expect(requests.some(({ method }) => method === "add_lamp_active")).toBe(false);
    expect(screen.queryByRole("dialog", { name: /активации/ })).not.toBeInTheDocument();
    expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
  },
);

test("LMP-E10 бизнес-отказ замены лампы показывает причину и не закрывает активацию", async () => {
  if (!(await openPage())) return;
  respond("changeLamp", () =>
    HttpResponse.json({ data: { st: false, text: "Замена лампы отклонена" } }),
  );
  await replaceLamp();
  if (!(await expectManagedError())) return;
  expect(errorAlert()).toHaveTextContent("Замена лампы отклонена");
  expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
  expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(1);
});

test.each(transportFailures)(
  "LMP-E11 %s при экспорте не скачивает фиктивный XLS и показывает ошибку",
  async (kind) => {
    if (!(await openPage())) return;
    respond("export_file_xls", () => failTransport(kind));
    const createObjectURL = vi.fn(() => "blob:lamps-error");
    vi.stubGlobal(
      "URL",
      class extends URL {
        static createObjectURL = createObjectURL;
      },
    );
    const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Скачать файл XLS" }));
    if (
      !(await waitUntil(
        () => responses.includes(`${baseUrl}/export_file_xls`) && pendingMethods.size === 0,
      ))
    )
      return;
    expect(download, "Сетевой отказ не должен скачивать Blob из undefined").not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось скачать журнал");
    expect(screen.getByText("Модель: ОУФ6-08")).toBeVisible();
    expect(document.querySelector("a[download]")).toBeNull();
  },
);

test.each(transportFailures)(
  "LMP-E14 %s при экспорте позволяет повторно скачать журнал без перезагрузки",
  async (kind) => {
    if (!(await openPage())) return;
    respond("export_file_xls", () => failTransport(kind));
    const createObjectURL = vi.fn(() => "blob:lamps-retry");
    vi.stubGlobal(
      "URL",
      class extends URL {
        static createObjectURL = createObjectURL;
      },
    );
    const downloads = [];
    const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      downloads.push({ href: this.getAttribute("href"), name: this.download });
    });
    fireEvent.click(screen.getByRole("button", { name: "Скачать файл XLS" }));
    if (!(await expectManagedError())) return;
    expect(errorAlert()).toHaveTextContent("Не удалось скачать журнал");
    expect(download).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();

    // MSW's XHR Blob adapter decodes bytes as text; use losslessly representable
    // bytes so this test checks our download rather than the adapter's decoding.
    const bytes = new Uint8Array([80, 75, 3, 4, 0, 127]);
    respond(
      "export_file_xls",
      () =>
        new HttpResponse(bytes, {
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Скачать файл XLS" }));
    if (!(await waitUntil(() => download.mock.calls.length === 1))) return;
    expect(createObjectURL).toHaveBeenCalledOnce();
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBe(bytes.length);
    expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual(Array.from(bytes));
    expect(downloads).toEqual([
      {
        href: "blob:lamps-retry",
        name: "Журнал учета работы бактерицидных ламп 2026-11_2026-11.xlsx",
      },
    ]);
    expect(document.querySelector("a[download]")).toBeNull();
    expect(requests.filter(({ method }) => method === "export_file_xls")).toEqual([
      {
        method: "export_file_xls",
        data: { point_id: 6, date_start: "2026-11", date_end: "2026-11" },
      },
      {
        method: "export_file_xls",
        data: { point_id: 6, date_start: "2026-11", date_end: "2026-11" },
      },
    ]);
    expect(requests.filter(({ method }) => method === "get_all")).toHaveLength(1);
    expect(screen.getByText("Модель: ОУФ6-08")).toBeVisible();
    await advance(1000);
    expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
  },
);

test("LMP-E15 пустой ответ экспорта не создаёт файл и показывает ошибку", async () => {
  if (!(await openPage())) return;
  respond("export_file_xls", () => new HttpResponse(null, { status: 200 }));
  const createObjectURL = vi.fn(() => "blob:lamps-empty");
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = createObjectURL;
    },
  );
  const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  fireEvent.click(screen.getByRole("button", { name: "Скачать файл XLS" }));
  if (!(await expectManagedError())) return;
  expect(errorAlert()).toHaveTextContent("Не удалось скачать журнал");
  expect(download).not.toHaveBeenCalled();
  expect(createObjectURL).not.toHaveBeenCalled();
  expect(document.querySelector("a[download]")).toBeNull();
});
