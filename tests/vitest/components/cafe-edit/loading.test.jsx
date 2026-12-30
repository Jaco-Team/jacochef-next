import { setImmediate } from "node:timers/promises";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import axios from "axios";
import { act, renderWithProviders, screen, cleanup, fireEvent } from "../../render";
import { server } from "../../network";
import CafeEdit from "@/components/cafe_edit/CafeEdit";
import useCafeEditStore from "@/components/cafe_edit/useCafeEditStore";
import useCafeEditModalsStore from "@/components/cafe_edit/useCafeEditModalsStore";
import { bootstrap, cafeDetails, deferred, points } from "./loading-fixtures";

const realNow = process.hrtime.bigint.bind(process.hrtime);
const baseUrl = "http://chef.test/api/cafe_edit";
let requests;
let responses;
let responseObserver;
let scheduledErrors;

// Observe rejected async timer callbacks instead of losing them as runner-level
// unhandled rejections. Every observed error still fails the owning test below.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T12:00:00+04:00"));
  const schedule = globalThis.setTimeout;
  scheduledErrors = [];
  vi.spyOn(globalThis, "setTimeout").mockImplementation((callback, delay, ...args) =>
    schedule(() => {
      try {
        const result = callback(...args);
        if (result && typeof result.then === "function") {
          result.catch((error) => scheduledErrors.push(error));
        }
      } catch (error) {
        scheduledErrors.push(error);
      }
    }, delay),
  );
  requests = [];
  responses = [];
  responseObserver = axios.interceptors.response.use((response) => {
    if (response.config.url === `${baseUrl}/get_one`) responses.push(response.data);
    return response;
  });
  server.use(
    http.get("http://chef.test/sanctum/csrf-cookie", () => {
      document.cookie = "XSRF-TOKEN=cafe-loading-test; path=/";
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${baseUrl}/get_all`, () => HttpResponse.json({ data: bootstrap() })),
    http.post(`${baseUrl}/get_one`, async ({ request }) => {
      const data = await requestData(request);
      return HttpResponse.json({
        data: cafeDetails(points.find((point) => point.id === data.point_id)),
      });
    }),
  );
});

afterEach(() => {
  cleanup();
  axios.interceptors.response.eject(responseObserver);
  vi.clearAllTimers();
  assertScheduledWork();
});

function assertScheduledWork() {
  const error = scheduledErrors.shift();
  if (error) {
    throw new Error(`Отложенная загрузка кафе завершилась ошибкой: ${error.message}`, {
      cause: error,
    });
  }
}

async function requestData(request) {
  const form = new URLSearchParams(await request.text());
  const data = JSON.parse(form.get("data"));
  requests.push({ module: form.get("module"), method: form.get("method"), data });
  return data;
}
async function advance(milliseconds) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}
async function settleUntil(predicate, message = "API response was not applied") {
  const deadline = realNow() + 2_000_000_000n;
  while (!predicate() && realNow() < deadline) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
      await setImmediate();
    });
  }
  expect(Boolean(predicate()), message).toBe(true);
}
async function openCafe() {
  renderWithProviders(<CafeEdit />);
  await settleUntil(() => useCafeEditStore.getState().points.length > 0);
  await advance(200);
  await settleUntil(() => useCafeEditStore.getState().point_info?.id === points[0].id);
}
async function chooseCafe(point) {
  const input = screen.getByRole("combobox", { name: "Кафе" });
  fireEvent.mouseDown(input);
  fireEvent.click(screen.getByRole("option", { name: point.name }));
  await advance(100);
}
function expectNoSuccess() {
  expect(screen.queryByText("Данные успешно сохранены!")).not.toBeInTheDocument();
}
function showError() {
  return screen.queryByRole("alert");
}

test("CAF-01 loads the first cafe through the real API client and renders its details", async () => {
  const bootstrapCalls = [];
  server.use(
    http.post(`${baseUrl}/get_all`, async ({ request }) => {
      const form = new URLSearchParams(await request.text());
      bootstrapCalls.push({
        module: form.get("module"),
        method: form.get("method"),
        data: JSON.parse(form.get("data")),
      });
      return HttpResponse.json({ data: bootstrap() });
    }),
  );
  await openCafe();
  expect(bootstrapCalls).toEqual([{ module: "cafe_edit", method: "get_all", data: {} }]);
  expect(requests).toEqual([
    { module: "cafe_edit", method: "get_one", data: { point_id: 11, city_id: 101 } },
  ]);
  expect(screen.getByRole("heading", { name: "Управление кафе" })).toBeVisible();
  expect(document.title).toBe("Управление кафе");
  expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Север");
  expect(screen.getByRole("textbox", { name: "Адрес", exact: true })).toHaveValue("Адрес 11");
  expect(screen.getByRole("textbox", { name: "Организация", exact: true })).toHaveValue(
    "Организация 11",
  );
  await advance(1000);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expectNoSuccess();
});

test("CAF-02 choosing another cafe replaces its displayed details, zones, cash registers and histories", async () => {
  await openCafe();
  await advance(1000);
  await chooseCafe(points[1]);
  await settleUntil(() => useCafeEditStore.getState().point_info?.id === 22);
  expect(requests.at(-1)).toEqual({
    module: "cafe_edit",
    method: "get_one",
    data: { point_id: 22, city_id: 202 },
  });
  expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Центр");
  expect(screen.getByRole("textbox", { name: "Адрес", exact: true })).toHaveValue("Адрес 22");
  expect(screen.getByRole("textbox", { name: "Организация", exact: true })).toHaveValue(
    "Организация 22",
  );
  const state = useCafeEditStore.getState();
  expect(state.point_info.manager_id).toEqual({ id: 1022, name: "Управляющий 22" });
  expect(state.zone).toEqual([{ id: 22, is_active: 1 }]);
  expect(state.kkt_info_active).toEqual([{ id: 22, fn: "ФН 22" }]);
  expect(state.point_zone_hist).toEqual([{ id: 22 }]);
  expect(state.kkt_info_hist).toEqual([{ id: 22 }]);
  expect(useCafeEditModalsStore.getState().reason_list).toEqual([{ id: 22, name: "Причина 22" }]);
  await advance(1000);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});

test("CAF-01 keeps the visible loader while the first cafe request is pending", async () => {
  const response = deferred();
  server.use(
    http.post(`${baseUrl}/get_one`, async ({ request }) => {
      await requestData(request);
      await response.promise;
      return HttpResponse.json({ data: cafeDetails() });
    }),
  );
  renderWithProviders(<CafeEdit />);
  await settleUntil(() => useCafeEditStore.getState().points.length > 0);
  await advance(200);
  await settleUntil(() => requests.length === 1);
  try {
    expect(screen.getByRole("progressbar")).toBeVisible();
    await advance(1000);
    expect(
      screen.queryByRole("progressbar"),
      "Loader disappeared before get_one finished",
    ).toBeVisible();
  } finally {
    response.resolve();
    await settleUntil(() => useCafeEditStore.getState().point_info?.id === 11);
  }
  await advance(1000);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});

test("CAF-04 accepts valid empty supplementary lists without keeping previous cafe data", async () => {
  await openCafe();
  server.use(
    http.post(`${baseUrl}/get_one`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({
        data: cafeDetails(points[1], {
          zone: [],
          other_zones: [],
          kkt_info_active: [],
          kkt_info_none_active: [],
          point_rate_hist: [],
          point_zone_hist: [],
          kkt_info_hist: [],
          reason_list: [],
        }),
      });
    }),
  );
  await chooseCafe(points[1]);
  await settleUntil(() => useCafeEditStore.getState().point_info?.id === 22);
  expect(screen.getByRole("textbox", { name: "Адрес", exact: true })).toHaveValue("Адрес 22");
  const state = useCafeEditStore.getState();
  for (const key of [
    "zone",
    "other_zones",
    "kkt_info_active",
    "kkt_info_none_active",
    "point_rate_hist",
    "point_zone_hist",
    "kkt_info_hist",
  ]) {
    expect(state[key], key).toEqual([]);
  }
  expect(useCafeEditModalsStore.getState().reason_list).toEqual([]);
});

for (const failure of ["HTTP 500", "network error"]) {
  const fail = () =>
    failure === "HTTP 500"
      ? HttpResponse.json({ message: "Server unavailable" }, { status: 500 })
      : HttpResponse.error();
  test(`CAF-05 initial ${failure} shows an error and ends loading without fetching a cafe`, async () => {
    server.use(http.post(`${baseUrl}/get_all`, fail));
    renderWithProviders(<CafeEdit />);
    await settleUntil(showError, "Initial error alert was not shown");
    expect(screen.getByRole("alert")).toHaveTextContent("Ошибка получения данных");
    await advance(1000);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(requests).toEqual([]);
    expectNoSuccess();
  });
  test(`CAF-05 cafe-details ${failure} shows an error and ends loading`, async () => {
    server.use(
      http.post(`${baseUrl}/get_one`, async ({ request }) => {
        await requestData(request);
        return fail();
      }),
    );
    renderWithProviders(<CafeEdit />);
    await settleUntil(() => useCafeEditStore.getState().points.length > 0);
    await advance(200);
    await settleUntil(showError, "Cafe-details error alert was not shown");
    expect(screen.getByRole("alert")).toHaveTextContent("Не удалось получить данные");
    await advance(1000);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expectNoSuccess();
  });
}

test("CAF-05 after a failed selection a later cafe can load successfully", async () => {
  await openCafe();
  server.use(
    http.post(`${baseUrl}/get_one`, async ({ request }) => {
      const data = await requestData(request);
      return data.point_id === 22
        ? HttpResponse.json({ message: "Server unavailable" }, { status: 500 })
        : HttpResponse.json({
            data: cafeDetails(points.find((point) => point.id === data.point_id)),
          });
    }),
  );
  await chooseCafe(points[1]);
  await settleUntil(showError);
  expect(screen.getByRole("alert")).toHaveTextContent("Не удалось получить данные");
  await chooseCafe(points[2]);
  await settleUntil(() => useCafeEditStore.getState().point_info?.id === 33);
  expect(screen.getByRole("textbox", { name: "Адрес", exact: true })).toHaveValue("Адрес 33");
  expect(requests.at(-1).data).toEqual({ point_id: 33, city_id: 303 });
  await advance(1000);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expectNoSuccess();
});

function holdNextDetails(data) {
  const pending = deferred();
  server.use(
    http.post(
      `${baseUrl}/get_one`,
      async ({ request }) => {
        await requestData(request);
        await pending.promise;
        return HttpResponse.json({ data });
      },
      { once: true },
    ),
  );
  return async () => {
    pending.resolve();
    await settleUntil(() => responses.length === requests.length);
  };
}

test.each([
  ["response", cafeDetails(points[1])],
  ["failure", null],
])(
  "CAF-03 a late %s from the previous cafe cannot replace the currently selected cafe",
  async (_result, data) => {
    await openCafe();
    const release = holdNextDetails(data);
    try {
      await chooseCafe(points[1]);
      await settleUntil(() => requests.some((item) => item.data.point_id === 22));
      await chooseCafe(points[2]);
      await settleUntil(() => useCafeEditStore.getState().point_info?.id === 33);
      await advance(1000);
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    } finally {
      await release();
    }
    expect(responses).toHaveLength(3);
    expect(showError()).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Юг");
    expect(
      screen.getByRole("textbox", { name: "Адрес", exact: true }),
      "Поздний ответ предыдущего кафе заменил реквизиты выбранного кафе",
    ).toHaveValue("Адрес 33");
    const state = useCafeEditStore.getState();
    expect(state.point_info.id).toBe(33);
    expect(state.point_info_copy.addr).toBe("Адрес 33");
    expect(state.point_info.manager_id).toEqual({ id: 1033, name: "Управляющий 33" });
    expect(state.zone).toEqual([{ id: 33, is_active: 1 }]);
    expect(state.kkt_info_active).toEqual([{ id: 33, fn: "ФН 33" }]);
    expect(state.point_rate_hist).toEqual([{ id: 33 }]);
    expect(state.point_zone_hist).toEqual([{ id: 33 }]);
    expect(state.kkt_info_hist).toEqual([{ id: 33 }]);
    expect(useCafeEditModalsStore.getState().reason_list).toEqual([{ id: 33, name: "Причина 33" }]);
  },
);

test("CAF-03 returning to the first cafe keeps its newer details when the original request finishes last", async () => {
  const older = cafeDetails(points[0]);
  older.point_info.addr = "Прежний адрес 11";
  const release = holdNextDetails(older);
  try {
    renderWithProviders(<CafeEdit />);
    await settleUntil(() => useCafeEditStore.getState().points.length > 0);
    await advance(200);
    await settleUntil(() => requests.length === 1);
    await chooseCafe(points[1]);
    await settleUntil(() => useCafeEditStore.getState().point_info?.id === 22);
    await chooseCafe(points[0]);
    await settleUntil(() => useCafeEditStore.getState().point_info?.addr === "Адрес 11");
  } finally {
    await release();
  }
  expect(requests.map(({ data }) => data.point_id)).toEqual([11, 22, 11]);
  expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Север");
  expect(screen.getByRole("textbox", { name: "Адрес", exact: true })).toHaveValue("Адрес 11");
  expect(useCafeEditStore.getState().point_info_copy.addr).toBe("Адрес 11");
});

test("CAF-03 a response during the switch delay cannot repopulate the previous cafe", async () => {
  await openCafe();
  const release = holdNextDetails(cafeDetails(points[1]));
  try {
    await chooseCafe(points[1]);
    await settleUntil(() => requests.at(-1)?.data.point_id === 22);
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Кафе" }));
    fireEvent.click(screen.getByRole("option", { name: "Кафе Юг" }));
  } finally {
    await release();
  }
  expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Юг");
  expect(useCafeEditStore.getState().point_info?.id).not.toBe(22);
  expect(useCafeEditModalsStore.getState().reason_list).not.toContainEqual({
    id: 22,
    name: "Причина 22",
  });
  await advance(100);
  await settleUntil(() => useCafeEditStore.getState().point_info?.id === 33);
  expect(screen.getByRole("textbox", { name: "Адрес", exact: true })).toHaveValue("Адрес 33");
});

test("CAF-04 an empty cafe list leaves a safe empty state without requesting an undefined cafe", async () => {
  const data = bootstrap({ points: [] });
  data.acces.organization_point_edit = 1;
  server.use(http.post(`${baseUrl}/get_all`, () => HttpResponse.json({ data })));
  renderWithProviders(<CafeEdit />);
  await settleUntil(() => useCafeEditStore.getState().module_name === "Управление кафе");
  await advance(1000);
  assertScheduledWork();
  expect(requests).toEqual([]);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: "Адрес", exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: "Организация" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Сохранить изменения" })).not.toBeInTheDocument();
  expect(screen.queryByText("Данные успешно сохранены!")).not.toBeInTheDocument();
  expect(screen.getByText("Нет доступных кафе")).toBeVisible();
  await advance(5000);
  expect(screen.getByText("Нет доступных кафе")).toBeVisible();
  expect(requests).toEqual([]);
});

test("CAF-04 waiting for a nonempty cafe list does not show a false empty state", async () => {
  const pending = deferred();
  let requested = false;
  server.use(
    http.post(`${baseUrl}/get_all`, async () => {
      requested = true;
      await pending.promise;
      return HttpResponse.json({ data: bootstrap() });
    }),
  );
  renderWithProviders(<CafeEdit />);
  try {
    expect(screen.queryByText("Нет доступных кафе")).not.toBeInTheDocument();
    await settleUntil(() => requested);
    await advance(1000);
    expect(screen.queryByText("Нет доступных кафе")).not.toBeInTheDocument();
    expect(requests).toEqual([]);
  } finally {
    pending.resolve();
    await settleUntil(() => useCafeEditStore.getState().points.length > 0);
  }
  await advance(200);
  await settleUntil(() => useCafeEditStore.getState().point_info?.id === 11);
  expect(requests.map(({ data }) => data)).toEqual([{ point_id: 11, city_id: 101 }]);
  expect(screen.getByRole("textbox", { name: "Адрес", exact: true })).toHaveValue("Адрес 11");
  expect(screen.queryByText("Нет доступных кафе")).not.toBeInTheDocument();
});

test("CAF-04 reopening with an empty list clears the previous selection and its details", async () => {
  await openCafe();
  await advance(1000);
  cleanup();
  server.use(
    http.post(`${baseUrl}/get_all`, () => HttpResponse.json({ data: bootstrap({ points: [] }) })),
  );
  renderWithProviders(<CafeEdit />);
  await settleUntil(() => useCafeEditStore.getState().points.length === 0);
  await advance(1000);
  assertScheduledWork();
  expect(requests).toHaveLength(1);
  expect(screen.getByText("Нет доступных кафе")).toBeVisible();
  expect(screen.queryByDisplayValue("Кафе Север")).not.toBeInTheDocument();
  expect(screen.queryByDisplayValue("Адрес 11")).not.toBeInTheDocument();
  const state = useCafeEditStore.getState();
  expect(state.point?.id).toBeUndefined();
  expect(state.point_info).toBeNull();
  expect(state.point_info_copy).toBeNull();
  expect(useCafeEditModalsStore.getState().reason_list).toEqual([]);
});

test.each([
  ["malformed", {}],
  ["business-refused", { st: false, text: "Данные кафе недоступны" }],
  [
    "business-refused with details",
    cafeDetails(points[0], { st: false, text: "Данные кафе недоступны" }),
  ],
  ["missing upr_list", cafeDetails(points[0], { upr_list: undefined })],
  ["mismatched cafe ID", cafeDetails(points[1])],
  ["missing kkt_info_active", cafeDetails(points[0], { kkt_info_active: undefined })],
  ["missing point_zone_hist", cafeDetails(points[0], { point_zone_hist: undefined })],
])(
  "CAF-05 %s cafe details show a managed error rather than crashing delayed loading",
  async (_name, data) => {
    const initial = bootstrap();
    initial.acces.organization_point_edit = 1;
    server.use(http.post(`${baseUrl}/get_all`, () => HttpResponse.json({ data: initial })));
    server.use(
      http.post(
        `${baseUrl}/get_one`,
        async ({ request }) => {
          await requestData(request);
          return HttpResponse.json({ data });
        },
        { once: true },
      ),
    );
    renderWithProviders(<CafeEdit />);
    await settleUntil(() => useCafeEditStore.getState().points.length > 0);
    await advance(200);
    await settleUntil(
      () => scheduledErrors.length > 0 || showError() || useCafeEditStore.getState().point_info,
    );
    assertScheduledWork();
    expect(
      screen.queryByRole("alert"),
      "Malformed response must produce a visible error alert",
    ).toHaveTextContent("Не удалось получить данные");
    await advance(1000);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Адрес", exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Сохранить изменения" })).not.toBeInTheDocument();
    expect(useCafeEditStore.getState().point_info).toBeNull();
    expect(useCafeEditModalsStore.getState().reason_list).toEqual([]);
    expectNoSuccess();

    await chooseCafe(points[1]);
    await settleUntil(() => useCafeEditStore.getState().point_info?.id === 22);
    await advance(1000);
    expect(requests.map((item) => item.data)).toEqual([
      { point_id: 11, city_id: 101 },
      { point_id: 22, city_id: 202 },
    ]);
    expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Центр");
    expect(screen.getByRole("textbox", { name: "Адрес", exact: true })).toHaveValue("Адрес 22");
    expect(screen.getByRole("button", { name: "Сохранить изменения" })).toBeEnabled();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expectNoSuccess();
  },
);

test("CAF-02 a failed cafe selection must not display the previous cafe details as the new cafe", async () => {
  const data = bootstrap();
  data.acces.organization_point_edit = 1;
  server.use(http.post(`${baseUrl}/get_all`, () => HttpResponse.json({ data })));
  await openCafe();
  await advance(1000);
  const address = { name: "Адрес", exact: true };
  const save = { name: "Сохранить изменения" };
  expect(screen.getByRole("textbox", address)).toHaveValue("Адрес 11");
  expect(screen.getByRole("textbox", address)).toBeEnabled();
  expect(screen.getByRole("button", save)).toBeEnabled();

  server.use(
    http.post(
      `${baseUrl}/get_one`,
      async ({ request }) => {
        await requestData(request);
        return HttpResponse.json({ message: "Server unavailable" }, { status: 500 });
      },
      { once: true },
    ),
  );
  await chooseCafe(points[1]);
  await settleUntil(showError);
  expect(screen.getByRole("alert")).toHaveTextContent("Не удалось получить данные");
  await advance(1000);
  expect(requests.at(-1).data).toEqual({ point_id: 22, city_id: 202 });
  expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Центр");
  expect(
    screen.queryByDisplayValue("Адрес 11"),
    "Old cafe details remain under a different cafe selection",
  ).not.toBeInTheDocument();
  expect(screen.queryByDisplayValue("Организация 11")).not.toBeInTheDocument();
  const unavailableAddress = screen.queryByRole("textbox", address);
  if (unavailableAddress)
    expect(unavailableAddress.disabled || unavailableAddress.readOnly).toBe(true);
  const unavailableSave = screen.queryByRole("button", save);
  if (unavailableSave) expect(unavailableSave).toBeDisabled();
  expectNoSuccess();

  await chooseCafe(points[2]);
  await settleUntil(() => useCafeEditStore.getState().point_info?.id === 33);
  await advance(1000);
  expect(requests.at(-1).data).toEqual({ point_id: 33, city_id: 303 });
  expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Юг");
  expect(screen.getByRole("textbox", { name: "Организация" })).toHaveValue("Организация 33");
  const newAddress = screen.getByRole("textbox", address);
  expect(newAddress).toHaveValue("Адрес 33");
  expect(newAddress).toBeEnabled();
  fireEvent.change(newAddress, { target: { value: "Новый адрес 33" } });
  expect(useCafeEditStore.getState().point_info).toMatchObject({ id: 33, addr: "Новый адрес 33" });
  expect(screen.getByRole("button", save)).toBeEnabled();
  expectNoSuccess();
});

test("CAF-02 previous details stay cleared while the selected cafe is loading and after a network error", async () => {
  await openCafe();
  await advance(1000);
  const pending = deferred();
  server.use(
    http.post(`${baseUrl}/get_one`, async ({ request }) => {
      await requestData(request);
      await pending.promise;
      return HttpResponse.error();
    }),
  );
  const expectCleared = () => {
    expect(screen.getByRole("combobox", { name: "Кафе" })).toHaveValue("Кафе Центр");
    expect(screen.queryByDisplayValue("Адрес 11")).not.toBeInTheDocument();
    const state = useCafeEditStore.getState();
    expect(state.point_info ?? {}).toEqual({});
    expect(state.point_info_copy ?? {}).toEqual({});
    for (const key of [
      "upr_list",
      "zone",
      "other_zones",
      "kkt_info_active",
      "kkt_info_none_active",
      "kkt_info_hist",
      "point_info_hist",
      "point_rate_hist",
      "point_pay_hist",
      "point_zone_hist",
      "point_sett_hist",
      "point_sett_driver_hist",
    ]) {
      expect(state[key], key).toEqual([]);
    }
    expect(useCafeEditModalsStore.getState().reason_list).toEqual([]);
  };
  try {
    await chooseCafe(points[1]);
    await settleUntil(() => requests.at(-1)?.data.point_id === 22);
    expect(showError()).not.toBeInTheDocument();
    expectCleared();
  } finally {
    pending.resolve();
    if (requests.length > 1) await settleUntil(showError);
  }
  expect(screen.getByRole("alert")).toHaveTextContent("Не удалось получить данные");
  await advance(1000);
  expectCleared();
  expectNoSuccess();
});
