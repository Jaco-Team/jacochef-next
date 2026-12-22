import userEvent from "@testing-library/user-event";
import dayjs from "dayjs";
import { expect, test, vi } from "vitest";
import { act, fireEvent, renderWithProviders, screen } from "../../render";
import LampsModalAdd from "@/components/journal_of_work_of_bactericidal_lamps/Lamps_Modal_Add";
import LampsModalReplace from "@/components/journal_of_work_of_bactericidal_lamps/Lamps_Modal_Replace";

const activeLamp = { id: 6, number: 3, name: "УФ Дезар 3", resource: 10800, place: "Зона пиццы" };
const restorableLamp = { id: 4, number: 5, name: "РБ-18-Я-ФП", resource: 9000, place: "Кухня" };

function openAdd(overrides = {}) {
  const props = {
    open: true,
    onClose: vi.fn(),
    add: vi.fn(),
    lampEdit: null,
    fullScreen: false,
    showAlert: vi.fn(),
    activeLamps: [activeLamp],
    restorableLamps: [restorableLamp],
    onReplace: vi.fn(),
    onRestore: vi.fn(),
    ...overrides,
  };
  return { ...renderWithProviders(<LampsModalAdd {...props} />), props };
}

function openReplace(overrides = {}) {
  const props = {
    open: true,
    onClose: vi.fn(),
    lamp: activeLamp,
    canEditPastDate: false,
    replace: vi.fn(),
    fullScreen: false,
    showAlert: vi.fn(),
    ...overrides,
  };
  return { ...renderWithProviders(<LampsModalReplace {...props} />), props };
}

test("LAM-R01 new lamp form asks to confirm an extra lamp before saving", async () => {
  const { props } = openAdd();
  const user = userEvent.setup();
  const save = screen.getByRole("button", { name: "Сохранить", exact: true });
  expect(screen.getByText("Это замена старой лампы?")).toBeVisible();
  expect(save).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: /Это дополнительная лампа, в кафе их станет 2/ }));
  expect(save).toBeEnabled();
  await user.click(save);
  expect(props.add).toHaveBeenCalledTimes(1);
});

test("LAM-R02 replace and restore buttons hand the chosen lamp to the page", async () => {
  const { props } = openAdd();
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Заменить", exact: true }));
  expect(props.onReplace).toHaveBeenCalledExactlyOnceWith(activeLamp);
  await user.click(screen.getByRole("button", { name: "Вернуть в журнал", exact: true }));
  expect(props.onRestore).toHaveBeenCalledExactlyOnceWith(restorableLamp);
  expect(props.add).not.toHaveBeenCalled();
});

test("LAM-R03 editing a lamp shows neither the replace hint nor the confirmation", () => {
  openAdd({ lampEdit: activeLamp });
  expect(screen.queryByText("Это замена старой лампы?")).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
});

test.each(["Сохранить", "Вернуть в журнал"])(
  "LAM-R07 a pending %s locks all actions in the new lamp dialog",
  async (action) => {
    let resolve;
    const pending = new Promise((done) => (resolve = done));
    const { props } = openAdd({ onEdit: vi.fn() });
    props.add.mockReturnValue(pending);
    props.onRestore.mockReturnValue(pending);
    fireEvent.click(screen.getByRole("checkbox", { name: /Это дополнительная лампа/ }));
    const trigger = screen.getByRole("button", { name: action });
    act(() => {
      trigger.click();
      trigger.click();
    });
    const actions = ["Сохранить", "Вернуть в журнал", "Изменить", "Заменить"].map((name) =>
      screen.getByRole("button", { name }),
    );
    for (const button of actions) {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    }
    expect(props.add).toHaveBeenCalledTimes(action === "Сохранить" ? 1 : 0);
    expect(props.onRestore).toHaveBeenCalledTimes(action === "Вернуть в журнал" ? 1 : 0);
    expect(props.onEdit).not.toHaveBeenCalled();
    expect(props.onReplace).not.toHaveBeenCalled();
    await act(async () => resolve());
    for (const button of actions) expect(button).toBeEnabled();
  },
);

test("LAM-R04 cafe without active lamps saves a new lamp without confirmation", () => {
  openAdd({ activeLamps: [], restorableLamps: [] });
  expect(screen.queryByText("Это замена старой лампы?")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
});

test("LAM-R05 replacement sends the lamp and today's date by default", async () => {
  const { props } = openReplace();
  const user = userEvent.setup();
  expect(screen.getByText("№3 · Зона пиццы")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Заменить лампу", exact: true }));
  expect(props.replace).toHaveBeenCalledExactlyOnceWith({
    lamp_id: 6,
    date: dayjs().format("YYYY-MM-DD"),
  });
});

test.each([
  [true, "2026-11-25 15:00:00.000", 25],
  [false, "2026-11-25 15:00:00.000", 29],
  [false, "2026-11-30 15:00:00.000", 30],
  [false, null, 29],
])("LAM-R08 date picker respects permissions %s and installation %s", async (canEditPastDate, installed_at, first) => {
  vi.setSystemTime(new Date(2026, 10, 30, 16));
  openReplace({ canEditPastDate, lamp: { ...activeLamp, installed_at } });
  fireEvent.click(screen.getByRole("button", { name: /Выберите дату/ }));
  expect(await screen.findByRole("gridcell", { name: String(first - 1) })).toBeDisabled();
  expect(screen.getByRole("gridcell", { name: String(first) })).toBeEnabled();
});

test("LAM-R06 replacement is blocked while the previous request is pending", async () => {
  let resolve;
  const replace = vi.fn(() => new Promise((done) => (resolve = done)));
  openReplace({ replace });
  const user = userEvent.setup();
  const button = screen.getByRole("button", { name: "Заменить лампу", exact: true });
  await user.click(button);
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(replace).toHaveBeenCalledTimes(1);
  await act(async () => resolve());
  expect(button).toBeEnabled();
});
