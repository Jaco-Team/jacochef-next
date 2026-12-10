import { beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, screen, waitFor, within } from "../../render.jsx";
import StaffScheduleEmployeePanel, {
  isAbsenceDraftComplete,
} from "@/components/staff_schedule/modals/StaffScheduleEmployeePanel";

const boundary = vi.hoisted(() => ({ employees: vi.fn(), schedule: vi.fn() }));

vi.mock("@/src/hooks/useApi", () => ({
  default: (module) => ({
    api_laravel: module === "staff_schedule" ? boundary.schedule : boundary.employees,
  }),
}));

const employeeResponse = {
  st: true,
  user: { id: 7, app_id: 5, acc_to_kas: 0, date_del: null },
  absence_types: [
    { id: 1, name: "Отпуск" },
    { id: 2, name: "Больничный" },
  ],
  absence_history: [
    {
      id: 31,
      type: 1,
      absence_type: "Отпуск",
      date_start: "2026-12-10",
      date_end: "2026-12-12",
      comment: "Плановый",
      user_name: "Иванов И. И.",
      date_create: "2026-12-01",
    },
  ],
  permissions: { work: { view: true, edit: true }, absences: { view: true, edit: true } },
};

beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-09T12:00:00+04:00"));
  boundary.employees.mockReset();
  boundary.employees.mockImplementation(async (method) =>
    method === "get_employee_management" ? employeeResponse : { st: true, text: "Сохранено" },
  );
  boundary.schedule.mockReset();
  boundary.schedule.mockResolvedValue({ st: true, text: "Увольнение сохранено" });
});

describe("StaffScheduleEmployeePanel", () => {
  it("shows only employment and absences, laid out like the Персонал module", async () => {
    renderWithProviders(<StaffScheduleEmployeePanel userId={7} />);

    expect(await screen.findByRole("tab", { name: "Работа" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Отсутствия (1)" })).toBeVisible();
    expect(screen.getByLabelText("Официальное трудоустройство")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Применить изменения" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Уволить/ })).toBeNull();
  });

  it("keeps «Добавить отсутствие» disabled until the form is complete and edits rows from the table", async () => {
    const user = userEvent.setup();
    renderWithProviders(<StaffScheduleEmployeePanel userId={7} />);

    await user.click(await screen.findByRole("tab", { name: "Отсутствия (1)" }));
    const row = screen.getByRole("row", { name: /Плановый/ });
    expect(within(row).getByText("Иванов И. И.")).toBeVisible();
    expect(within(row).getByText("01.12.2026")).toBeVisible();

    const addButton = screen.getByRole("button", { name: "Добавить отсутствие" });
    expect(addButton).toBeDisabled();

    await user.click(screen.getByRole("combobox", { name: "Тип" }));
    await user.click(await screen.findByRole("option", { name: "Больничный" }));
    expect(addButton).toBeDisabled();

    await user.click(within(row).getByRole("button", { name: "Редактировать" }));
    const saveButton = screen.getByRole("button", { name: "Сохранить", exact: true });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    await waitFor(() =>
      expect(boundary.employees).toHaveBeenCalledWith("save_absence", {
        id: 31,
        type: 1,
        date_start: "2026-12-10",
        date_end: "2026-12-12",
        comment: "Плановый",
        user_id: 7,
      }),
    );
  });
});

describe("isAbsenceDraftComplete", () => {
  const types = [{ id: 1, name: "Отпуск" }];

  it("needs a known type and a valid period, comment is optional", () => {
    expect(isAbsenceDraftComplete({ type: "", date_start: "2026-12-10", date_end: "2026-12-11" }, types)).toBe(false);
    expect(isAbsenceDraftComplete({ type: "1", date_start: "2026-12-10", date_end: "" }, types)).toBe(false);
    expect(isAbsenceDraftComplete({ type: "1", date_start: "2026-12-12", date_end: "2026-12-11" }, types)).toBe(false);
    expect(isAbsenceDraftComplete({ type: "1", date_start: "2026-12-10", date_end: "2026-12-10" }, types)).toBe(true);
  });

  it("dismisses from the Работа tab only with the schedule right, via staff_schedule", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<StaffScheduleEmployeePanel userId={7} />);
    await screen.findByRole("tab", { name: "Работа" });
    expect(screen.queryByRole("button", { name: "Уволить сотрудника" })).toBeNull();
    unmount();

    renderWithProviders(
      <StaffScheduleEmployeePanel
        userId={7}
        canDismiss
      />,
    );
    await user.click(await screen.findByRole("button", { name: "Уволить сотрудника" }));
    expect(screen.queryByText(/Последний рабочий день/)).toBeNull();
    const confirmButton = screen.getByRole("button", { name: "Подтвердить увольнение" });
    expect(confirmButton).toBeDisabled();

    await user.type(screen.getByLabelText("Причина увольнения"), "По собственному");
    expect(confirmButton).toBeEnabled();
    await user.click(confirmButton);

    await waitFor(() =>
      expect(boundary.schedule).toHaveBeenCalledWith("dismiss_employee", {
        date_start_day: "2026-12-09",
        textDel: "По собственному",
        user_id: 7,
      }),
    );
    expect(boundary.employees).not.toHaveBeenCalledWith("dismiss_employee", expect.anything());
  });
});
