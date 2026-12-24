import { beforeEach, expect, test, vi } from "vitest";
import StatSaleTabSales from "@/components/stat_sale/sales/StatSaleTabSales";
import { fireEvent, renderWithProviders, screen, waitFor, within } from "../../render";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/src/api_new", () => ({ api_laravel: api }));
vi.mock("@/components/stat_sale/dashboard/DashboardTrendChart", () => ({
  default: ({ metric, points }) => <div data-testid="chart">{`${metric}:${points.length}`}</div>,
  TrendLegend: ({ currentLabel, prevLabel }) => <div>{`${currentLabel} / ${prevLabel}`}</div>,
}));

const POINTS = [
  { id: 1, base: "jaco_rolls_1", name: "Тольятти, Ленинградская 47", city_id: 1 },
  { id: 2, base: "jaco_rolls_2", name: "Тольятти, Ворошилова 12а", city_id: 1 },
];
const TITLES = {
  efficiency: "Эффективность",
  orders: "Заказы",
  rolls: "Роллы",
  pizza: "Пицца",
  dishes: "Блюда",
};
const metrics = (value) =>
  Object.fromEntries(Object.keys(TITLES).map((key) => [key, { fact: value, target: 100, efficiency: value, mom: 1, yoy: -2 }]));
const makeBlock = (key, title, rating, days = 3) => ({
  key,
  type: key.split(":")[0],
  title,
  cards: Object.entries(TITLES).map(([metric, name]) => ({
    key: metric,
    title: name,
    fact: 40,
    target: metric === "efficiency" ? null : 100,
    progress: metric === "efficiency" ? null : 40,
    mom: 1,
    yoy: -2,
    rating_by: "efficiency",
  })),
  chart: { granularity: days === 1 ? "month" : "day", points: Array.from({ length: days }, () => ({})) },
  rating,
});
const REPORT = {
  st: true,
  period: {
    date_start: "2026-12-01",
    date_end: "2026-12-03",
    yoy: { date_start: "2025-12-01", date_end: "2025-12-03" },
  },
  blocks: [
    makeBlock("city:1", "Тольятти", {
      type: "cafes",
      rows: [
        { key: "cafe:2", id: 2, name: "Ворошилова 12а", metrics: metrics(30) },
        { key: "cafe:1", id: 1, name: "Ленинградская 47", metrics: metrics(50) },
      ],
    }),
    makeBlock("cafe:1", "Тольятти, Ленинградская 47", null),
  ],
};

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback) {
        this.callback = callback;
      }
      observe() {
        this.callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
});

const cards = (region) => within(within(region).getByRole("group", { name: "Ключевые показатели" }));

test("loads the report once and shows a rating only for the city", async () => {
  api.mockResolvedValue({ data: REPORT });
  renderWithProviders(<StatSaleTabSales points={POINTS} openAlert={vi.fn()} />);

  const city = await screen.findByRole("region", { name: "Тольятти" });
  const cafe = screen.getByRole("region", { name: "Тольятти, Ленинградская 47" });

  expect(api).toHaveBeenCalledTimes(1);
  expect(api.mock.calls[0].slice(0, 2)).toEqual(["stat_sale", "get_sales_report"]);
  expect(api.mock.calls[0][2]).toMatchObject({ points: [{ id: 1 }, { id: 2 }] });
  expect(api.mock.calls[0][2]).not.toHaveProperty("sources");

  expect(cards(city).getAllByRole("button")).toHaveLength(5);
  expect(within(city).getByText("Ленинградская 47").compareDocumentPosition(within(city).getByText("Ворошилова 12а"))).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(within(cafe).queryByRole("table")).not.toBeInTheDocument();
  expect(within(city).getByText("1–3 дек 2026 / 1–3 дек 2025")).toBeInTheDocument();
});

test("a card switches only its own block", async () => {
  api.mockResolvedValue({ data: REPORT });
  renderWithProviders(<StatSaleTabSales points={POINTS} openAlert={vi.fn()} />);
  const city = await screen.findByRole("region", { name: "Тольятти" });
  const cafe = screen.getByRole("region", { name: "Тольятти, Ленинградская 47" });

  fireEvent.click(cards(city).getByRole("button", { name: /Блюда/ }));

  expect(within(city).getByTestId("chart")).toHaveTextContent("dishes:3");
  expect(within(cafe).getByTestId("chart")).toHaveTextContent("efficiency:3");
});

test("grouping reloads only one block and survives a new report", async () => {
  api.mockImplementation(async (_, __, payload) => ({
    data: payload.block
      ? { ...REPORT, blocks: [makeBlock(payload.block, "Тольятти", null, 1)] }
      : REPORT,
  }));
  renderWithProviders(<StatSaleTabSales points={POINTS} openAlert={vi.fn()} />);
  const city = await screen.findByRole("region", { name: "Тольятти" });

  fireEvent.mouseDown(within(city).getByRole("combobox"));
  fireEvent.click(await screen.findByRole("option", { name: "По месяцам" }));

  await waitFor(() => expect(within(city).getByTestId("chart")).toHaveTextContent("efficiency:1"));
  expect(api).toHaveBeenCalledTimes(2);
  expect(api.mock.calls[1][2]).toMatchObject({ block: "city:1", granularity: "month" });

  fireEvent.click(screen.getByRole("button", { name: "Показать" }));
  await waitFor(() => expect(api).toHaveBeenCalledTimes(4));
  expect(api.mock.calls[2][2]).not.toHaveProperty("block");
  expect(api.mock.calls[3][2]).toMatchObject({ block: "city:1", granularity: "month" });
});

test("shows the server error instead of an empty page", async () => {
  api.mockResolvedValue({ data: { st: false, text: "Нет доступа к отчёту «Продажи»" } });
  const openAlert = vi.fn();
  renderWithProviders(<StatSaleTabSales points={POINTS} openAlert={openAlert} />);

  expect(await screen.findByText("Нет доступа к отчёту «Продажи»")).toBeInTheDocument();
  expect(openAlert).toHaveBeenCalledWith(false, "Нет доступа к отчёту «Продажи»");
});
