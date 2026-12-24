import { expect, test } from "vitest";
import PaymentsTab from "@/components/site_step_conversion/PaymentsTab";
import { renderWithProviders, screen, within } from "../../render";

const group = (variant, overrides = {}) => ({
  variant, exposed_buyers: 2300, sbp_payments: 800, paid_buyers: 1550, sbp_per_100: 34.78, conversion: 67.39,
  ordered_buyers: 1990, order_conversion: 86.52, offline_only_buyers: 430, offline_only_share: 18.7,
  online_orders: 2080, unpaid_online_orders: 460, unpaid_online_share: 22.12, completed_orders: 2030, average_check: 2078,
  ...overrides,
});
const report = (experiment, overrides = {}) => ({
  experiment,
  window_days: 7,
  groups: [group("control"), group("treatment", { sbp_payments: 990, sbp_per_100: 43.04, average_check: 2102 })],
  sample_ratio: { expected_share: 0.5, shares: { control: 0.5, treatment: 0.5 }, chi_square: 0, p_value: 1, threshold: 0.001, mismatch: false },
  comparisons: {
    sbp_per_100: { treatment_minus_control: 8.26, absolute_ci: [5.4, 11.12], p_value: 0 },
    conversion: { treatment_minus_control: 1.6, absolute_ci: [-1.1, 4.3], p_value: 0.24 },
    order_conversion: { treatment_minus_control: -2.5, absolute_ci: [-4.6, -0.4], p_value: 0.02 },
  },
  ...overrides,
});
const rowOf = (card, label) => within(card).getByText(label).closest("tr");
const cardOf = (title) => {
  let element = screen.getByText(title);
  while (element && !element.querySelector("table")) element = element.parentElement;
  return element;
};

test("shows both finished SBP tests with differences and their outcomes", () => {
  renderWithProviders(
    <PaymentsTab
      showSbpExperiment
      data={{
        sbp_default_experiment: report("sbp_default_v1", { stopped_at: "2026-12-24 17:00:00" }),
        sbp_experiment: report("sbp_priority_v1", { stopped_at: "2026-12-12 09:14:00" }),
      }}
    />,
  );
  const current = cardOf("Тест: СБП выбрана заранее");
  expect(within(current).getByText("СБП заранее (тест)")).toBeInTheDocument();
  expect(rowOf(current, "Оплаты СБП на 100 участников")).toHaveTextContent(/43,04 \(990\)/);
  const sbp = rowOf(current, "Оплаты СБП на 100 участников");
  expect(sbp).toHaveTextContent(/\+8,26/);
  expect(sbp).toHaveTextContent(/от \+5,4 до \+11,12/);
  expect(within(sbp).getByText("Рост")).toBeInTheDocument();
  const ordered = rowOf(current, "Заказали с любой оплатой");
  expect(ordered).toHaveTextContent(/86,5% \(1\s990\)/);
  expect(ordered).toHaveTextContent(/[−-]2,5 п\.п\./);
  expect(within(ordered).getByText("Снижение")).toBeInTheDocument();
  expect(within(rowOf(current, "Оплатили онлайн")).queryByText(/Рост|Снижение/)).not.toBeInTheDocument();
  expect(rowOf(current, "Онлайн-заказы без оплаты")).toHaveTextContent(/22,1% \(460 из 2\s080\)/);
  expect(rowOf(current, "Средний чек")).toHaveTextContent(/2\s102\s₽/);
  expect(within(current).getByText("Доли в норме")).toBeInTheDocument();
  expect(screen.getByText("Завершён 12.12.2026: СБП выше карты у всех")).toBeInTheDocument();
  expect(screen.getByText("Завершён 24.12.2026: СБП выбрана заранее у всех")).toBeInTheDocument();
  expect(within(current).getByText(/В онлайн-оплаты не входит оплата при получении/)).toBeInTheDocument();
});

test("hides finished tests without participants", () => {
  const empty = (experiment) => report(experiment, {
    groups: [group("control", { exposed_buyers: 0 }), group("treatment", { exposed_buyers: 0 })],
  });
  renderWithProviders(
    <PaymentsTab showSbpExperiment data={{ sbp_default_experiment: empty("sbp_default_v1"), sbp_experiment: empty("sbp_priority_v1") }} />,
  );
  expect(screen.queryByText("Тест: СБП выбрана заранее")).not.toBeInTheDocument();
  expect(screen.queryByText("Тест: СБП выше карты")).not.toBeInTheDocument();
});

test("reads the earlier report shape without new fields", () => {
  const old = {
    experiment: "sbp_priority_v1",
    window_days: 7,
    groups: [
      { variant: "control", exposed_buyers: 10, sbp_payments: 3, paid_buyers: 6, sbp_per_100: 30, conversion: 60 },
      { variant: "treatment", exposed_buyers: 10, sbp_payments: 5, paid_buyers: 7, sbp_per_100: 50, conversion: 70 },
    ],
  };
  renderWithProviders(<PaymentsTab showSbpExperiment data={{ sbp_experiment: old }} />);
  const card = cardOf("Тест: СБП выше карты");
  expect(within(card).queryByText("Разница")).not.toBeInTheDocument();
  expect(rowOf(card, "Оплатили онлайн")).toHaveTextContent(/70,0% \(7\)/);
  expect(rowOf(card, "Средний чек")).toHaveTextContent("—");
  expect(within(card).queryByText("Доли в норме")).not.toBeInTheDocument();
});
