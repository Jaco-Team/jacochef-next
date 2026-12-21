import { expect, test, vi } from "vitest";
import SiteStepConversion from "@/components/site_step_conversion/SiteStepConversion";
import CartRankingTab from "@/components/site_step_conversion/CartRankingTab";
import { renderWithProviders, screen, fireEvent, within } from "../../render";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/src/hooks/useApi", () => ({ default: () => ({ api_laravel: api }) }));

const group = (visitors, listRevenue) => ({
  visitors, buyers: 2, orders: 2, revenue: 400, average_order: 200, buyer_conversion: 2 / visitors, revenue_per_visitor: 400 / visitors,
  list_buyers: listRevenue ? 1 : 0, list_revenue: listRevenue, list_revenue_per_visitor: listRevenue / visitors,
});
const effect = (delta, interval) => ({ treatment_minus_control: delta, absolute_ci: interval, relative_lift_percent: delta * 10, adjusted: true });
const comparison = (list, listInterval) => ({
  list_revenue_per_visitor: effect(list, listInterval),
  average_order: effect(-3, [-40, 34]),
  revenue_per_visitor: effect(1, [-20, 22]),
  cart_at_enrollment: { control: 900, treatment: 912, treatment_minus_control: 12, absolute_ci95: [-30, 54], missing_visitors: 0 },
});
const report = {
  experiment: "cart_ranking_v2",
  host: "jacofood.ru",
  arms: ["control", "revenue", "complements", "premium"],
  confidence: 0.95,
  correction: "holm",
  sample_ratio: {
    expected_share: 0.25, shares: { control: 0.25, revenue: 0.25, complements: 0.25, premium: 0.25 },
    chi_square: 0, p_value: 1, threshold: 0.001, mismatch: false,
  },
  progress: { started_at: "2026-12-11 12:00:00", elapsed_days: 2, target_days: 35, completed_orders: 640, target_orders: 28400, targets_reached: true },
  groups: { control: group(100, 0), revenue: group(100, 1500), complements: group(100, 300), premium: group(100, 0) },
  comparisons: { revenue: comparison(15, [4, 26]), complements: comparison(3, [-5, 11]), premium: comparison(-6, [-12, -1]) },
  cart_changes: null,
};

test("opens the four-group test from the page and compares every order with the current one", async () => {
  api.mockImplementation(async (method) => {
    if (method === "get_recommendations") return { st: false, text: "нет" };
    if (method === "get_cart_ranking_experiment") return { st: true, report, ai_comment: null };
    return { st: true };
  });
  renderWithProviders(<SiteStepConversion />);
  fireEvent.click(screen.getByRole("button", { name: "Рекомендации" }));
  fireEvent.click(screen.getByRole("tab", { name: "A/B/C/D корзины" }));
  expect(await screen.findByText("Сравнение с группой A")).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith("get_cart_ranking_experiment", {});
  expect(screen.queryByRole("button", { name: "Сегодня" })).not.toBeInTheDocument();
  expect(screen.getAllByText("B · По ожидаемой выручке")).toHaveLength(2);
  expect(screen.getAllByText("A · Текущий порядок")).toHaveLength(1);
  expect(screen.getAllByText("D · Дорогие выше")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Открыть предыдущий тест" })).not.toBeInTheDocument();

  const listRow = screen.getAllByText("Выручка из ленты на посетителя")[0].closest("tr");
  expect(listRow).toHaveTextContent(/\+15,00\s₽ \(\+150,00\s%\)/);
  expect(listRow).toHaveTextContent(/от \+4,00\s₽ до \+26,00\s₽/);
  expect(within(listRow).getByText("Рост")).toBeInTheDocument();
  expect(within(listRow).getByText("Снижение")).toBeInTheDocument();
  expect(screen.getByText("Корзина при назначении группы").closest("tr")).toHaveTextContent(/\+12,00\s₽/);
  expect(screen.getByText(/поправкой Холма.*не больше 5,0%/)).toBeInTheDocument();
  expect(screen.getByText("Доли в норме")).toBeInTheDocument();
  expect(screen.getByText("A — 25,0%, B — 25,0%, C — 25,0%, D — 25,0%")).toBeInTheDocument();
  expect(screen.getByText("Выручка из ленты").closest("tr")).toHaveTextContent(/1\s500,00\s₽/);
  expect(screen.queryByText("Товары из ленты: дополняют или заменяют")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("tab", { name: "A/B корзины" }));
  expect(api).toHaveBeenCalledWith("get_cart_recommendation_experiment", {});
});

test("hides growth chips while the test is preliminary and shows cart changes for all four groups", async () => {
  api.mockReset();
  const changes = orders => ({
    orders,
    with_recommended: { orders: 1, replaced: 0, replaced_share: 0, average_recommended: 150, average_removed: 0, average_growth: 150 },
    dropped_recommended: { orders: 0 },
    without_recommended: { orders: orders - 1, replaced: 1, replaced_share: 1 / (orders - 1), average_removed: 90, average_growth: 10 },
  });
  api.mockResolvedValue({ st: true, report: {
    ...report,
    progress: { ...report.progress, targets_reached: false },
    cart_changes: { control: changes(5), revenue: changes(6), complements: changes(7), premium: changes(8) },
  } });
  renderWithProviders(<CartRankingTab />);
  expect(await screen.findByText("Предварительно: ориентиры теста ещё не набраны")).toBeInTheDocument();
  expect(screen.queryByText("Рост")).not.toBeInTheDocument();
  expect(screen.getByText("Заказы с покупкой из ленты").closest("tr")).toHaveTextContent(/1 из 51 из 61 из 71 из 8$/);
});

test("rejects a two-group answer and shows the empty state on retry", async () => {
  api.mockReset();
  api.mockResolvedValueOnce({ st: true, report: { ...report, experiment: "cart_set_addon_v1" } })
    .mockResolvedValueOnce({ st: true, report: {
      ...report,
      groups: Object.fromEntries(Object.keys(report.groups).map(key => [key, { ...report.groups[key], visitors: 0 }])),
    } });
  renderWithProviders(<CartRankingTab />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Сервер вернул неполный отчёт.");
  fireEvent.click(screen.getByRole("button", { name: "Повторить загрузку" }));
  expect(await screen.findByText("Пока нет участников A/B/C/D-теста порядка ленты.")).toBeInTheDocument();
});

test("requests the AI comment for this test and shows a verdict for each group", async () => {
  api.mockReset();
  api.mockImplementation(async (method) => {
    if (method === "get_cart_ranking_experiment") return { st: true, report, ai_comment: null };
    if (method === "get_cart_recommendation_comment") {
      return { st: true, ai_comment: {
        verdict: "unclear", verdicts: { revenue: "better", complements: "unclear", premium: "worse" },
        headline: "B лучше A, D хуже.", details: ["1", "2", "3", "4"], recommendation: null,
        generated_at: "2026-12-13 10:00:00", based_on: { completed_orders: 640, elapsed_days: 2, targets_reached: true }, model: null,
      } };
    }
    return { st: true };
  });
  renderWithProviders(<CartRankingTab />);
  fireEvent.click(await screen.findByRole("button", { name: "Получить комментарий ИИ" }));
  expect(await screen.findByText("B лучше A, D хуже.")).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith("get_cart_recommendation_comment", { experiment: "cart_ranking_v2" });
  expect(screen.getByText("B — лучше")).toBeInTheDocument();
  expect(screen.getByText("C — пока не ясно")).toBeInTheDocument();
  expect(screen.getByText("D — хуже")).toBeInTheDocument();
});

test("keeps the active and archived D labels and AI requests separate", async () => {
  api.mockReset();
  const current = { ...report, experiment: "cart_ranking_v3" };
  const archived = { ...report, progress: { ...report.progress, stopped_at: "2026-12-14 17:00:00" } };
  api.mockImplementation(async (method, params) => {
    if (method === "get_cart_ranking_experiment") return { st: true, report: params.experiment ? archived : current };
    return { st: false, text: "Комментарий недоступен" };
  });
  renderWithProviders(<CartRankingTab />);
  expect(await screen.findAllByText("D · По покупкам из ленты")).toHaveLength(2);
  expect(screen.getByText(/D сохраняет состав и первую позицию A/)).toHaveTextContent("порядок учитывает выручку");
  expect(screen.queryByText(/сначала идут дорогие/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Получить комментарий ИИ" }));
  expect(await screen.findByText("Комментарий недоступен")).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith("get_cart_recommendation_comment", { experiment: "cart_ranking_v3" });

  fireEvent.click(screen.getByRole("button", { name: "Открыть предыдущий тест" }));
  expect(await screen.findAllByText("D · Дорогие выше")).toHaveLength(2);
  expect(api).toHaveBeenCalledWith("get_cart_ranking_experiment", { experiment: "cart_ranking_v2" });
  expect(screen.getByText(/Тест остановлен 14\.12\.2026 17:00/)).toHaveTextContent("изменился алгоритм группы D");
  expect(screen.queryByText("Комментарий недоступен")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Получить комментарий ИИ" }));
  expect(await screen.findByText("Комментарий недоступен")).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith("get_cart_recommendation_comment", { experiment: "cart_ranking_v2" });

  fireEvent.click(screen.getByRole("button", { name: "Вернуться к текущему тесту" }));
  expect(await screen.findAllByText("D · По покупкам из ленты")).toHaveLength(2);
  expect(api).toHaveBeenLastCalledWith("get_cart_ranking_experiment", {});
});

test("warns when the groups fill unevenly and waits for enough participants", async () => {
  api.mockReset();
  api.mockResolvedValueOnce({ st: true, report: { ...report, sample_ratio: {
    ...report.sample_ratio, shares: { control: 0.4, revenue: 0.2, complements: 0.2, premium: 0.2 }, chi_square: 60, p_value: 1e-12, mismatch: true,
  } } }).mockResolvedValueOnce({ st: true, report: { ...report, sample_ratio: { ...report.sample_ratio, chi_square: null, p_value: null } } });
  const { unmount } = renderWithProviders(<CartRankingTab />);
  expect(await screen.findByText("Группы неравные")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(/A — 40,0%.*сравнениям групп пока доверять нельзя/);
  unmount();
  renderWithProviders(<CartRankingTab />);
  expect(await screen.findByText("Пока не проверить")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
