import { expect, test, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, screen, waitFor } from "../../render";
import CompetitorItemComparison from "@/components/competitor_parsers/CompetitorItemComparison";

test("manual selection sends the exact archive reference returned by the catalog", async () => {
  const reference = {
    storage: "archive", source_id: 5, date: "2026-12-10", count: 1,
    max_id: 900, archive_run_id: 11, fingerprint: "a".repeat(64),
  };
  const item = { id: 10, name: "Картофель фри", composition: "картофель", weight: 100, price: 110 };
  const detail = {
    st: true, item,
    competitors: [{ source_id: 5, source_name: "Конкурент", source_code: "vendor", can_select: true, offer: null }],
  };
  const option = {
    id: 900, name: "Картофель фри", price: 120, currency: "RUB", weight: "100 г",
    composition: "картофель", snapshot_reference: reference,
    comparison_eligibility: { status: "eligible", reasons: [] },
  };
  const api = vi.fn(async (action) => {
    if (action === "get_item_competitors" || action === "set_manual_match") return detail;
    if (action === "get_match_catalog") return { st: true, items: [option], expected_match_id: null, has_more: false };
    throw new Error(`Unexpected API action: ${action}`);
  });
  const onError = vi.fn();
  const onChanged = vi.fn();
  const user = userEvent.setup();
  renderWithProviders(<CompetitorItemComparison api={api} cityId={2} row={{ item }}
    onError={onError} onChanged={onChanged} onHistory={vi.fn()} canMatch />);
  await user.click(await screen.findByRole("button", { name: "Показать все" }));
  await user.click(await screen.findByRole("button", { name: "Выбрать" }));
  await user.click(screen.getByRole("combobox", { name: "Товар конкурента" }));
  await user.click(await screen.findByRole("option", { name: /Картофель фри/ }));
  await user.click(screen.getByRole("button", { name: "Сохранить" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("set_manual_match", {
    city_id: 2, item_id: 10, source_id: 5, snapshot_item_id: 900,
    expected_match_id: null, snapshot_reference: reference,
  }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  expect(onError).not.toHaveBeenCalled();
});
