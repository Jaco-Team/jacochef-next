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
