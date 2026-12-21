import { beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, screen, waitFor, within } from "../../render.jsx";
import StaffScheduleSummaryActionDialog from "@/components/staff_schedule/modals/StaffScheduleSummaryActionDialog";
import StaffScheduleMobileScheduleControls from "@/components/staff_schedule/sections/StaffScheduleMobileScheduleControls";
import StaffScheduleTableSection from "@/components/staff_schedule/sections/StaffScheduleTableSection";
import { tableProps } from "./ui-fixtures";

beforeEach(() => {
  vi.setSystemTime(new Date("2026-11-27T12:00:00+04:00"));
});

describe("StaffScheduleSummaryActionDialog", () => {
  it("requires payment date and comment preset (or custom text for Другое) on positive card payouts, and renders payout metadata in history", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const loadPayoutHistory = vi.fn().mockResolvedValue({
      st: true,
      history: [
        {
          type: 2,
          type_label: "Выдано на карту",
          price: 12000,
          old_price: null,
          user_name: "Бухгалтер Петрова И. С.",
          date_update: "2026-11-20 14:00:00",
          payment_date: "2026-11-20",
          comment: "Аванс",
        },
      ],
    });

    renderWithProviders(
      <StaffScheduleSummaryActionDialog
        modal={{
          open: true,
          mode: "given_cart",
          request: { date: "2026-11-16", user_id: 7, app_id: 5, smena_id: 10 },
          data: {
            columnLabel: "Выдано на карту",
            periodLabel: "2026-11-16",
            personName: "Анна Тестовая",
            positionName: "Кассир",
            label: "Выданная сумма",
            value: "0",
            fullAmount: "25000",
          },
        }}
        loadPayoutHistory={loadPayoutHistory}
        onClose={() => {}}
        onSave={onSave}
      />,
    );

    expect(await screen.findByText("Дата выплаты: 20.11.2026")).toBeVisible();
    expect(screen.getByText("Комментарий: Аванс")).toBeVisible();

    const saveButton = screen.getByRole("button", { name: "Сохранить", exact: true });
    expect(saveButton).toBeDisabled();

    const amountInput = screen.getByLabelText("Выданная сумма");
    await user.clear(amountInput);
    await user.type(amountInput, "15000");
    expect(saveButton).toBeDisabled();

    const commentSelect = screen.getByRole("combobox", { name: "Комментарий" });
    await user.click(commentSelect);
    const listbox = await screen.findByRole("listbox");
    for (const optionName of [
      "Аванс",
      "Заработная плата",
      "Отпуск",
      "Больничный лист",
      "Другое",
    ]) {
      expect(within(listbox).getByRole("option", { name: optionName })).toBeVisible();
    }

    await user.click(within(listbox).getByRole("option", { name: "Другое" }));
    expect(saveButton).toBeDisabled();

    const customInput = screen.getByLabelText("Свой комментарий");
    await user.type(customInput, "  Доплата за смену  ");
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);
    await user.click(await screen.findByRole("button", { name: "Да, сохранить", exact: true }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledExactlyOnceWith({
        mode: "given_cart",
        value: "15000",
        request: { date: "2026-11-16", user_id: 7, app_id: 5, smena_id: 10 },
        paymentDate: "2026-11-27",
        payment_date: "2026-11-27",
        comment: "Доплата за смену",
      }),
    );
  });

  it("allows resetting card payout or withholding to 0 without forcing a comment", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);

    renderWithProviders(
      <StaffScheduleSummaryActionDialog
        modal={{
          open: true,
          mode: "withheld",
          request: { date: "2026-11-16", user_id: 7, app_id: 5, smena_id: 10 },
          data: {
            columnLabel: "Удержано по исп. листу",
            periodLabel: "2026-11-16",
            personName: "Анна Тестовая",
            positionName: "Кассир",
            label: "Удержанная сумма",
            value: "600",
          },
        }}
        onClose={() => {}}
        onSave={onSave}
      />,
    );

    const saveButton = screen.getByRole("button", { name: "Сохранить", exact: true });
    expect(saveButton).toBeDisabled();

    const amountInput = screen.getByLabelText("Удержанная сумма");
    await user.clear(amountInput);
    await user.type(amountInput, "0");
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);
    await user.click(await screen.findByRole("button", { name: "Да, сохранить", exact: true }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledExactlyOnceWith({
        mode: "withheld",
        value: "0",
        request: { date: "2026-11-16", user_id: 7, app_id: 5, smena_id: 10 },
        paymentDate: "",
        payment_date: "",
        comment: "",
      }),
    );
  });

  it("loads manual bonus history with normalized YYYY-MM-16 date and types [4]", async () => {
    const loadPayoutHistory = vi.fn().mockResolvedValue({
      st: true,
      history: [
        {
          type: 4,
          type_label: "Бонус",
          price: 1500,
          old_price: 1000,
          user_name: "Директор Носов А. В.",
          date_update: "2026-11-25 18:00:00",
          payment_date: null,
          comment: null,
        },
      ],
    });

    renderWithProviders(
      <StaffScheduleSummaryActionDialog
        modal={{
          open: true,
          mode: "my_bonus",
          request: { date: "2026-11", user_id: 7, app_id: 5, smena_id: 10 },
          data: {
            columnLabel: "Бонус",
            periodLabel: "2026-11",
            personName: "Анна Тестовая",
            positionName: "Менеджер",
            label: "Сумма",
            value: "1500",
          },
        }}
        loadPayoutHistory={loadPayoutHistory}
        onClose={() => {}}
        onSave={() => {}}
      />,
    );

    await waitFor(() =>
      expect(loadPayoutHistory).toHaveBeenCalledExactlyOnceWith({
        date: "2026-11-16",
        user_id: 7,
        app_id: 5,
        smena_id: 10,
        types: [4],
      }),
    );
    expect(await screen.findByText("История изменений ручного бонуса")).toBeVisible();
    expect(await screen.findByText("Директор Носов А. В.")).toBeVisible();
  });

  it("renders employee team bonus decision options and team bonus history", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const loadDopBonusHistory = vi.fn().mockResolvedValue({
      st: true,
      history: [
        {
          id: 5,
          scope: "user",
          status: 2,
          old_status: 1,
          status_label: "Лишён",
          price: 0,
          old_price: 1200,
          user_name: "Менеджер Беседина Г. М.",
          date_update: "2026-11-26 19:30:00",
        },
        {
          id: 4,
          scope: "point",
          status: 1,
          old_status: null,
          status_label: "Выдано",
          price: null,
          old_price: null,
          user_name: "Директор Носов А. В.",
          date_update: "2026-11-26 18:00:00",
        },
      ],
    });

    const request = {
      point_id: 3,
      user_id: 7,
      app_id: 5,
      smena_id: 10,
      part: 1,
      data: "2026-11",
      date: "2026-11-16",
    };

    renderWithProviders(
      <StaffScheduleSummaryActionDialog
        modal={{
          open: true,
          mode: "dop_bonus_user",
          request,
          data: {
            columnLabel: "Командный бонус",
            periodLabel: "2026-11-16",
            personName: "Анна Тестовая",
            positionName: "Повар",
            value: 2,
            options: [
              { id: 1, name: "Выдать командный бонус" },
              { id: 2, name: "Лишить командного бонуса" },
            ],
          },
        }}
        loadDopBonusHistory={loadDopBonusHistory}
        onClose={() => {}}
        onSave={onSave}
      />,
    );

    expect(await screen.findByText("История командного бонуса")).toBeVisible();
    expect(await screen.findByText("Решение по кафе: Выдано")).toBeVisible();
    expect(screen.getByText(/Лишён:/)).toBeVisible();
    expect(screen.getByText("Лишён")).toBeVisible();

    await user.click(screen.getByText("Выдать командный бонус"));
    const saveButton = screen.getByRole("button", { name: "Сохранить", exact: true });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);
    await user.click(await screen.findByRole("button", { name: "Да, сохранить", exact: true }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledExactlyOnceWith({
        mode: "dop_bonus_user",
        value: 1,
        request,
      }),
    );
  });
});

describe("StaffScheduleEditRulesModal trigger", () => {
  it("opens edit rules modal from desktop table toolbar and mobile controls", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<StaffScheduleTableSection {...tableProps()} />);

    await user.click(screen.getByRole("button", { name: "Сроки редактирования" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("1. Архив и глубина просмотра")).toBeVisible();
    expect(within(dialog).getByText("4. Выплаты, удержания и ставка за 1 час")).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "Понятно" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    unmount();

    renderWithProviders(
      <StaffScheduleMobileScheduleControls
        canCreateSmena={false}
        isCalendarHidden={false}
        onCalendarVisibilityChange={() => {}}
        useColors
        onColorModeChange={() => {}}
        onOpenCreateSmena={() => {}}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Сроки редактирования" }));
    expect(await screen.findByText("6. Обжалование ошибок и кадровые действия")).toBeVisible();
  });
});
