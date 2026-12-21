import { setImmediate } from "node:timers/promises";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import axios from "axios";
import JournalPage, { getServerSideProps } from "@/pages/journal_of_work_of_bactericidal_lamps";
import { act, cleanup, fireEvent, renderWithProviders, screen, within } from "../../render";
import { server } from "../../network";
import {
  baseUrl,
  bootstrap,
  deferred,
  journal,
  moduleName,
  moduleTitle,
  points,
} from "./page-fixtures";

const realNow = process.hrtime.bigint.bind(process.hrtime);
// Full-page journal renders are heavy; a timed-out test keeps running and breaks the rest of the file on slow CI runners.
vi.setConfig({ testTimeout: 20_000 });
let requests;
let responses;
let observer;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-30T12:00:00+04:00"));
  requests = [];
  responses = [];
  observer = axios.interceptors.response.use(
    (response) => {
      if (response.config.url?.startsWith(baseUrl)) responses.push(response.config.url);
      return response;
    },
    (error) => {
      if (error.config?.url?.startsWith(baseUrl)) responses.push(error.config.url);
      return Promise.reject(error);
    },
  );
  server.use(
    http.get("http://chef.test/sanctum/csrf-cookie", () => {
      document.cookie = "XSRF-TOKEN=lamps-page-test; path=/";
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${baseUrl}/get_all`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: bootstrap() });
    }),
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      const data = await requestData(request);
      return HttpResponse.json({
        data: journal(points.find((point) => String(point.id) === String(data.point_id))),
      });
    }),
    http.post(`${baseUrl}/add_lamp_active`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: true } });
    }),
  );
});

afterEach(() => {
  cleanup();
  axios.interceptors.response.eject(observer);
  vi.clearAllTimers();
});


// new-lamp form asks to confirm an extra lamp while the cafe already has active ones
function confirmExtraLamp() {
  const extra = screen.queryByRole("checkbox", { name: /Это дополнительная лампа/ });
  if (extra && !extra.checked) fireEvent.click(extra);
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

async function settleUntil(predicate, message = "Ответ журнала не применён") {
  const deadline = realNow() + 3_000_000_000n;
  while (!predicate() && realNow() < deadline) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
      await setImmediate();
    });
  }
  expect(Boolean(predicate()), message).toBe(true);
}

async function openPage() {
  renderWithProviders(<JournalPage />);
  await settleUntil(() => screen.queryByRole("heading", { name: moduleTitle }));
  await advance(500);
  await settleUntil(() => screen.queryByText("Модель: ОУФ6-08"));
  await advance(1000);
}

async function selectPoint(point) {
  fireEvent.mouseDown(screen.getByRole("combobox"));
  fireEvent.click(screen.getByRole("option", { name: point.name }));
  await advance(500);
}

async function openActivation() {
  fireEvent.click(screen.getByRole("cell", { name: "22:30", exact: true }));
  await advance(250);
  expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
}

async function confirmSave() {
  await confirmAction("Сохранить");
}

async function confirmAction(action) {
  fireEvent.click(screen.getByRole("button", { name: action, exact: true }));
  await advance(250);
  const dialog = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  fireEvent.click(within(dialog).getByRole("button", { name: "ОК", exact: true }));
  await advance(250);
}

function modelName(point) {
  return point.id === points[0].id ? "Модель: ОУФ6-08" : "Модель: РБ-18-Я-ФП";
}

function fillNewLamp() {
  fireEvent.change(screen.getByRole("textbox", { name: "Порядковый номер" }), {
    target: { value: "2" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Модель", exact: true }), {
    target: { value: "ОБН-05 Я ФП" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), {
    target: { value: "8000" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
    target: { value: "зона моечной" },
  });
}

async function selectMonth(index, month) {
  fireEvent.click(screen.getAllByRole("button", { name: /Choose date/ })[index]);
  await advance(250);
  fireEvent.click(screen.getByRole("radio", { name: month, exact: true }));
  await advance(0);
  const year = screen.queryByRole("radio", { name: "2026", exact: true });
  if (year) fireEvent.click(year);
  const accept = screen.queryByRole("button", { name: "OK", exact: true });
  if (accept) fireEvent.click(accept);
  await advance(300);
}

async function openLampForm(mode, point = points[1]) {
  fireEvent.click(
    mode === "new"
      ? screen.getByRole("button", { name: "Новая лампа", exact: true })
      : screen.getByText(modelName(point)),
  );
  await advance(250);
  if (mode === "new") confirmExtraLamp();
}

function twoLampJournal(emptySecond = false) {
  const data = journal();
  const second = journal(points[1]);
  data.list.push(second.list[0]);
  data.active_lamp[0].lamps.push(
    emptySecond
      ? {
          id: "",
          lamp_id: "",
          date: "",
          time_start: "",
          time_end: "",
          diff: "",
        }
      : {
          ...second.active_lamp[0].lamps[0],
          time_start: "2026-11-11 10:00",
          time_end: "2026-11-11 22:00",
          only_time_start: "10:00",
          only_time_end: "22:00",
          active_sec: 43200,
          diff: "12:00",
        },
  );
  return data;
}

function desktopPickers() {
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
}

async function chooseNewActivationTime(index, hours) {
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

test("LMP-P01 загружает первое кафе, месяц, активации и итог через настоящий API-клиент", async () => {
  await openPage();
  expect(requests).toEqual([
    { module: moduleName, method: "get_all", data: {} },
    {
      module: moduleName,
      method: "get_lamps",
      data: { point_id: 6, date_start: "2026-11", date_end: "2026-11" },
    },
  ]);
  expect(document.title).toBe(moduleTitle);
  expect(screen.getByRole("combobox")).toHaveTextContent(points[0].name);
  const row = screen.getByRole("cell", { name: "2026-11-11" }).closest("tr");
  expect(within(row).getByRole("cell", { name: "22:30" })).toBeVisible();
  expect(within(row).getByRole("cell", { name: "23:30" })).toBeVisible();
  expect(within(row).getByRole("cell", { name: "1:00" })).toBeVisible();
  expect(within(row).getByRole("cell", { name: "Менеджер смены" })).toBeVisible();
  const summary = screen.getByRole("cell", { name: "Отработано часов" }).closest("tr");
  expect(within(summary).getByRole("cell", { name: "1:00" })).toBeVisible();
  expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
});

test("LMP-P02 смена кафе запрашивает и показывает журнал выбранной точки", async () => {
  await openPage();
  await selectPoint(points[1]);
  await settleUntil(() => screen.queryByText(modelName(points[1])));
  expect(requests.at(-1)).toEqual({
    module: moduleName,
    method: "get_lamps",
    data: { point_id: "16", date_start: "2026-11", date_end: "2026-11" },
  });
  expect(screen.queryByText(modelName(points[0]))).not.toBeInTheDocument();
  expect(screen.getByRole("combobox")).toHaveTextContent(points[1].name);
});

test("LMP-P03 обновление журнала использует текущие кафе и месяцы без повторного bootstrap", async () => {
  await openPage();
  fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
  await settleUntil(
    () => requests.filter((request) => request.method === "get_lamps").length === 2,
  );
  expect(requests.at(-1).data).toEqual({ point_id: 6, date_start: "2026-11", date_end: "2026-11" });
  expect(requests.filter((request) => request.method === "get_all")).toHaveLength(1);
});

test("LMP-P04 валидный пустой журнал удаляет строки и лампы предыдущего ответа", async () => {
  await openPage();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: true, list: [], active_lamp: [] } });
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
  await settleUntil(() => !screen.queryByText(modelName(points[0])));
  expect(screen.queryByRole("cell", { name: "2026-11-11" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Добавить активацию" })).not.toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "Отработано часов" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Новая лампа" })).toBeEnabled();
});

test("LMP-P05 бизнес-ошибка обновления видна, а следующий успешный запрос восстанавливает журнал", async () => {
  await openPage();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: false, text: "Необходимо указать все даты" } });
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
  await settleUntil(() => screen.queryByRole("alert"));
  expect(screen.getByRole("alert")).toHaveTextContent("Необходимо указать все даты");
  expect(screen.queryByText(modelName(points[0]))).not.toBeInTheDocument();
  expect(screen.queryByRole("cell", { name: "2026-11-11" })).not.toBeInTheDocument();
  await advance(1000);
  expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: journal(points[0], { active_lamp: [] }) });
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
  await settleUntil(() => screen.queryByText(modelName(points[0])));
  expect(screen.queryByRole("cell", { name: "2026-11-11" })).not.toBeInTheDocument();
  expect(screen.getByText(modelName(points[0]))).toBeVisible();
});

test("LMP-P06 индикатор остаётся видимым, пока первая загрузка журнала не завершена", async () => {
  const gate = deferred();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      await gate.promise;
      return HttpResponse.json({ data: journal() });
    }),
  );
  let visibilityFailure;
  try {
    renderWithProviders(<JournalPage />);
    await settleUntil(() => screen.queryByRole("heading", { name: moduleTitle }));
    await advance(500);
    await settleUntil(() => requests.some((request) => request.method === "get_lamps"));
    await advance(1000);
    expect(screen.getByRole("button", { name: "Новая лампа" })).toBeDisabled();
    try {
      expect(
        screen.queryByRole("progressbar"),
        "Индикатор исчез до завершения get_lamps",
      ).toBeVisible();
    } catch (error) {
      visibilityFailure = error;
    }
  } finally {
    gate.resolve();
    await settleUntil(() => screen.queryByText(modelName(points[0])));
  }
  if (visibilityFailure) throw visibilityFailure;
});

test("LMP-P07 поздний ответ предыдущего кафе не заменяет журнал выбранного кафе", async () => {
  await openPage();
  const gate = deferred();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      const data = await requestData(request);
      if (String(data.point_id) === "16") await gate.promise;
      return HttpResponse.json({
        data: journal(points.find((point) => String(point.id) === String(data.point_id))),
      });
    }),
  );
  try {
    await selectPoint(points[1]);
    await settleUntil(() => requests.at(-1)?.data.point_id === "16");
    await selectPoint(points[0]);
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
  } finally {
    gate.resolve();
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 3);
  }
  await advance(0);
  expect(screen.getByRole("combobox")).toHaveTextContent(points[0].name);
  expect(
    screen.queryByText(modelName(points[1])),
    "Применился запоздалый журнал предыдущего кафе",
  ).not.toBeInTheDocument();
  expect(screen.getByText(modelName(points[0]))).toBeVisible();
});

function raceJournal(point, name, date) {
  const data = journal(point);
  data.list[0].name = name;
  data.active_lamp[0].date = date;
  data.active_lamp[0].manager = name;
  return data;
}

function raceResponse(outcome, data) {
  if (outcome === "HTTP 500") return new HttpResponse(null, { status: 500 });
  if (outcome === "обрыв сети") return HttpResponse.error();
  if (outcome === "бизнес-ошибка")
    return HttpResponse.json({ data: { st: false, text: "Устаревшая ошибка кафе" } });
  return HttpResponse.json({ data });
}

async function journalResponses(count) {
  await settleUntil(
    () => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === count,
  );
  await advance(0);
}

function expectLatestJournal() {
  expect(screen.getByText("Модель: Последний журнал")).toBeVisible();
  expect(screen.getByRole("cell", { name: "2026-11-22" })).toBeVisible();
  expect(screen.getByRole("cell", { name: "Последний журнал", exact: true })).toBeVisible();
  expect(screen.queryByText("Модель: Устаревший журнал")).not.toBeInTheDocument();
  expect(screen.queryByRole("cell", { name: "2026-11-21" })).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
}

test.each(
  ["успех", "бизнес-ошибка", "HTTP 500", "обрыв сети"].flatMap((outcome) =>
    ["раньше", "позже"].map((order) => [outcome, order]),
  ),
)(
  "LMP-P31 устаревший ответ кафе (%s, %s текущего) не меняет журнал, ошибку или индикатор",
  async (outcome, order) => {
    await openPage();
    const old = deferred();
    const latest = deferred();
    server.use(
      http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
        const data = await requestData(request);
        const previous = String(data.point_id) === "16";
        await (previous ? old : latest).promise;
        return previous
          ? raceResponse(outcome, raceJournal(points[1], "Устаревший журнал", "2026-11-21"))
          : HttpResponse.json({ data: raceJournal(points[0], "Последний журнал", "2026-11-22") });
      }),
    );
    try {
      await selectPoint(points[1]);
      await settleUntil(() => requests.at(-1)?.data.point_id === "16");
      await selectPoint(points[0]);
      await settleUntil(
        () => requests.filter((request) => request.method === "get_lamps").length === 3,
      );
      if (order === "раньше") {
        old.resolve();
        await journalResponses(2);
        await advance(1000);
        expect(screen.getByRole("progressbar")).toBeVisible();
        expect(screen.queryByText(modelName(points[0]))).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Новая лампа" })).toBeDisabled();
        expect(screen.queryByText("Модель: Устаревший журнал")).not.toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        latest.resolve();
        await journalResponses(3);
      } else {
        latest.resolve();
        await journalResponses(2);
        await advance(1000);
        expectLatestJournal();
        expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
        old.resolve();
        await journalResponses(3);
      }
      await advance(1000);
      expectLatestJournal();
      expect(screen.getByRole("combobox")).toHaveTextContent(points[0].name);
      expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
    } finally {
      old.resolve();
      latest.resolve();
      await journalResponses(3);
    }
  },
);

test.each(
  ["успех", "бизнес-ошибка"].flatMap((outcome) =>
    ["раньше", "позже"].map((order) => [outcome, order]),
  ),
)(
  "LMP-P32 два обновления одного кафе: старый %s приходит %s последнего",
  async (outcome, order) => {
    await openPage();
    const old = deferred();
    const latest = deferred();
    let calls = 0;
    server.use(
      http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
        await requestData(request);
        const previous = calls++ === 0;
        await (previous ? old : latest).promise;
        return previous
          ? raceResponse(outcome, raceJournal(points[0], "Устаревший журнал", "2026-11-21"))
          : HttpResponse.json({ data: raceJournal(points[0], "Последний журнал", "2026-11-22") });
      }),
    );
    try {
      fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
      await settleUntil(() => calls === 1);
      fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
      await settleUntil(() => calls === 2);
      (order === "раньше" ? old : latest).resolve();
      await journalResponses(2);
      await advance(1000);
      if (order === "раньше") {
        expect(screen.getByRole("progressbar")).toBeVisible();
        expect(screen.getByText(modelName(points[0]))).toBeVisible();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      } else {
        expectLatestJournal();
        expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
      }
      (order === "раньше" ? latest : old).resolve();
      await journalResponses(3);
      await advance(1000);
      expectLatestJournal();
      expect(
        requests.filter((request) => request.method === "get_lamps").map((request) => request.data),
      ).toEqual(
        Array.from({ length: 3 }, () => ({
          point_id: 6,
          date_start: "2026-11",
          date_end: "2026-11",
        })),
      );
    } finally {
      old.resolve();
      latest.resolve();
      await journalResponses(3);
    }
  },
);

test.each(["успех", "бизнес-ошибка"])(
  "LMP-P33 смена кафе отклоняет старый %s ещё до отложенного запроса новой точки",
  async (outcome) => {
    await openPage();
    const old = deferred();
    server.use(
      http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
        const data = await requestData(request);
        if (String(data.point_id) === "6") {
          await old.promise;
          return raceResponse(outcome, raceJournal(points[0], "Устаревший журнал", "2026-11-21"));
        }
        return HttpResponse.json({
          data: raceJournal(points[1], "Последний журнал", "2026-11-22"),
        });
      }),
    );
    try {
      fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
      await settleUntil(
        () => requests.filter((request) => request.method === "get_lamps").length === 2,
      );
      fireEvent.mouseDown(screen.getByRole("combobox"));
      fireEvent.click(screen.getByRole("option", { name: points[1].name }));
      old.resolve();
      await journalResponses(2);
      expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(2);
      expect(screen.getByRole("combobox")).toHaveTextContent(points[1].name);
      expect(screen.queryByText(modelName(points[0]))).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Заменить" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Изменить" })).not.toBeInTheDocument();
      expect(screen.queryByRole("cell", { name: "22:30" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Новая лампа" })).toBeDisabled();
      expect(screen.queryByText("Модель: Устаревший журнал")).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await advance(500);
      await journalResponses(3);
      expectLatestJournal();
    } finally {
      old.resolve();
      await journalResponses(3);
    }
  },
);

test("LMP-P34 только последнее обновление выбранного периода применяет ответ", async () => {
  await openPage();
  const old = deferred();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      const data = await requestData(request);
      if (data.date_start === "2026-11") {
        await old.promise;
        return HttpResponse.json({
          data: raceJournal(points[0], "Устаревший журнал", "2026-11-21"),
        });
      }
      return HttpResponse.json({ data: raceJournal(points[0], "Последний журнал", "2026-11-22") });
    }),
  );
  try {
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    await settleUntil(
      () => requests.filter((request) => request.method === "get_lamps").length === 2,
    );
    await selectMonth(0, "октябрь");
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    await journalResponses(2);
    expect(requests.at(-1).data).toEqual({
      point_id: 6,
      date_start: "2026-10",
      date_end: "2026-11",
    });
    expectLatestJournal();
  } finally {
    old.resolve();
    await journalResponses(3);
  }
  expectLatestJournal();
});

test("LMP-P35 выбор чернового месяца без обновления не отменяет уже запрошенный журнал", async () => {
  await openPage();
  const gate = deferred();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      await gate.promise;
      return HttpResponse.json({ data: raceJournal(points[0], "Последний журнал", "2026-11-22") });
    }),
  );
  try {
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    await settleUntil(
      () => requests.filter((request) => request.method === "get_lamps").length === 2,
    );
    await selectMonth(0, "октябрь");
    expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(2);
    expect(requests.at(-1).data).toEqual({
      point_id: 6,
      date_start: "2026-11",
      date_end: "2026-11",
    });
  } finally {
    gate.resolve();
    await journalResponses(2);
  }
  expectLatestJournal();
  await advance(1000);
  expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
  expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(2);
});

test.each(["успех", "бизнес-ошибка"])(
  "LMP-P36 последний отказ очищает журнал, игнорирует старый %s и допускает повтор",
  async (outcome) => {
    await openPage();
    const old = deferred();
    let calls = 0;
    server.use(
      http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
        await requestData(request);
        const call = calls++;
        if (call === 0) {
          await old.promise;
          return raceResponse(outcome, raceJournal(points[0], "Устаревший журнал", "2026-11-21"));
        }
        if (call === 1)
          return HttpResponse.json({ data: { st: false, text: "Ошибка последнего запроса" } });
        return HttpResponse.json({
          data: raceJournal(points[0], "Последний журнал", "2026-11-22"),
        });
      }),
    );
    try {
      fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
      await settleUntil(() => calls === 1);
      fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
      await journalResponses(2);
      expect(screen.getByRole("alert")).toHaveTextContent("Ошибка последнего запроса");
      expect(screen.queryByText(modelName(points[0]))).not.toBeInTheDocument();
      expect(screen.queryByRole("cell", { name: "2026-11-11" })).not.toBeInTheDocument();
      await advance(1000);
      expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
    } finally {
      old.resolve();
      await journalResponses(3);
    }
    expect(screen.getByRole("alert")).toHaveTextContent("Ошибка последнего запроса");
    expect(screen.queryByText("Модель: Устаревший журнал")).not.toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "2026-11-21" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Добавить активацию" })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Close" }));
    await advance(250);
    fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
    await journalResponses(4);
    expectLatestJournal();
    expect(requests.filter((request) => request.method === "get_all")).toHaveLength(1);
  },
);

async function interactWithClock(action) {
  let result;
  const pending = action().then(
    () => {
      result = { ok: true };
    },
    (error) => {
      result = { ok: false, error };
    },
  );
  await settleUntil(
    () => result !== undefined,
    "Не завершилось пользовательское действие с подменёнными таймерами",
  );
  await pending;
  if (!result.ok) throw result.error;
}

test("LMP-P37 смена кафе клавиатурой при активном Backdrop сохраняет последний журнал", async () => {
  await openPage();
  const old = deferred();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      const data = await requestData(request);
      if (String(data.point_id) === "16") {
        await old.promise;
        return HttpResponse.json({
          data: raceJournal(points[1], "Устаревший журнал", "2026-11-21"),
        });
      }
      return HttpResponse.json({ data: raceJournal(points[0], "Последний журнал", "2026-11-22") });
    }),
  );
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  try {
    await interactWithClock(() => user.click(screen.getByRole("combobox")));
    await interactWithClock(() => user.keyboard("{End}{Enter}"));
    await advance(500);
    await settleUntil(() => requests.at(-1)?.data.point_id === "16");
    expect(screen.getByRole("progressbar")).toBeVisible();
    expect(screen.getByRole("combobox")).toHaveFocus();
    await interactWithClock(() => user.keyboard("{ArrowDown}{Home}{Enter}"));
    await advance(500);
    await journalResponses(2);
    expect(screen.getByRole("combobox")).toHaveTextContent(points[0].name);
    expectLatestJournal();
  } finally {
    old.resolve();
    await journalResponses(3);
  }
  expectLatestJournal();
});

test("LMP-P08 после отказа смены кафе не показывает прежний журнал как данные новой точки", async () => {
  await openPage();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: false, text: "Не удалось загрузить журнал" } });
    }),
  );
  await selectPoint(points[1]);
  await settleUntil(() => screen.queryByRole("alert"));
  expect(screen.getByRole("alert")).toHaveTextContent("Не удалось загрузить журнал");
  expect(screen.getByRole("combobox")).toHaveTextContent(points[1].name);
  expect(screen.getByRole("button", { name: "Новая лампа" })).toBeDisabled();
  expect(
    screen.queryByText(modelName(points[0])),
    "Остались лампы предыдущего кафе",
  ).not.toBeInTheDocument();
  expect(screen.queryByRole("cell", { name: "2026-11-11" })).not.toBeInTheDocument();
});

test.each([
  ["нет права", {}],
  ["только view", { export_excel_view: 1 }],
  ["только edit", { export_excel_edit: 1 }],
])("LMP-P09 XLS недоступен, если %s вместо export_excel_access", async (_name, access) => {
  server.use(
    http.post(`${baseUrl}/get_all`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: bootstrap(access) });
    }),
  );
  await openPage();
  expect(screen.queryByRole("button", { name: "Скачать файл XLS" })).not.toBeInTheDocument();
  expect(requests.some((request) => request.method === "export_file_xls")).toBe(false);
});

test("LMP-P10 XLS запрашивается для выбранного кафе и скачивается с именем периода", async () => {
  const bytes = new Uint8Array([80, 75, 3, 4]);
  server.use(
    http.post(`${baseUrl}/export_file_xls`, async ({ request }) => {
      await requestData(request);
      return new HttpResponse(bytes, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      });
    }),
  );
  const createObjectURL = vi.fn(() => "blob:lamps-export");
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = createObjectURL;
    },
  );
  let download;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
    download = { href: this.getAttribute("href"), name: this.download };
  });
  await openPage();
  await selectPoint(points[1]);
  await settleUntil(() => screen.queryByText(modelName(points[1])));
  fireEvent.click(screen.getByRole("button", { name: "Скачать файл XLS" }));
  await settleUntil(() => download);
  expect(requests.at(-1)).toEqual({
    module: moduleName,
    method: "export_file_xls",
    data: { point_id: "16", date_start: "2026-11", date_end: "2026-11" },
  });
  expect(createObjectURL).toHaveBeenCalledOnce();
  expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob);
  expect(createObjectURL.mock.calls[0][0].size).toBe(bytes.length);
  expect(download).toEqual({
    href: "blob:lamps-export",
    name: "Журнал учета работы бактерицидных ламп 2026-11_2026-11.xlsx",
  });
  expect(document.querySelector("a[download]")).toBeNull();
});

test("LMP-P11 сохранение активации передаёт её ID, ID лампы и выбранное кафе, затем обновляет журнал", async () => {
  await openPage();
  await selectPoint(points[1]);
  await settleUntil(() => screen.queryByText(modelName(points[1])));
  await advance(1000);
  await openActivation();
  await confirmSave();
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  expect(screen.getByRole("alert", { hidden: true })).toHaveTextContent("Успешно сохранено!");
  expect(screen.getByText("Успешно сохранено!")).toBeVisible();
  expect(requests.find((request) => request.method === "add_lamp_active")).toEqual({
    module: moduleName,
    method: "add_lamp_active",
    data: {
      id: 258,
      lamp_id: 21,
      time_start: "2026-11-11 22:30",
      time_end: "2026-11-11 23:30",
      point_id: "16",
    },
  });
  await advance(1000);
  await settleUntil(
    () => requests.filter((request) => request.method === "get_lamps").length === 3,
  );
  expect(
    screen.queryByRole("heading", { name: "Редактирование активации" }),
  ).not.toBeInTheDocument();
});

test("LMP-P12 отказ сервера для старой даты виден, форма и введённые значения сохраняются", async () => {
  await openPage();
  server.use(
    http.post(`${baseUrl}/add_lamp_active`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: false, text: "Эту дату уже нельзя редактировать" } });
    }),
  );
  await openActivation();
  await confirmSave();
  await settleUntil(() => screen.queryByText("Эту дату уже нельзя редактировать"));
  expect(screen.getByRole("alert", { hidden: true })).toHaveTextContent(
    "Эту дату уже нельзя редактировать",
  );
  expect(screen.getByText("Эту дату уже нельзя редактировать")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
  expect(screen.getByLabelText("Дата начала работы", { exact: true })).toHaveValue("2026-11-11");
  expect(screen.getByLabelText("Дата окончания работы", { exact: true })).toHaveValue("2026-11-11");
  expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
  expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(1);
});

test.each(["HTTP 500", "обрыв сети"])(
  "LMP-P13 %s при сохранении активации показывает ошибку без закрытия формы",
  async (failure) => {
    await openPage();
    server.use(
      http.post(`${baseUrl}/add_lamp_active`, async ({ request }) => {
        await requestData(request);
        return failure === "HTTP 500"
          ? HttpResponse.json({ message: "Server unavailable" }, { status: 500 })
          : HttpResponse.error();
      }),
    );
    await openActivation();
    await confirmSave();
    await settleUntil(() => screen.queryByText("Не удалось сохранить активацию"));
    expect(screen.getByRole("alert", { hidden: true })).toHaveTextContent(
      "Не удалось сохранить активацию",
    );
    expect(screen.getByText("Не удалось сохранить активацию")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
    expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
    await advance(1000);
    expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
    expect(requests.filter((request) => request.method === "add_lamp_active")).toHaveLength(1);
  },
);

function serveLampActions(data) {
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data });
    }),
    ...["add_lamp", "changeLamp", "restore_lamp"].map((method) =>
      http.post(`${baseUrl}/${method}`, async ({ request }) => {
        await requestData(request);
        return HttpResponse.json({ data: { st: true } });
      }),
    ),
  );
}

function journalWrites() {
  return requests.filter(({ method }) => !["get_lamps", "get_all"].includes(method));
}

test.each(["модель", "Изменить", "список ламп"])(
  "LMP-P49 вход через «%s» редактирует вторую лампу без добавления и замены",
  async (source) => {
    const data = twoLampJournal();
    data.list[1].number = 2;
    serveLampActions(data);
    await openPage();
    const header = screen.getByText("№2").closest("th");
    if (source === "список ламп") {
      await openLampForm("new");
      fillNewLamp();
      const dialog = within(screen.getByRole("dialog", { name: "Новая лампа" }));
      fireEvent.click(dialog.getAllByRole("button", { name: "Изменить" })[1]);
    } else if (source === "Изменить") {
      fireEvent.click(within(header).getByRole("button", { name: "Изменить" }));
    } else {
      fireEvent.click(screen.getByText(modelName(points[1])));
    }
    await advance(250);
    const edit = within(screen.getByRole("dialog", { name: "Редактирование лампы" }));
    expect(edit.queryByRole("button", { name: "Заменить" })).not.toBeInTheDocument();
    expect(edit.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(edit.getByRole("textbox", { name: "Модель" })).toHaveValue("РБ-18-Я-ФП");
    expect(edit.getByRole("textbox", { name: "Где размещена" })).toHaveValue("кухня");
    fireEvent.change(edit.getByRole("textbox", { name: "Порядковый номер" }), {
      target: { value: "5" },
    });
    fireEvent.click(edit.getByRole("button", { name: "Сохранить" }));
    await settleUntil(() => screen.queryByText("Успешно сохранено!"));
    expect(screen.queryByText("Это замена старой лампы?")).not.toBeInTheDocument();
    expect(edit.getByRole("button", { name: "Сохранить", hidden: true })).toBeDisabled();
    await advance(1000);
    await journalResponses(2);
    expect(journalWrites()).toEqual([{
      module: moduleName,
      method: "add_lamp",
      data: { id: 21, number: "5", name: "РБ-18-Я-ФП", resource: 8000, place: "кухня", point_id: 6 },
    }]);
  },
);

test("LMP-P50 замена из шапки требует явного подтверждения и передаёт ID выбранной лампы с датой", async () => {
  serveLampActions(twoLampJournal());
  await openPage();
  fireEvent.click(screen.getAllByRole("button", { name: "Заменить" })[1]);
  await advance(250);
  const dialog = within(screen.getByRole("dialog", { name: "Замена лампы" }));
  expect(dialog.getByText("РБ-18-Я-ФП")).toBeVisible();
  expect(journalWrites()).toEqual([]);
  fireEvent.click(dialog.getByRole("button", { name: "Заменить лампу" }));
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  await advance(1000);
  await journalResponses(2);
  expect(journalWrites()).toEqual([{
    module: moduleName,
    method: "changeLamp",
    data: { lamp_id: 21, point_id: 6, date: "2026-11-30" },
  }]);
});

test("LMP-P51 у заменённой лампы доступны только исправления старой записи", async () => {
  const data = twoLampJournal();
  data.list[0].is_active = 0;
  data.list[0].removed_at = "2026-11-29 12:00:00";
  serveLampActions(data);
  await openPage();
  expect(screen.getAllByRole("button", { name: "Изменить" })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Заменить" })).toHaveLength(1);
  fireEvent.click(screen.getByText(modelName(points[0])));
  await advance(250);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await openActivation();
  expect(screen.queryByRole("button", { name: "Замена лампы" })).not.toBeInTheDocument();
  await confirmSave();
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  expect(journalWrites()).toMatchObject([
    { method: "add_lamp_active", data: { id: 158, lamp_id: 1, point_id: 6 } },
  ]);
});

test("LMP-P52 завершение сохранения на предыдущей точке не закрывает форму другой точки", async () => {
  const pending = deferred();
  server.use(
    http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
      await requestData(request);
      await pending.promise;
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  await openPage();
  try {
    await openLampForm("edit", points[0]);
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
    await settleUntil(() => journalWrites().length === 1);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    await advance(500);
    await selectPoint(points[1]);
    await journalResponses(2);
    await openLampForm("edit", points[1]);
    pending.resolve();
    await settleUntil(() => responses.includes(`${baseUrl}/add_lamp`));
    await advance(1000);
    expect(screen.getByRole("dialog", { name: "Редактирование лампы" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("РБ-18-Я-ФП");
    expect(screen.getByRole("button", { name: "Сохранить" })).toBeEnabled();
    expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
    expect(journalWrites()).toMatchObject([{ method: "add_lamp", data: { id: 1, point_id: 6 } }]);
    expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(2);
  } finally {
    pending.resolve();
  }
});

test.each(["успех", "ошибка"])("LMP-P53 поздний ответ не закрывает черновик другой лампы той же точки (обновление — %s)", async (outcome) => {
  const pending = deferred();
  serveLampActions(twoLampJournal());
  server.use(
    http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
      await requestData(request);
      await pending.promise;
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  await openPage();
  try {
    await openLampForm("edit", points[0]);
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
    await settleUntil(() => journalWrites().length === 1);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    await advance(500);
    await openLampForm("edit", points[1]);
    fireEvent.change(screen.getByRole("textbox", { name: "Модель" }), {
      target: { value: "Черновик второй лампы" },
    });
    if (outcome === "ошибка") {
      server.use(
        http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
          await requestData(request);
          return HttpResponse.json({ data: { st: false, text: "Не удалось обновить журнал" } });
        }),
      );
    }
    pending.resolve();
    await settleUntil(() => responses.includes(`${baseUrl}/add_lamp`));
    await advance(1000);
    await journalResponses(2);
    expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Редактирование лампы" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Модель" })).toHaveValue("Черновик второй лампы");
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/add_lamp`).length === 2);
    expect(journalWrites()).toMatchObject([
      { method: "add_lamp", data: { id: 1, point_id: 6 } },
      { method: "add_lamp", data: { id: 21, point_id: 6, name: "Черновик второй лампы" } },
    ]);
  } finally {
    pending.resolve();
  }
});

test("LMP-P14 после успешного редактирования лампы добавление открывает пустую новую форму", async () => {
  let savedName = "ОУФ6-08";
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      const data = journal();
      data.list[0].name = savedName;
      return HttpResponse.json({ data });
    }),
    http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
      const data = await requestData(request);
      savedName = data.name;
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  await openPage();
  fireEvent.click(screen.getByText("Модель: ОУФ6-08"));
  await advance(250);
  fireEvent.change(screen.getByRole("textbox", { name: "Модель", exact: true }), {
    target: { value: "ОУФ6-08 после правки" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  await advance(1000);
  await settleUntil(() => screen.queryByText("Модель: ОУФ6-08 после правки"));
  expect(requests.find((request) => request.method === "add_lamp")).toEqual({
    module: moduleName,
    method: "add_lamp",
    data: {
      id: 1,
      number: 1,
      name: "ОУФ6-08 после правки",
      resource: 8000,
      place: "участок суши и пиццы",
      point_id: 6,
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Новая лампа", exact: true }));
  await advance(250);
  confirmExtraLamp();
  expect(
    screen.getByRole("textbox", { name: "Модель", exact: true }),
    "В новой форме осталась ранее отредактированная лампа",
  ).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue("");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(null);
  expect(requests.filter((request) => request.method === "add_lamp")).toHaveLength(1);
  fillNewLamp();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  await settleUntil(() => requests.filter((request) => request.method === "add_lamp").length === 2);
  expect(requests.filter((request) => request.method === "add_lamp")[1].data).toMatchObject({
    id: "",
    point_id: 6,
  });
  expect(requests.filter((request) => request.method === "add_lamp")[1].data).toEqual({
    id: "",
    point_id: 6,
    number: "2",
    name: "ОБН-05 Я ФП",
    resource: "8000",
    place: "зона моечной",
  });
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/add_lamp`).length === 2);
  await advance(1000);
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 3);
});

test("LMP-P43 после успешного создания следующая новая лампа получает пустую форму и собственные реквизиты", async () => {
  server.use(
    http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  await openPage();
  await openLampForm("new", points[0]);
  fillNewLamp();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  await advance(600);
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
  await advance(1000);
  await settleUntil(() => document.querySelectorAll('[role="dialog"]').length === 0);
  expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();

  await openLampForm("new", points[0]);
  expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue("");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(null);
  expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue("");
  fireEvent.change(screen.getByRole("textbox", { name: "Порядковый номер" }), {
    target: { value: "3" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Модель", exact: true }), {
    target: { value: "Новая лампа кассы" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), {
    target: { value: "9000" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
    target: { value: "Зона кассы" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  await settleUntil(() => requests.filter((request) => request.method === "add_lamp").length === 2);
  expect(requests.filter((request) => request.method === "add_lamp")).toEqual([
    {
      module: moduleName,
      method: "add_lamp",
      data: {
        id: "",
        point_id: 6,
        number: "2",
        name: "ОБН-05 Я ФП",
        resource: "8000",
        place: "зона моечной",
      },
    },
    {
      module: moduleName,
      method: "add_lamp",
      data: {
        id: "",
        point_id: 6,
        number: "3",
        name: "Новая лампа кассы",
        resource: "9000",
        place: "Зона кассы",
      },
    },
  ]);
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/add_lamp`).length === 2);
  await advance(1000);
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 3);
});

test("LMP-P15 повторное сохранение новой лампы во время запроса не создаёт второй POST", async () => {
  await openPage();
  const gate = deferred();
  server.use(
    http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
      await requestData(request);
      await gate.promise;
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  let callsWhilePending;
  try {
    fireEvent.click(screen.getByRole("button", { name: "Новая лампа", exact: true }));
    await advance(250);
    confirmExtraLamp();
    fillNewLamp();
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    await settleUntil(() => requests.some((request) => request.method === "add_lamp"));
    const saveButton = screen.getByRole("button", { name: "Сохранить", exact: true });
    expect(saveButton).toBeDisabled();
    fireEvent.click(saveButton);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
      await setImmediate();
      await setImmediate();
    });
    callsWhilePending = requests.filter((request) => request.method === "add_lamp").length;
  } finally {
    gate.resolve();
    await settleUntil(
      () =>
        responses.filter((url) => url === `${baseUrl}/add_lamp`).length ===
        requests.filter((request) => request.method === "add_lamp").length,
    );
    await advance(1000);
  }
  expect(callsWhilePending, "Повторное нажатие отправило второе создание лампы").toBe(1);
  expect(requests.filter((request) => request.method === "add_lamp")).toEqual([
    {
      module: moduleName,
      method: "add_lamp",
      data: {
        id: "",
        point_id: 6,
        number: "2",
        name: "ОБН-05 Я ФП",
        resource: "8000",
        place: "зона моечной",
      },
    },
  ]);
});

test("LMP-P44 повторное сохранение редактируемой лампы во время запроса не отправляет второй POST", async () => {
  await openPage();
  const gate = deferred();
  server.use(
    http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
      await requestData(request);
      await gate.promise;
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  try {
    await openLampForm("edit", points[0]);
    fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
      target: { value: "зона моечной" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    await settleUntil(() => requests.some((request) => request.method === "add_lamp"));
    const save = screen.getByRole("button", { name: "Сохранить", exact: true });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
      await setImmediate();
    });
    expect(requests.filter((request) => request.method === "add_lamp")).toEqual([
      {
        module: moduleName,
        method: "add_lamp",
        data: {
          id: 1,
          point_id: 6,
          number: 1,
          name: "ОУФ6-08",
          resource: 8000,
          place: "зона моечной",
        },
      },
    ]);
  } finally {
    gate.resolve();
    await settleUntil(
      () =>
        responses.filter((url) => url === `${baseUrl}/add_lamp`).length ===
        requests.filter((request) => request.method === "add_lamp").length,
    );
    await advance(1000);
  }
  expect(requests.filter((request) => request.method === "add_lamp")).toHaveLength(1);
  expect(screen.queryAllByRole("dialog", { hidden: true })).toHaveLength(0);
});

test("LMP-P45 закрытие и новая форма не снимают блокировку сохранения, а отказ позволяет отправить новую лампу с её данными", async () => {
  await openPage();
  const gate = deferred();
  let attempts = 0;
  server.use(
    http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
      await requestData(request);
      attempts += 1;
      if (attempts === 1) {
        await gate.promise;
        return HttpResponse.json({
          data: { st: false, text: "Не удалось сохранить прежнюю лампу" },
        });
      }
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  try {
    await openLampForm("edit", points[0]);
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    await settleUntil(() => requests.some((request) => request.method === "add_lamp"));
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Редактирование лампы", exact: true }), {
      key: "Escape",
      code: "Escape",
    });
    await advance(600);
    expect(screen.queryAllByRole("dialog", { hidden: true })).toHaveLength(0);
    await openLampForm("new", points[0]);
    expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue("");
    fillNewLamp();
    const save = screen.getByRole("button", { name: "Сохранить", exact: true });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(requests.filter((request) => request.method === "add_lamp")).toHaveLength(1);
    gate.resolve();
    await settleUntil(() => screen.queryByText("Не удалось сохранить прежнюю лампу"));
    await settleUntil(() => !save.disabled);
    expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue("ОБН-05 Я ФП");
    expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(8000);
    fireEvent.click(save);
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/add_lamp`).length === 2);
    await advance(1000);
    expect(requests.filter((request) => request.method === "add_lamp")).toEqual([
      {
        module: moduleName,
        method: "add_lamp",
        data: {
          id: 1,
          point_id: 6,
          number: 1,
          name: "ОУФ6-08",
          resource: 8000,
          place: "участок суши и пиццы",
        },
      },
      {
        module: moduleName,
        method: "add_lamp",
        data: {
          id: "",
          point_id: 6,
          number: "2",
          name: "ОБН-05 Я ФП",
          resource: "8000",
          place: "зона моечной",
        },
      },
    ]);
    expect(screen.queryAllByRole("dialog", { hidden: true })).toHaveLength(0);
  } finally {
    gate.resolve();
    await settleUntil(
      () =>
        responses.filter((url) => url === `${baseUrl}/add_lamp`).length ===
        requests.filter((request) => request.method === "add_lamp").length,
    );
    await advance(1000);
  }
});

test("LMP-P16 выбранные разные месяцы применяются при обновлении и выгрузке XLS", async () => {
  let download;
  const createObjectURL = vi.fn(() => "blob:lamps-period");
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = createObjectURL;
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
    download = this.download;
  });
  server.use(
    http.post(`${baseUrl}/export_file_xls`, async ({ request }) => {
      await requestData(request);
      return new HttpResponse(new Uint8Array([80, 75, 3, 4]));
    }),
  );
  await openPage();
  await selectMonth(0, "октябрь");
  await selectMonth(1, "декабрь");
  expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
  expect(requests.at(-1).data).toEqual({ point_id: 6, date_start: "2026-10", date_end: "2026-12" });
  fireEvent.click(screen.getByRole("button", { name: "Скачать файл XLS" }));
  await settleUntil(() => download);
  expect(requests.at(-1)).toEqual({
    module: moduleName,
    method: "export_file_xls",
    data: { point_id: 6, date_start: "2026-10", date_end: "2026-12" },
  });
  expect(download).toBe("Журнал учета работы бактерицидных ламп 2026-10_2026-12.xlsx");
});

test.each(["new", "edit"])(
  "LMP-P17 успешное сохранение лампы (%s) передаёт реквизиты и выбранное кафе, закрывает форму и обновляет журнал",
  async (mode) => {
    server.use(
      http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
        await requestData(request);
        return HttpResponse.json({ data: { st: true } });
      }),
    );
    await openPage();
    await selectPoint(points[1]);
    await settleUntil(() => screen.queryByText(modelName(points[1])));
    await advance(1000);
    await openLampForm(mode);
    if (mode === "new") fillNewLamp();
    else
      fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
        target: { value: "зона моечной" },
      });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    await settleUntil(() => screen.queryByText("Успешно сохранено!"));
    expect(screen.getByText("Успешно сохранено!")).toBeVisible();
    expect(requests.find((request) => request.method === "add_lamp")).toEqual({
      module: moduleName,
      method: "add_lamp",
      data:
        mode === "new"
          ? {
              id: "",
              number: "2",
              name: "ОБН-05 Я ФП",
              resource: "8000",
              place: "зона моечной",
              point_id: "16",
            }
          : {
              id: 21,
              number: 1,
              name: "РБ-18-Я-ФП",
              resource: 8000,
              place: "зона моечной",
              point_id: "16",
            },
    });
    await advance(1000);
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 3);
    expect(
      screen.queryByRole("dialog", { name: mode === "new" ? "Новая лампа" : "Редактирование лампы" }),
    ).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "add_lamp")).toHaveLength(1);
  },
);

test.each(["new", "edit"])(
  "LMP-P18 отказ сохранения лампы (%s) оставляет реквизиты и не обновляет журнал",
  async (mode) => {
    server.use(
      http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
        await requestData(request);
        return HttpResponse.json({ data: { st: false, text: "Не все поля заполнены" } });
      }),
    );
    await openPage();
    await selectPoint(points[1]);
    await settleUntil(() => screen.queryByText(modelName(points[1])));
    await advance(1000);
    await openLampForm(mode);
    if (mode === "new") fillNewLamp();
    else
      fireEvent.change(screen.getByRole("textbox", { name: "Где размещена" }), {
        target: { value: "зона моечной" },
      });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    await settleUntil(() => screen.queryByText("Не все поля заполнены"));
    expect(screen.getByText("Не все поля заполнены")).toBeVisible();
    expect(
      screen.getByRole("dialog", { name: mode === "new" ? "Новая лампа" : "Редактирование лампы" }),
    ).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue(
      mode === "new" ? "ОБН-05 Я ФП" : "РБ-18-Я-ФП",
    );
    expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue("зона моечной");
    expect(requests.find((request) => request.method === "add_lamp").data).toMatchObject({
      id: mode === "new" ? "" : 21,
      point_id: "16",
    });
    await advance(1000);
    expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(2);
    expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
  },
);

test("LMP-P19 успешная замена передаёт ID лампы и кафе после подтверждения и обновляет журнал", async () => {
  server.use(
    http.post(`${baseUrl}/changeLamp`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  await openPage();
  await selectPoint(points[1]);
  await settleUntil(() => screen.queryByText(modelName(points[1])));
  await advance(1000);
  await openActivation();
  fireEvent.click(screen.getByRole("button", { name: "Замена лампы", exact: true }));
  await advance(250);
  expect(requests.some((request) => request.method === "changeLamp")).toBe(false);
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Требуется подтверждение" })).getByRole("button", {
      name: "ОК",
      exact: true,
    }),
  );
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  expect(requests.find((request) => request.method === "changeLamp")).toEqual({
    module: moduleName,
    method: "changeLamp",
    data: { lamp_id: 21, point_id: "16" },
  });
  expect(requests.some((request) => request.method === "add_lamp_active")).toBe(false);
  await advance(1000);
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 3);
  expect(
    screen.queryByRole("heading", { name: "Редактирование активации" }),
  ).not.toBeInTheDocument();
});

test("LMP-P20 отказ замены лампы показывает сообщение и сохраняет открытую активацию", async () => {
  server.use(
    http.post(`${baseUrl}/changeLamp`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: false, text: "Ошибка замены лампы" } });
    }),
  );
  await openPage();
  await openActivation();
  await confirmAction("Замена лампы");
  await settleUntil(() => screen.queryByText("Ошибка замены лампы"));
  expect(screen.getByText("Ошибка замены лампы")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("ОУФ6-08");
  expect(requests.find((request) => request.method === "changeLamp")).toEqual({
    module: moduleName,
    method: "changeLamp",
    data: { lamp_id: 1, point_id: 6 },
  });
  await advance(1000);
  expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(1);
  expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
});

test("LMP-P38 ожидающая замена блокирует обе операции и создаёт один POST до успешного ответа", async () => {
  const gate = deferred();
  server.use(
    http.post(`${baseUrl}/changeLamp`, async ({ request }) => {
      await requestData(request);
      await gate.promise;
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  await openPage();
  try {
    await openActivation();
    await confirmAction("Замена лампы");
    await settleUntil(() => requests.some((request) => request.method === "changeLamp"));
    const replacement = screen.getByRole("button", { name: "Замена лампы", exact: true });
    expect(replacement).toBeDisabled();
    expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeDisabled();
    fireEvent.click(replacement);
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    await advance(250);
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "changeLamp")).toEqual([
      { module: moduleName, method: "changeLamp", data: { lamp_id: 1, point_id: 6 } },
    ]);
    expect(requests.some((request) => request.method === "add_lamp_active")).toBe(false);
  } finally {
    gate.resolve();
    await settleUntil(
      () =>
        responses.filter((url) => url === `${baseUrl}/changeLamp`).length ===
        requests.filter((request) => request.method === "changeLamp").length,
    );
    await advance(1000);
  }
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
  expect(screen.getByText("Успешно сохранено!")).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "Редактирование активации" }),
  ).not.toBeInTheDocument();
  expect(requests.filter((request) => request.method === "changeLamp")).toHaveLength(1);
});

test.each(["бизнес-ошибка", "HTTP 500", "обрыв сети"])(
  "LMP-P39 %s освобождает блокировку замены и позволяет подтвердить повтор с прежними ID",
  async (failure) => {
    const gate = deferred();
    let attempt = 0;
    const message =
      failure === "бизнес-ошибка" ? "Замена лампы отклонена" : "Не удалось заменить лампу";
    server.use(
      http.post(`${baseUrl}/changeLamp`, async ({ request }) => {
        await requestData(request);
        attempt += 1;
        if (attempt > 1) return HttpResponse.json({ data: { st: true } });
        await gate.promise;
        if (failure === "бизнес-ошибка")
          return HttpResponse.json({ data: { st: false, text: message } });
        return failure === "HTTP 500"
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.error();
      }),
    );
    await openPage();
    try {
      await openActivation();
      await confirmAction("Замена лампы");
      await settleUntil(() => requests.some((request) => request.method === "changeLamp"));
      expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Замена лампы", exact: true }));
      fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
      await advance(250);
      expect(
        screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
      ).not.toBeInTheDocument();
      expect(requests.filter((request) => request.method === "changeLamp")).toHaveLength(1);

      gate.resolve();
      await settleUntil(() => screen.queryByText(message));
      await settleUntil(
        () => !screen.getByRole("button", { name: "Замена лампы", exact: true }).disabled,
      );
      expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
      expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
      expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("ОУФ6-08");
      expect(screen.getByLabelText("Дата начала работы", { exact: true })).toHaveValue(
        "2026-11-11",
      );
      expect(screen.getByLabelText("Дата окончания работы", { exact: true })).toHaveValue(
        "2026-11-11",
      );
      expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(1);
      expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();

      await confirmAction("Замена лампы");
      await settleUntil(() => screen.queryByText("Успешно сохранено!"));
      const expected = {
        module: moduleName,
        method: "changeLamp",
        data: { lamp_id: 1, point_id: 6 },
      };
      expect(requests.filter((request) => request.method === "changeLamp")).toEqual([
        expected,
        expected,
      ]);
    } finally {
      gate.resolve();
      await settleUntil(
        () =>
          responses.filter((url) => url === `${baseUrl}/changeLamp`).length ===
          requests.filter((request) => request.method === "changeLamp").length,
      );
      await advance(1000);
    }
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
    expect(
      screen.queryByRole("heading", { name: "Редактирование активации" }),
    ).not.toBeInTheDocument();
    expect(requests.some((request) => request.method === "add_lamp_active")).toBe(false);
  },
);

test("LMP-P40 закрытие и открытие другой активации не сбрасывает блокировку ожидающей замены", async () => {
  const gate = deferred();
  let attempt = 0;
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: twoLampJournal() });
    }),
    http.post(`${baseUrl}/changeLamp`, async ({ request }) => {
      await requestData(request);
      attempt += 1;
      if (attempt > 1) return HttpResponse.json({ data: { st: true } });
      await gate.promise;
      return HttpResponse.json({ data: { st: false, text: "Первая замена отклонена" } });
    }),
  );
  await openPage();
  try {
    await openActivation();
    await confirmAction("Замена лампы");
    await settleUntil(() => requests.some((request) => request.method === "changeLamp"));
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Редактирование активации" }), {
      key: "Escape",
      code: "Escape",
    });
    await advance(300);
    await advance(300);
    fireEvent.click(screen.getByRole("cell", { name: "10:00", exact: true }));
    await advance(250);
    expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("РБ-18-Я-ФП");
    const replacement = screen.getByRole("button", { name: "Замена лампы", exact: true });
    expect(replacement).toBeDisabled();
    expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeDisabled();
    fireEvent.click(replacement);
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    await advance(250);
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "changeLamp")).toHaveLength(1);

    gate.resolve();
    await settleUntil(() => screen.queryByText("Первая замена отклонена"));
    await settleUntil(
      () => !screen.getByRole("button", { name: "Замена лампы", exact: true }).disabled,
    );
    expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
    expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("РБ-18-Я-ФП");
    await confirmAction("Замена лампы");
    await settleUntil(() => screen.queryByText("Успешно сохранено!"));
    expect(requests.filter((request) => request.method === "changeLamp")).toEqual([
      { module: moduleName, method: "changeLamp", data: { lamp_id: 1, point_id: 6 } },
      { module: moduleName, method: "changeLamp", data: { lamp_id: 21, point_id: 6 } },
    ]);
  } finally {
    gate.resolve();
    await settleUntil(
      () =>
        responses.filter((url) => url === `${baseUrl}/changeLamp`).length ===
        requests.filter((request) => request.method === "changeLamp").length,
    );
    await advance(1000);
  }
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
  expect(requests.some((request) => request.method === "add_lamp_active")).toBe(false);
});

test.each(["бизнес-ошибка", "HTTP 500", "обрыв сети"])(
  "LMP-P41 %s сохранения освобождает обе кнопки и позволяет повторить активацию с теми же данными",
  async (failure) => {
    const gate = deferred();
    let attempt = 0;
    const message =
      failure === "бизнес-ошибка"
        ? "Сохранение активации отклонено"
        : "Не удалось сохранить активацию";
    server.use(
      http.post(`${baseUrl}/add_lamp_active`, async ({ request }) => {
        await requestData(request);
        attempt += 1;
        if (attempt > 1) return HttpResponse.json({ data: { st: true } });
        await gate.promise;
        if (failure === "бизнес-ошибка")
          return HttpResponse.json({ data: { st: false, text: message } });
        return failure === "HTTP 500"
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.error();
      }),
    );
    await openPage();
    try {
      await openActivation();
      await confirmSave();
      await settleUntil(() => requests.some((request) => request.method === "add_lamp_active"));
      for (const label of ["Сохранить", "Замена лампы"]) {
        const button = screen.getByRole("button", { name: label, exact: true });
        expect(button).toBeDisabled();
        fireEvent.click(button);
      }
      await advance(250);
      expect(
        screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
      ).not.toBeInTheDocument();
      expect(requests.filter((request) => request.method === "add_lamp_active")).toHaveLength(1);
      expect(requests.some((request) => request.method === "changeLamp")).toBe(false);

      gate.resolve();
      await settleUntil(() => screen.queryByText(message));
      await settleUntil(
        () => !screen.getByRole("button", { name: "Сохранить", exact: true }).disabled,
      );
      expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled();
      expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
      expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("ОУФ6-08");
      expect(screen.getByLabelText("Дата начала работы", { exact: true })).toHaveValue(
        "2026-11-11",
      );
      expect(screen.getByLabelText("Дата окончания работы", { exact: true })).toHaveValue(
        "2026-11-11",
      );
      expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(1);

      await confirmSave();
      await settleUntil(() => screen.queryByText("Успешно сохранено!"));
      const expected = {
        module: moduleName,
        method: "add_lamp_active",
        data: {
          id: 158,
          lamp_id: 1,
          point_id: 6,
          time_start: "2026-11-11 22:30",
          time_end: "2026-11-11 23:30",
        },
      };
      expect(requests.filter((request) => request.method === "add_lamp_active")).toEqual([
        expected,
        expected,
      ]);
    } finally {
      gate.resolve();
      await settleUntil(
        () =>
          responses.filter((url) => url === `${baseUrl}/add_lamp_active`).length ===
          requests.filter((request) => request.method === "add_lamp_active").length,
      );
      await advance(1000);
    }
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
    expect(
      screen.queryByRole("heading", { name: "Редактирование активации" }),
    ).not.toBeInTheDocument();
    expect(requests.some((request) => request.method === "changeLamp")).toBe(false);
  },
);

test("LMP-P42 ожидающее сохранение блокирует обе операции после повторного открытия другой лампы", async () => {
  const gate = deferred();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: twoLampJournal() });
    }),
    http.post(`${baseUrl}/add_lamp_active`, async ({ request }) => {
      await requestData(request);
      await gate.promise;
      return HttpResponse.json({ data: { st: false, text: "Первое сохранение отклонено" } });
    }),
    http.post(`${baseUrl}/changeLamp`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  await openPage();
  try {
    await openActivation();
    await confirmSave();
    await settleUntil(() => requests.some((request) => request.method === "add_lamp_active"));
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Редактирование активации" }), {
      key: "Escape",
      code: "Escape",
    });
    await advance(300);
    await advance(300);
    fireEvent.click(screen.getByRole("cell", { name: "10:00", exact: true }));
    await advance(250);
    expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("РБ-18-Я-ФП");
    for (const label of ["Сохранить", "Замена лампы"]) {
      const button = screen.getByRole("button", { name: label, exact: true });
      expect(button).toBeDisabled();
      fireEvent.click(button);
    }
    await advance(250);
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "add_lamp_active")).toHaveLength(1);
    expect(requests.some((request) => request.method === "changeLamp")).toBe(false);

    gate.resolve();
    await settleUntil(() => screen.queryByText("Первое сохранение отклонено"));
    await settleUntil(
      () => !screen.getByRole("button", { name: "Замена лампы", exact: true }).disabled,
    );
    expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
    await confirmAction("Замена лампы");
    await settleUntil(() => screen.queryByText("Успешно сохранено!"));
    expect(requests.filter((request) => request.method === "add_lamp_active")).toHaveLength(1);
    expect(requests.filter((request) => request.method === "changeLamp")).toEqual([
      { module: moduleName, method: "changeLamp", data: { lamp_id: 21, point_id: 6 } },
    ]);
  } finally {
    gate.resolve();
    for (const method of ["add_lamp_active", "changeLamp"]) {
      await settleUntil(
        () =>
          responses.filter((url) => url === `${baseUrl}/${method}`).length ===
          requests.filter((request) => request.method === method).length,
      );
    }
    await advance(1000);
  }
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
});

test("LMP-P21 отказ активации без текста использует понятное сообщение и сохраняет форму", async () => {
  server.use(
    http.post(`${baseUrl}/add_lamp_active`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: false } });
    }),
  );
  await openPage();
  await openActivation();
  await confirmSave();
  await settleUntil(() => screen.queryByText("Не удалось сохранить активацию"));
  expect(screen.getByText("Не удалось сохранить активацию")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
  expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(1);
});

test("LMP-P22 повторное подтверждение сохранения ожидающей активации не создаёт второй POST", async () => {
  await openPage();
  const gate = deferred();
  server.use(
    http.post(`${baseUrl}/add_lamp_active`, async ({ request }) => {
      await requestData(request);
      await gate.promise;
      return HttpResponse.json({ data: { st: true } });
    }),
  );
  let callsWhilePending;
  try {
    await openActivation();
    await confirmSave();
    await settleUntil(() => requests.some((request) => request.method === "add_lamp_active"));
    const save = screen.getByRole("button", { name: "Сохранить", exact: true });
    const replacement = screen.getByRole("button", { name: "Замена лампы", exact: true });
    expect(save).toBeDisabled();
    expect(replacement).toBeDisabled();
    fireEvent.click(save);
    fireEvent.click(replacement);
    await advance(250);
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(requests.some((request) => request.method === "changeLamp")).toBe(false);
    await act(async () => {
      await setImmediate();
      await setImmediate();
    });
    callsWhilePending = requests.filter((request) => request.method === "add_lamp_active").length;
  } finally {
    gate.resolve();
    await settleUntil(
      () =>
        responses.filter((url) => url === `${baseUrl}/add_lamp_active`).length ===
        requests.filter((request) => request.method === "add_lamp_active").length,
    );
    await advance(1000);
  }
  expect(callsWhilePending, "Повторное подтверждение отправило вторую активацию").toBe(1);
  expect(requests.filter((request) => request.method === "add_lamp_active")).toHaveLength(1);
});

test("LMP-P23 пустые ячейки активации не открывают редактирование", async () => {
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: twoLampJournal(true) });
    }),
  );
  await openPage();
  const row = screen.getByRole("cell", { name: "2026-11-11" }).closest("tr");
  for (const cell of within(row).getAllByRole("cell").slice(4, 7)) {
    fireEvent.click(cell);
    expect(
      screen.queryByRole("heading", { name: "Редактирование активации" }),
    ).not.toBeInTheDocument();
  }
  expect(requests.some((request) => request.method === "add_lamp_active")).toBe(false);
});

test("LMP-P24 добавление активации второго столбца отправляет ID его лампы и пустой ID активации", async () => {
  desktopPickers();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: twoLampJournal(true) });
    }),
  );
  await openPage();
  fireEvent.click(screen.getAllByRole("button", { name: "Добавить активацию", exact: true })[1]);
  await advance(250);
  expect(screen.getByRole("heading", { name: "Добавление активации" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("РБ-18-Я-ФП");
  await chooseNewActivationTime(0, 10);
  await chooseNewActivationTime(1, 22);
  await confirmAction("Добавить");
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  expect(requests.find((request) => request.method === "add_lamp_active")).toEqual({
    module: moduleName,
    method: "add_lamp_active",
    data: {
      id: "",
      lamp_id: 21,
      point_id: 6,
      time_start: "2026-11-30 10:00",
      time_end: "2026-11-30 22:00",
    },
  });
  await advance(1000);
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
});

test("LMP-P54 повторное открытие новой активации той же лампы очищает время до обновления журнала", async () => {
  desktopPickers();
  await openPage();
  fireEvent.click(screen.getByRole("button", { name: "Добавить активацию" }));
  await advance(250);
  await chooseNewActivationTime(0, 10);
  fireEvent.click(screen.getByRole("button", { name: "Добавить" }));
  await advance(250);
  const confirm = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  fireEvent.click(within(confirm).getByRole("button", { name: "ОК" }));
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  await advance(300);
  expect(requests.filter(({ method }) => method === "get_lamps")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Добавить активацию" }));
  await advance(250);
  await journalResponses(2);
  for (const name of ["Время начала работы", "Время окончания работы"]) {
    const field = within(screen.getByRole("group", { name }));
    expect(field.getByRole("spinbutton", { name: "Hours" })).not.toHaveAttribute("aria-valuenow");
  }
  fireEvent.click(screen.getByRole("button", { name: "Добавить" }));
  await settleUntil(() => screen.queryByText("Выберите оба времени!"));
  expect(journalWrites()).toHaveLength(1);
});

test("LAM-D16 после полного закрытия успешно сохранённой активации новая лампа принимает прежнее начало и окончание через час", async () => {
  desktopPickers();
  const data = twoLampJournal(true);
  data.active_lamp[0].date = "2026-11-30";
  Object.assign(data.active_lamp[0].lamps[0], {
    date: "2026-11-30",
    time_start: "2026-11-30 10:00",
    time_end: "2026-11-30 22:00",
    only_time_start: "10:00",
    only_time_end: "22:00",
    active_sec: 43200,
    diff: "12:00",
  });
  data.list[0].svod = "12:00";
  data.list[1].svod = "0:00";
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data });
    }),
  );

  await openPage();
  fireEvent.click(screen.getByRole("cell", { name: "10:00", exact: true }));
  await advance(250);
  expect(screen.getByRole("heading", { name: "Редактирование активации" })).toBeVisible();
  expect(screen.getByLabelText("Дата начала работы", { exact: true })).toHaveValue("2026-11-30");
  expect(screen.getByLabelText("Дата окончания работы", { exact: true })).toHaveValue("2026-11-30");
  await confirmSave();
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  const existingSave = {
    module: moduleName,
    method: "add_lamp_active",
    data: {
      id: 158,
      lamp_id: 1,
      point_id: 6,
      time_start: "2026-11-30 10:00",
      time_end: "2026-11-30 22:00",
    },
  };
  expect(requests.filter((request) => request.method === "add_lamp_active")).toEqual([
    existingSave,
  ]);

  await advance(600);
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
  await advance(1000);
  await settleUntil(
    () => document.querySelectorAll('[role="dialog"]').length === 0,
    "Предыдущее окно не размонтировалось после завершения перехода",
  );
  expect(screen.queryByText("Редактирование активации", { exact: true })).not.toBeInTheDocument();
  expect(screen.getByRole("progressbar", { hidden: true })).not.toBeVisible();
  expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(2);

  fireEvent.click(screen.getAllByRole("button", { name: "Добавить активацию", exact: true })[1]);
  await advance(250);
  expect(screen.getByRole("heading", { name: "Добавление активации" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("РБ-18-Я-ФП");
  await chooseNewActivationTime(0, 10);
  for (const [label, hour] of [
    ["Время начала работы", 10],
    ["Время окончания работы", 11],
  ]) {
    const field = within(screen.getByRole("group", { name: label }));
    for (const [section, value] of [
      ["Year", 2026],
      ["Month", 11],
      ["Day", 30],
      ["Hours", hour],
      ["Minutes", 0],
    ]) {
      expect(field.getByRole("spinbutton", { name: section, exact: true })).toHaveAttribute(
        "aria-valuenow",
        String(value),
      );
    }
  }
  expect(screen.queryByText("Выберите оба времени!")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Добавить", exact: true }));
  await advance(250);
  const confirmation = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  expect(confirmation).toHaveTextContent('Подтверждаете добавление "РБ-18-Я-ФП"?');
  expect(requests.filter((request) => request.method === "add_lamp_active")).toEqual([
    existingSave,
  ]);
  fireEvent.click(within(confirmation).getByRole("button", { name: "ОК", exact: true }));
  await settleUntil(
    () => requests.filter((request) => request.method === "add_lamp_active").length === 2,
  );
  expect(requests.filter((request) => request.method === "add_lamp_active")).toEqual([
    existingSave,
    {
      module: moduleName,
      method: "add_lamp_active",
      data: {
        id: "",
        lamp_id: 21,
        point_id: 6,
        time_start: "2026-11-30 10:00",
        time_end: "2026-11-30 11:00",
      },
    },
  ]);
  await settleUntil(
    () => responses.filter((url) => url === `${baseUrl}/add_lamp_active`).length === 2,
  );
  await advance(1000);
  await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 3);
  expect(requests.some((request) => request.method === "changeLamp")).toBe(false);
});

test.each(["успех", "бизнес-отказ и повтор"])(
  "LMP-P46 изменение обеих дат активации передаёт полный интервал и прежние ID: %s",
  async (outcome) => {
    const data = journal();
    Object.assign(data.active_lamp[0].lamps[0], {
      time_start: "2026-11-11 10:00",
      time_end: "2026-11-12 22:00",
      only_time_start: "10:00",
      only_time_end: "22:00",
    });
    let attempts = 0;
    server.use(
      http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
        await requestData(request);
        return HttpResponse.json({ data });
      }),
      http.post(`${baseUrl}/add_lamp_active`, async ({ request }) => {
        await requestData(request);
        attempts += 1;
        return HttpResponse.json({
          data:
            outcome !== "успех" && attempts === 1
              ? { st: false, text: "Период пока не сохранён" }
              : { st: true },
        });
      }),
    );
    await openPage();
    fireEvent.click(screen.getByRole("cell", { name: "10:00", exact: true }));
    await advance(250);
    fireEvent.change(screen.getByLabelText("Дата начала работы", { exact: true }), {
      target: { value: "2026-11-10" },
    });
    expect(screen.getByLabelText("Дата окончания работы", { exact: true })).toHaveValue(
      "2026-11-12",
    );
    fireEvent.change(screen.getByLabelText("Дата окончания работы", { exact: true }), {
      target: { value: "2026-11-10" },
    });
    expect(screen.getByLabelText("Дата начала работы", { exact: true })).toHaveValue("2026-11-10");
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    await advance(250);
    const confirmation = screen.getByRole("dialog", { name: "Требуется подтверждение" });
    expect(confirmation).toHaveTextContent('Подтверждаете сохранение изменений "ОУФ6-08"?');
    fireEvent.click(within(confirmation).getByRole("button", { name: "Отмена", exact: true }));
    await advance(250);
    expect(requests.filter((request) => request.method === "add_lamp_active")).toHaveLength(0);
    expect(screen.getByLabelText("Дата начала работы", { exact: true })).toHaveValue("2026-11-10");
    expect(screen.getByLabelText("Дата окончания работы", { exact: true })).toHaveValue(
      "2026-11-10",
    );
    await confirmSave();
    await settleUntil(
      () => responses.filter((url) => url === `${baseUrl}/add_lamp_active`).length === 1,
    );
    if (outcome !== "успех") {
      await settleUntil(() => screen.queryByText("Период пока не сохранён"));
      expect(screen.getByLabelText("Дата начала работы", { exact: true })).toHaveValue(
        "2026-11-10",
      );
      expect(screen.getByLabelText("Дата окончания работы", { exact: true })).toHaveValue(
        "2026-11-10",
      );
      expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
      await confirmSave();
      await settleUntil(
        () => responses.filter((url) => url === `${baseUrl}/add_lamp_active`).length === 2,
      );
    }
    const expected = {
      module: moduleName,
      method: "add_lamp_active",
      data: {
        id: 158,
        lamp_id: 1,
        point_id: 6,
        time_start: "2026-11-10 10:00",
        time_end: "2026-11-10 22:00",
      },
    };
    expect(requests.filter((request) => request.method === "add_lamp_active")).toEqual(
      Array.from({ length: outcome === "успех" ? 1 : 2 }, () => expected),
    );
    await advance(1000);
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/get_lamps`).length === 2);
    expect(screen.queryAllByRole("dialog", { hidden: true })).toHaveLength(0);
  },
);

test.each(["new", "edit"])(
  "LMP-P47 отказ занятого номера лампы (%s) сохраняет форму и позволяет изменить номер без потери ID и кафе",
  async (mode) => {
    const duplicateMessage = "Активная лампа с таким порядковым номером уже существует";
    server.use(
      http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
        await requestData(request);
        return HttpResponse.json({ data: { st: false, text: duplicateMessage } });
      }),
    );
    await openPage();
    await selectPoint(points[1]);
    await settleUntil(() => screen.queryByText(modelName(points[1])));
    await advance(1000);
    const loadsBeforeSave = requests.filter((request) => request.method === "get_lamps").length;
    await openLampForm(mode);
    for (const [label, value] of [
      ["Порядковый номер", "2"],
      ["Модель", "Лампа для проверки"],
      ["Где размещена", "Касса"],
    ])
      fireEvent.change(screen.getByRole("textbox", { name: label, exact: true }), {
        target: { value },
      });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Ресурс (часов)" }), {
      target: { value: "9000" },
    });
    const expected = {
      id: mode === "new" ? "" : 21,
      point_id: "16",
      number: "2",
      name: "Лампа для проверки",
      resource: "9000",
      place: "Касса",
    };
    const save = screen.getByRole("button", { name: "Сохранить", exact: true });
    fireEvent.click(save);
    expect(save).toBeDisabled();
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/add_lamp`).length === 1);
    await settleUntil(() => screen.queryByText(duplicateMessage, { exact: true }));
    await settleUntil(() => !save.disabled);
    expect(screen.getByRole("alert", { hidden: true })).toHaveTextContent(duplicateMessage);
    expect(
      screen.getByRole("dialog", { name: mode === "new" ? "Новая лампа" : "Редактирование лампы" }),
    ).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("2");
    expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue(expected.name);
    expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(9000);
    expect(screen.getByRole("textbox", { name: "Где размещена" })).toHaveValue(expected.place);
    expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
    await advance(1000);
    expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(
      loadsBeforeSave,
    );
    expect(requests.filter((request) => request.method === "add_lamp")).toEqual([
      { module: moduleName, method: "add_lamp", data: expected },
    ]);

    server.use(
      http.post(`${baseUrl}/add_lamp`, async ({ request }) => {
        await requestData(request);
        return HttpResponse.json({ data: { st: true } });
      }),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Порядковый номер" }), {
      target: { value: "3" },
    });
    fireEvent.click(save);
    expect(save).toBeDisabled();
    await settleUntil(() => responses.filter((url) => url === `${baseUrl}/add_lamp`).length === 2);
    await settleUntil(() => screen.queryByText("Успешно сохранено!"));
    await advance(1000);
    await settleUntil(
      () =>
        responses.filter((url) => url === `${baseUrl}/get_lamps`).length === loadsBeforeSave + 1,
    );
    expect(requests.filter((request) => request.method === "add_lamp")).toEqual([
      { module: moduleName, method: "add_lamp", data: expected },
      { module: moduleName, method: "add_lamp", data: { ...expected, number: "3" } },
    ]);
    expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(
      loadsBeforeSave + 1,
    );
    expect(requests.filter((request) => request.method === "get_all")).toHaveLength(1);
    expect(screen.queryAllByRole("dialog", { hidden: true })).toHaveLength(0);
  },
);

test("LMP-P25 дневная длительность и итог берутся из API, включая ошибочные отрицательные значения", async () => {
  const data = journal();
  data.list[0].svod = "-26302:00";
  Object.assign(data.active_lamp[0].lamps[0], {
    time_end: "2023-11-11 23:30",
    active_sec: -94690800,
    diff: "-26303:00",
  });
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data });
    }),
  );
  await openPage();
  const daily = screen.getByRole("cell", { name: "2026-11-11" }).closest("tr");
  const total = screen.getByRole("cell", { name: "Отработано часов" }).closest("tr");
  expect(within(daily).getByRole("cell", { name: "-26303:00" })).toBeVisible();
  expect(within(daily).getByRole("cell", { name: "23:30" })).toBeVisible();
  expect(within(total).getByRole("cell", { name: "-26302:00" })).toBeVisible();
});

test("LMP-P26 сообщение журнала закрывается кнопкой закрытия", async () => {
  await openPage();
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: { st: false, text: "Необходимо указать все даты" } });
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Обновить данные" }));
  await settleUntil(() => screen.queryByRole("alert"));
  fireEvent.click(
    within(screen.getByRole("alert")).getByRole("button", { name: "Close", exact: true }),
  );
  await advance(300);
  await advance(300);
  expect(screen.queryByText("Необходимо указать все даты")).not.toBeInTheDocument();
});

test("LMP-P27 отмена редактирования и открытие другой активации не переносят прежнюю идентичность", async () => {
  server.use(
    http.post(`${baseUrl}/get_lamps`, async ({ request }) => {
      await requestData(request);
      return HttpResponse.json({ data: twoLampJournal() });
    }),
  );
  await openPage();
  await openActivation();
  fireEvent.keyDown(screen.getByRole("dialog", { name: "Редактирование активации" }), {
    key: "Escape",
    code: "Escape",
  });
  await advance(300);
  await advance(300);
  expect(requests.some((request) => request.method === "add_lamp_active")).toBe(false);
  fireEvent.click(screen.getByRole("cell", { name: "10:00", exact: true }));
  await advance(250);
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("РБ-18-Я-ФП");
  await confirmSave();
  await settleUntil(() => screen.queryByText("Успешно сохранено!"));
  expect(requests.find((request) => request.method === "add_lamp_active").data).toEqual({
    id: 258,
    lamp_id: 21,
    point_id: 6,
    time_start: "2026-11-11 10:00",
    time_end: "2026-11-11 22:00",
  });
});

test("LMP-P28 отмена редактирования лампы сбрасывает её перед открытием новой формы", async () => {
  await openPage();
  await openLampForm("edit", points[0]);
  fireEvent.change(screen.getByRole("textbox", { name: "Модель", exact: true }), {
    target: { value: "Несохранённая модель" },
  });
  fireEvent.keyDown(screen.getByRole("dialog", { name: "Редактирование лампы", exact: true }), {
    key: "Escape",
    code: "Escape",
  });
  await advance(300);
  await advance(300);
  await openLampForm("new", points[0]);
  expect(screen.getByRole("textbox", { name: "Модель", exact: true })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Порядковый номер" })).toHaveValue("");
  expect(screen.getByRole("spinbutton", { name: "Ресурс (часов)" })).toHaveValue(null);
  expect(requests.some((request) => request.method === "add_lamp")).toBe(false);
});

test("LMP-P29 серверный вход страницы возвращает текущие заголовки и пустые props", async () => {
  const res = { setHeader: vi.fn() };
  expect(await getServerSideProps({ res })).toEqual({ props: {} });
  expect(Object.fromEntries(res.setHeader.mock.calls)).toEqual({
    "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=3600",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,DELETE,PATCH,POST,PUT",
  });
  expect(requests).toEqual([]);
});

test.each([
  ["начала", 0, "Время начала работы", false, "Укажите корректные дату и время начала работы"],
  [
    "окончания",
    1,
    "Время окончания работы",
    true,
    "Укажите корректные дату и время окончания работы",
  ],
])(
  "LMP-P30 ручной ввод несуществующего 31 ноября для %s работы блокирует POST активации",
  async (_field, index, label, acceptInPicker, message) => {
    desktopPickers();
    await openPage();
    fireEvent.click(screen.getByRole("button", { name: "Добавить активацию", exact: true }));
    await advance(250);
    await chooseNewActivationTime(0, 10);
    await chooseNewActivationTime(1, 11);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    async function interact(action) {
      let result;
      const pending = action().then(
        () => {
          result = { ok: true };
        },
        (error) => {
          result = { ok: false, error };
        },
      );
      // RTL drains a zero-delay timer after each gesture; advance Vitest's clock too.
      await settleUntil(
        () => result !== undefined,
        "Не завершилось пользовательское действие с подменёнными таймерами",
      );
      await pending;
      if (!result.ok) throw result.error;
    }
    const day = within(screen.getByRole("group", { name: label })).getByRole("spinbutton", {
      name: "Day",
      exact: true,
    });
    await interact(() => user.click(day));
    await interact(() => user.keyboard("31{Tab}"));
    await advance(0);
    if (acceptInPicker) {
      await interact(() =>
        user.click(screen.getAllByRole("button", { name: /Choose date/ })[index]),
      );
      await advance(250);
      await interact(() => user.click(screen.getByRole("button", { name: "OK", exact: true })));
      await advance(250);
    }

    fireEvent.click(screen.getByRole("button", { name: "Добавить", exact: true }));
    await advance(250);
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    await settleUntil(() => screen.queryByText(message, { exact: true }));
    expect(screen.getByText(message, { exact: true })).toBeVisible();
    expect(screen.getByRole("alert", { hidden: true })).toHaveTextContent(message);
    expect(screen.getByRole("heading", { name: "Добавление активации" })).toBeVisible();
    await advance(1000);
    expect(requests.filter((request) => request.method === "add_lamp_active")).toHaveLength(0);
    expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(1);
    expect(screen.queryByText("Успешно сохранено!")).not.toBeInTheDocument();
  },
);

test.each(
  ["успех", "ошибка", "ожидание"].flatMap((latestState) =>
    ["успех", "ошибка"].map((oldState) => [oldState, latestState]),
  ),
)(
  "LMP-P48 повтор настроек сохраняет последнее состояние: старый %s, актуальный %s",
  async (oldState, latestState) => {
    const old = deferred();
    const latest = deferred();
    const initialError = "Начальная загрузка настроек отклонена";
    const oldError = "Устаревшая ошибка настроек";
    const latestError = "Ошибка актуального повтора настроек";
    const currentTitle = "Актуальные настройки журнала";
    const oldTitle = "Устаревшие настройки журнала";
    const current = {
      ...bootstrap({ export_excel_access: 1 }),
      module_info: { name: currentTitle },
    };
    const previous = { ...bootstrap({ export_excel_access: 0 }), module_info: { name: oldTitle } };
    let attempts = 0;
    server.use(
      http.post(`${baseUrl}/get_all`, async ({ request }) => {
        await requestData(request);
        const attempt = ++attempts;
        if (attempt === 1) return HttpResponse.json({ data: { st: false, text: initialError } });
        if (attempt === 2) {
          await old.promise;
          return HttpResponse.json({
            data: oldState === "успех" ? previous : { st: false, text: oldError },
          });
        }
        if (attempt === 3) {
          await latest.promise;
          return HttpResponse.json({
            data: latestState === "ошибка" ? { st: false, text: latestError } : current,
          });
        }
        return HttpResponse.json({ data: current });
      }),
      http.post(`${baseUrl}/export_file_xls`, async ({ request }) => {
        await requestData(request);
        return new HttpResponse(new Uint8Array(0));
      }),
    );
    renderWithProviders(<JournalPage />);
    await settleUntil(() => screen.queryByText(initialError));
    await advance(1000);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    try {
      const refresh = screen.getByRole("button", { name: "Обновить данные" });
      await interactWithClock(() => user.click(refresh));
      await settleUntil(() => attempts === 2);
      expect(refresh).toHaveFocus();
      expect(screen.getByRole("progressbar")).toBeVisible();
      await interactWithClock(() => user.keyboard("{Enter}"));
      await settleUntil(() => attempts === 3);

      if (latestState === "ожидание") {
        old.resolve();
        await settleUntil(
          () => responses.filter((url) => url === `${baseUrl}/get_all`).length === 2,
        );
        await advance(600);
        await act(async () => {
          await setImmediate();
        });
        await advance(600);
        expect(
          screen.getByRole("progressbar", { hidden: true }),
          "Старый get_all скрыл индикатор незавершённого повтора",
        ).toBeVisible();
        expect(document.title).toBe("");
        expect(screen.queryByText(oldError, { exact: true })).not.toBeInTheDocument();
        expect(screen.queryByRole("heading", { name: oldTitle })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Скачать файл XLS" })).not.toBeInTheDocument();
        expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(0);
      } else {
        latest.resolve();
        if (latestState === "успех") {
          await settleUntil(() => screen.queryByRole("heading", { name: currentTitle }));
          await advance(500);
          await settleUntil(() => screen.queryByText(modelName(points[0])));
          await advance(1000);
          await interactWithClock(() => user.click(screen.getByRole("combobox")));
          await interactWithClock(() => user.keyboard("{End}{Enter}"));
          await advance(500);
          await settleUntil(() => screen.queryByText(modelName(points[1])));
          await advance(1000);
          fireEvent.click(screen.getByRole("button", { name: "Скачать файл XLS" }));
          await settleUntil(() => screen.queryByText("Не удалось скачать журнал"));
          await advance(1000);
        } else {
          await settleUntil(() => screen.queryByText(latestError));
          await advance(1000);
        }

        old.resolve();
        await settleUntil(
          () => responses.filter((url) => url === `${baseUrl}/get_all`).length === 3,
        );
        await advance(600);
        await act(async () => {
          await setImmediate();
        });
        await advance(600);
        expect(screen.queryByText(oldError)).not.toBeInTheDocument();
        expect(screen.queryByRole("heading", { name: oldTitle })).not.toBeInTheDocument();

        if (latestState === "успех") {
          expect(screen.getByRole("combobox")).toHaveTextContent(points[1].name);
          expect(screen.getByRole("heading", { name: currentTitle })).toBeVisible();
          expect(document.title).toBe(currentTitle);
          expect(screen.getByRole("button", { name: "Скачать файл XLS" })).toBeVisible();
          expect(screen.getByText(modelName(points[1]))).toBeVisible();
          expect(screen.getByRole("alert")).toHaveTextContent("Не удалось скачать журнал");
          expect(
            requests
              .filter((request) => request.method === "get_lamps")
              .map((request) => request.data.point_id),
          ).toEqual([6, "16"]);
        } else {
          expect(screen.getByRole("alert")).toHaveTextContent(latestError);
          expect(document.title).toBe("");
          expect(
            screen.queryByRole("button", { name: "Скачать файл XLS" }),
          ).not.toBeInTheDocument();
          expect(requests.filter((request) => request.method === "get_lamps")).toHaveLength(0);
          await interactWithClock(() =>
            user.click(screen.getByRole("button", { name: "Обновить данные" })),
          );
          await settleUntil(() => screen.queryByRole("heading", { name: currentTitle }));
          await advance(500);
          await settleUntil(() => screen.queryByText(modelName(points[0])));
          expect(attempts).toBe(4);
          expect(screen.getByRole("button", { name: "Скачать файл XLS" })).toBeVisible();
        }
      }
    } finally {
      old.resolve();
      latest.resolve();
      await settleUntil(
        () => responses.filter((url) => url === `${baseUrl}/get_all`).length === attempts,
      );
      await advance(1000);
    }
  },
);
