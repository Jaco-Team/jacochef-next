import { expect, test, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, screen, waitFor } from "../../render";
import CompetitorCatalogTree from "@/components/competitor_parsers/CompetitorCatalogTree";

function offlineCatalog() {
  return vi.fn(async (action, data) => {
    if (action === "get_jaco_catalog") {
      return {
        st: true,
        cities: [{ id: 2, name: "Самара" }],
        default_city_id: 2,
        categories: [{ id: 10, parent_id: null, name: "Роллы" }],
        items: [{
          id: 101,
          name: "Калифорния с креветкой",
          category_id2: 10,
          price: 379,
          target_active: true,
          target_version: 0,
        }],
      };
    }
    if (action === "update_target_items") {
      return {
        st: true,
        items: data.changes.map((item) => ({
          item_id: item.item_id,
          target_active: item.active,
          target_version: 1,
        })),
      };
    }
    throw new Error(`Unexpected API action: ${action}`);
  });
}

test("read-only catalog keeps category browsing but disables both participation controls", async () => {
  const api = offlineCatalog();
  const onError = vi.fn();
  const user = userEvent.setup();
  renderWithProviders(<CompetitorCatalogTree api={api} onError={onError} />);

  const category = await screen.findByRole("checkbox", { name: "Участие категории Роллы" });
  expect(category).toBeDisabled();
  category.click();
  await user.click(screen.getByRole("button", { name: "Развернуть Роллы" }));
  const item = await screen.findByRole("checkbox", { name: "Участие товара Калифорния с креветкой" });
  expect(item).toBeDisabled();
  expect(item).toBeChecked();
  item.click();
  expect(api.mock.calls.every(([action]) => action === "get_jaco_catalog")).toBe(true);
  expect(onError).not.toHaveBeenCalled();
});

test("catalog editor can change participation and sends the current item version", async () => {
  const api = offlineCatalog();
  const onError = vi.fn();
  const user = userEvent.setup();
  renderWithProviders(<CompetitorCatalogTree api={api} onError={onError} canEdit />);

  expect(await screen.findByRole("checkbox", { name: "Участие категории Роллы" })).toBeEnabled();
  await user.click(screen.getByRole("button", { name: "Развернуть Роллы" }));
  const item = await screen.findByRole("checkbox", { name: "Участие товара Калифорния с креветкой" });
  expect(item).toBeEnabled();
  await user.click(item);
  await waitFor(() => expect(api).toHaveBeenCalledWith("update_target_items", {
    changes: [{ item_id: 101, active: false, expected_version: 0 }],
  }));
  await waitFor(() => expect(item).not.toBeChecked());
  expect(onError).not.toHaveBeenCalled();
});
