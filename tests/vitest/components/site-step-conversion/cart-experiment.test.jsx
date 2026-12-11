import { expect, test, vi } from "vitest";
import SiteStepConversion from "@/components/site_step_conversion/SiteStepConversion";
import RecommendationsTab from "@/components/site_step_conversion/RecommendationsTab";
import { renderWithProviders, screen, fireEvent } from "../../render";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/src/hooks/useApi", () => ({ default: () => ({ api_laravel: api }) }));

const group = { visitors: 3, buyers: 2, orders: 2, revenue: 400, average_order: 200, buyer_conversion: 2 / 3, revenue_per_visitor: 400 / 3 };
const effect = { absolute_ci95: [1, 5], relative_lift_percent: 1.5 };
const report = {
  experiment: "cart_set_addon_v1",
  host: "jacofood.ru",
  control: group,
  treatment: { ...group, revenue: 406, average_order: 203, revenue_per_visitor: 406 / 3 },
  effects: { average_order: effect, revenue_per_visitor: effect },
  treatment_minus_control: { average_order: 3, revenue_per_visitor: 2 },
  progress: { started_at: "2026-12-05 09:30:00", elapsed_days: 1, target_days: 35, completed_orders: 4, target_orders: 28400, targets_reached: false },
};

test("opens the lifetime cart experiment through the page, independently of the period selected for the old report", async () => {
  api.mockImplementation(async (method) => {
    if (method === "get_recommendations" || method === "get_cart_recommendation_experiment") return { st: true, report };
    return { st: true };
  });
  renderWithProviders(<SiteStepConversion />);
  fireEvent.click(screen.getByRole("button", { name: "Рекомендации" }));
  expect(await screen.findByText("Без рекомендаций")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Сегодня" }));
  fireEvent.click(screen.getByRole("tab", { name: "A/B корзины" }));
  expect(await screen.findByText("A · Текущая выдача")).toBeInTheDocument();
  expect(screen.getByText("B · Дополнение до 300 ₽")).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith("get_cart_recommendation_experiment", {});
  expect(screen.queryByRole("button", { name: "Сегодня" })).not.toBeInTheDocument();
  expect(screen.getByText(/4 из 28\s400/)).toBeInTheDocument();
  expect(screen.getByText(/1 из 35/)).toBeInTheDocument();
  expect(screen.getAllByText("Предварительная оценка")).toHaveLength(2);
  expect(screen.queryByText("Рост")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Отчёт" }));
  expect(await screen.findByText("Без рекомендаций")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Сегодня" })).toBeInTheDocument();
});

test("rejects a response without cart progress and displays the zero-participant state on retry", async () => {
  api.mockReset();
  api.mockResolvedValueOnce({ st: true, report: { ...report, progress: null } })
    .mockResolvedValueOnce({ st: true, report: {
      ...report,
      control: { ...group, visitors: 0 },
      treatment: { ...group, visitors: 0 },
      progress: { ...report.progress, started_at: null, elapsed_days: 0, completed_orders: 0 },
    } });
  renderWithProviders(<RecommendationsTab view="cart" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Сервер вернул неполный отчёт.");
  fireEvent.click(screen.getByRole("button", { name: "Повторить загрузку" }));
  expect(await screen.findByText("Пока нет участников A/B-теста корзины.")).toBeInTheDocument();
  expect(screen.getByText(/0 из 28\s400/)).toBeInTheDocument();
});

test("shows whether recommended items replace part of the cart, next to orders without them", async () => {
  api.mockReset();
  const changes = (orders, withRec, without) => ({
    orders,
    with_recommended: withRec,
    dropped_recommended: { orders: 2 },
    without_recommended: without,
  });
  api.mockResolvedValue({ st: true, report: { ...report, cart_changes: {
    control: changes(40,
      { orders: 10, replaced: 5, replaced_share: 0.5, average_recommended: 340, average_removed: 414.2, average_growth: 271.8 },
      { orders: 28, replaced: 7, replaced_share: 0.25, average_removed: 286, average_growth: 59.6 }),
    treatment: changes(12,
      { orders: 0, replaced: 0, replaced_share: null, average_recommended: null, average_removed: null, average_growth: null },
      { orders: 10, replaced: 3, replaced_share: 0.3, average_removed: 272, average_growth: -44 }),
  } } });
  renderWithProviders(<RecommendationsTab view="cart" />);
  expect(await screen.findByText("Товары из ленты: дополняют или заменяют")).toBeInTheDocument();
  expect(screen.getByText("10 из 40")).toBeInTheDocument();
  expect(screen.getByText("50,0% (5 из 10)")).toBeInTheDocument();
  expect(screen.getByText("25,0% (7 из 28)")).toBeInTheDocument();
  expect(screen.getByText(/414,20\s₽/)).toBeInTheDocument();
  expect(screen.getByText(/\+271,80\s₽/)).toBeInTheDocument();
  expect(screen.getByText(/-44,00\s₽/)).toBeInTheDocument();
  expect(screen.getByText("Добавили из ленты, но потом убрали").closest("tr")).toHaveTextContent(/убрали\s*2\s*2$/);
});

test("hides the cart change block when the server does not send it", async () => {
  api.mockReset();
  api.mockResolvedValue({ st: true, report });
  renderWithProviders(<RecommendationsTab view="cart" />);
  expect(await screen.findByText("A · Текущая выдача")).toBeInTheDocument();
  expect(screen.queryByText("Товары из ленты: дополняют или заменяют")).not.toBeInTheDocument();
});

const savedComment = {
  verdict: "unclear",
  headline: "B пока немного хуже A, но разница может быть случайной.",
  details: ["Прошло 5 дней из 35.", "Средний чек ниже на 30 ₽."],
  recommendation: "Продолжить тест.",
  generated_at: "2026-12-11 10:04:36",
  based_on: { completed_orders: 4591, elapsed_days: 5, targets_reached: false },
  model: "deepseek-v4.1-flash",
};

test("shows the saved AI comment with the report and refreshes it on request", async () => {
  api.mockReset();
  api.mockImplementation(async (method) => {
    if (method === "get_cart_recommendation_experiment") return { st: true, report, ai_comment: savedComment };
    if (method === "get_cart_recommendation_comment") {
      return { st: true, ai_comment: { ...savedComment, verdict: "worse", headline: "B хуже A.", based_on: { ...savedComment.based_on, targets_reached: true } } };
    }
    return { st: true };
  });
  renderWithProviders(<RecommendationsTab view="cart" />);
  expect(await screen.findByText(savedComment.headline)).toBeInTheDocument();
  expect(screen.getByText("Пока не ясно")).toBeInTheDocument();
  expect(screen.getByText("Предварительно")).toBeInTheDocument();
  expect(screen.getByText("Средний чек ниже на 30 ₽.")).toBeInTheDocument();
  expect(screen.getByText(/По данным на 11\.12\.2026 10:04 · 4\s591 заказов/)).toBeInTheDocument();
  expect(api).not.toHaveBeenCalledWith("get_cart_recommendation_comment", {});
  fireEvent.click(screen.getByRole("button", { name: "Обновить комментарий" }));
  expect(await screen.findByText("B хуже A.")).toBeInTheDocument();
  expect(screen.getByText("Хуже")).toBeInTheDocument();
  expect(screen.queryByText("Предварительно")).not.toBeInTheDocument();
  expect(api).toHaveBeenCalledWith("get_cart_recommendation_comment", {});
});

test("asks for the first AI comment and shows the server refusal", async () => {
  api.mockReset();
  api.mockImplementation(async (method) => {
    if (method === "get_cart_recommendation_experiment") return { st: true, report, ai_comment: null };
    if (method === "get_cart_recommendation_comment") return { st: false, text: "Комментарий уже готовится, обновите страницу через минуту" };
    return { st: true };
  });
  renderWithProviders(<RecommendationsTab view="cart" />);
  fireEvent.click(await screen.findByRole("button", { name: "Получить комментарий ИИ" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Комментарий уже готовится, обновите страницу через минуту");
  expect(screen.getByRole("button", { name: "Получить комментарий ИИ" })).toBeEnabled();
});
