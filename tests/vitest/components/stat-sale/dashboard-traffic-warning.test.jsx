import { expect, test } from "vitest";
import DashboardTrafficFunnelBlock from "@/components/stat_sale/dashboard/DashboardTrafficFunnelBlock";
import { renderWithProviders, screen } from "../../render";

const warning = "Данные о визитах за 12–14 декабря могут быть неполными.";
const data = {
  traffic: { rows: [{ key: "ads", name: "Реклама", visits: 125, orders: 25 }] },
  funnel: [{ key: "visits", name: "Визиты", visits: 125 }],
};

test("shows one warning for both tables without changing their values", () => {
  const { rerender } = renderWithProviders(<DashboardTrafficFunnelBlock data={data} />);
  const tableValues = () => screen.getAllByRole("table").map((table) => table.textContent);
  const original = tableValues();
  expect(original).toHaveLength(2);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();

  rerender(<DashboardTrafficFunnelBlock data={{ ...data, analytics_warning: warning }} />);
  expect(screen.getByRole("status")).toHaveTextContent(warning);
  expect(tableValues()).toEqual(original);

  rerender(<DashboardTrafficFunnelBlock data={{ ...data, analytics_warning: null }} />);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test.each(["", "   ", true, 42, { message: warning }, [warning]])(
  "ignores an empty or invalid analytics warning %#",
  (value) => {
    renderWithProviders(<DashboardTrafficFunnelBlock data={{ ...data, analytics_warning: value }} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  },
);

test.each([{ loading: true }, { error: "Ошибка загрузки" }, { data: { analytics_warning: warning } }])(
  "hides the warning while loading, on error or without tables %#",
  (props) => {
    renderWithProviders(<DashboardTrafficFunnelBlock data={{ ...data, analytics_warning: warning }} {...props} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  },
);
