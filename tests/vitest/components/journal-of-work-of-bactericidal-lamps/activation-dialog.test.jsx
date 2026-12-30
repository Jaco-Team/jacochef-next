import dayjs from "dayjs";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { act, fireEvent, renderWithProviders, screen, waitFor, within } from "../../render";
import { dateField, expectDate, selectDay } from "./activation-date";
import LampsModalAddActive from "@/components/journal_of_work_of_bactericidal_lamps/Lamps_Modal_Add_Active";
import DateWithEditableTimePicker from "@/components/journal_of_work_of_bactericidal_lamps/DateWithEditableTimePicker";

beforeEach(() => {
  vi.setSystemTime(new Date("2026-11-30T12:00:00+04:00"));
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query) => ({
      matches: query.includes("pointer: fine"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    })),
  );
});

function activation(overrides = {}) {
  return {
    id: 158,
    lamp_id: 1,
    name: "ОУФ6-08",
    time_start: "2026-11-30 10:00",
    time_end: "2026-11-30 22:00",
    ...overrides,
  };
}

function openActivation(item = activation(), overrides = {}) {
  const props = {
    open: true,
    onClose: vi.fn(),
    add: vi.fn(),
    changeLamp: vi.fn(),
    itemEdit: item,
    typeActive: "edit",
    fullScreen: false,
    showAlert: vi.fn(),
    ...overrides,
  };
  return { ...renderWithProviders(<LampsModalAddActive {...props} />), props };
}

async function confirmAction(user, action) {
  await user.click(screen.getByRole("button", { name: action, exact: true }));
  const confirmation = await screen.findByRole("dialog", { name: "Требуется подтверждение" });
  await user.click(within(confirmation).getByRole("button", { name: "ОК", exact: true }));
}

async function chooseDateTime(user, index, hour, minute = 0) {
  await user.click(screen.getAllByRole("button", { name: /Choose date/ })[index]);
  await user.click(await screen.findByRole("gridcell", { name: "30", exact: true }));
  await user.click(
    within(screen.getByRole("listbox", { name: "Select hours" })).getByRole("option", {
      name: `${hour} hours`,
      exact: true,
    }),
  );
  await user.click(
    within(screen.getByRole("listbox", { name: "Select minutes" })).getByRole("option", {
      name: `${minute} minutes`,
      exact: true,
    }),
  );
  await user.click(screen.getByRole("button", { name: "OK", exact: true }));
}

test.each(["", 0, "0", null, undefined, "158a"])(
  "LAM-D26 an edit with invalid ID %s cannot create an activation or replace its lamp",
  (id) => {
    const { props } = openActivation(activation({ id }));
    const save = screen.getByRole("button", { name: "Сохранить" });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Замена лампы" })).not.toBeInTheDocument();
    expect(props.add).not.toHaveBeenCalled();
  },
);

test("LAM-D01 same-day activation waits for confirmation and sends the selected activation and lamp IDs", async () => {
  const { props } = openActivation();
  const user = userEvent.setup();
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("ОУФ6-08");
  expectDate("Дата начала работы", "2026-11-30");
  expectDate("Дата окончания работы", "2026-11-30");
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.add).not.toHaveBeenCalled();
  const confirmation = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  expect(confirmation).toHaveTextContent('Подтверждаете сохранение изменений "ОУФ6-08"?');
  await user.click(within(confirmation).getByRole("button", { name: "ОК", exact: true }));
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 158,
    lamp_id: 1,
    time_start: "2026-11-30 10:00",
    time_end: "2026-11-30 22:00",
  });
  expect(props.onClose).not.toHaveBeenCalled();
  expect(props.showAlert).not.toHaveBeenCalled();
});

test("LAM-D02 an overnight activation preserves both complete dates in the save payload", async () => {
  const { props } = openActivation(
    activation({
      time_start: "2026-11-29 23:00",
      time_end: "2026-11-30 00:00",
    }),
  );
  await confirmAction(userEvent.setup(), "Сохранить");
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 158,
    lamp_id: 1,
    time_start: "2026-11-29 23:00",
    time_end: "2026-11-30 00:00",
  });
  expect(props.showAlert).not.toHaveBeenCalled();
});

test.each(["time_start", "time_end"])(
  "LAM-D03 missing %s prevents saving and shows the validation message",
  async (field) => {
    const { props } = openActivation(activation({ [field]: null }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(props.showAlert).toHaveBeenCalledExactlyOnceWith("Выберите оба времени!");
    expect(props.add).not.toHaveBeenCalled();
  },
);

test.each([
  ["equal times", "2026-11-30 10:00"],
  ["end before start", "2026-11-30 09:00"],
])("LAM-D04 %s prevents a non-positive interval from being saved", async (_label, end) => {
  const { props } = openActivation(activation({ time_end: end }));
  await userEvent.setup().click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(screen.queryByRole("dialog", { name: "Требуется подтверждение" })).not.toBeInTheDocument();
  expect(props.showAlert).toHaveBeenCalledExactlyOnceWith(
    "Конечное время должно быть позже начального!",
  );
  expect(props.add).not.toHaveBeenCalled();
});

test.each([
  ["time_start", "Укажите корректные дату и время начала работы"],
  ["time_end", "Укажите корректные дату и время окончания работы"],
])("LAM-D12 invalid %s is not submitted as an Invalid Date payload", async (field, message) => {
  const { props } = openActivation(activation({ [field]: "not-a-date" }));
  await userEvent.setup().click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(screen.queryByRole("dialog", { name: "Требуется подтверждение" })).not.toBeInTheDocument();
  expect(props.add, "Невалидная дата не должна отправляться в сохранение").not.toHaveBeenCalled();
  expect(props.showAlert).toHaveBeenCalledExactlyOnceWith(message);
});

test.each([
  [
    "start",
    0,
    "Время начала работы",
    "Время окончания работы",
    11,
    "Укажите корректные дату и время начала работы",
  ],
  [
    "end",
    1,
    "Время окончания работы",
    "Время начала работы",
    10,
    "Укажите корректные дату и время окончания работы",
  ],
])(
  "LAM-D20 typing November 31 in the %s field prevents saving and keeps the valid counterpart",
  async (_label, index, fieldLabel, counterpartLabel, counterpartHour, message) => {
    const { props } = openActivation({ id: 9, name: "ОУФ6-08" }, { typeActive: "new" });
    const user = userEvent.setup();
    await chooseDateTime(user, 0, 10);
    const field = screen.getByRole("group", { name: fieldLabel });
    await user.click(within(field).getByRole("spinbutton", { name: "Day", exact: true }));
    await user.keyboard("31{Tab}");
    if (index === 1) {
      await user.click(screen.getAllByRole("button", { name: /Choose date/ })[index]);
      await user.click(screen.getByRole("button", { name: "OK", exact: true }));
    }
    await user.click(screen.getByRole("button", { name: "Добавить", exact: true }));
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(props.add).not.toHaveBeenCalled();
    expect(props.showAlert).toHaveBeenCalledExactlyOnceWith(message);
    expect(props.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Добавление активации" })).toBeVisible();
    const counterpart = within(screen.getByRole("group", { name: counterpartLabel }));
    for (const [section, value] of [
      ["Year", 2026],
      ["Month", 11],
      ["Day", 30],
      ["Hours", counterpartHour],
      ["Minutes", 0],
    ]) {
      expect(counterpart.getByRole("spinbutton", { name: section, exact: true })).toHaveAttribute(
        "aria-valuenow",
        String(value),
      );
    }
  },
);

test("LAM-D05 cancellation of save confirmation keeps the activation unchanged", async () => {
  const { props } = openActivation();
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  const confirmation = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  await user.click(within(confirmation).getByRole("button", { name: "Отмена", exact: true }));
  expect(props.add).not.toHaveBeenCalled();
  expect(props.onClose).not.toHaveBeenCalled();
  expectDate("Дата окончания работы", "2026-11-30");
  expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled();
});

test("LAM-D06 lamp replacement requires confirmation and sends the lamp ID instead of the activation ID", async () => {
  const { props } = openActivation();
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Замена лампы", exact: true }));
  expect(props.changeLamp).not.toHaveBeenCalled();
  const confirmation = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  expect(confirmation).toHaveTextContent('Точно хотите ЗАМЕНИТЬ лампу "ОУФ6-08"?');
  await user.click(within(confirmation).getByRole("button", { name: "Отмена", exact: true }));
  expect(props.changeLamp).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled();
  await confirmAction(user, "Замена лампы");
  expect(props.changeLamp).toHaveBeenCalledExactlyOnceWith({ lamp_id: 1 });
  expect(props.add).not.toHaveBeenCalled();
});

test("LAM-D07 creating an activation uses the lamp ID and leaves the activation ID empty", async () => {
  const { props } = openActivation(
    {
      id: 9,
      name: "ОУФ6-08",
    },
    { typeActive: "new" },
  );
  const user = userEvent.setup();
  await user.click(screen.getAllByRole("button", { name: /Choose date/ })[0]);
  await user.click(await screen.findByRole("gridcell", { name: "30", exact: true }));
  await user.click(
    within(screen.getByRole("listbox", { name: "Select hours" })).getByRole("option", {
      name: "10 hours",
      exact: true,
    }),
  );
  await user.click(
    within(screen.getByRole("listbox", { name: "Select minutes" })).getByRole("option", {
      name: "0 minutes",
      exact: true,
    }),
  );
  await user.click(screen.getByRole("button", { name: "OK", exact: true }));
  await user.click(screen.getAllByRole("button", { name: /Choose date/ })[1]);
  await user.click(
    within(screen.getByRole("listbox", { name: "Select hours" })).getByRole("option", {
      name: "22 hours",
      exact: true,
    }),
  );
  await user.click(
    within(screen.getByRole("listbox", { name: "Select minutes" })).getByRole("option", {
      name: "0 minutes",
      exact: true,
    }),
  );
  await user.click(screen.getByRole("button", { name: "OK", exact: true }));
  await user.click(screen.getByRole("button", { name: "Добавить", exact: true }));
  expect(props.add).not.toHaveBeenCalled();
  const confirmation = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  expect(confirmation).toHaveTextContent('Подтверждаете добавление "ОУФ6-08"?');
  await user.click(within(confirmation).getByRole("button", { name: "ОК", exact: true }));
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: "",
    lamp_id: 9,
    time_start: "2026-11-30 10:00",
    time_end: "2026-11-30 22:00",
  });
});

test.each([
  ["same-day", "10:00", "22:00", "2026-09-09"],
  ["overnight", "23:00", "00:00", "2026-09-10"],
])(
  "LAM-D08 editing both calendar dates preserves times and activation identity for %s work",
  async (_mode, startTime, endTime, endDate) => {
    const { props } = openActivation(
      activation({
        time_start: `2026-09-10 ${startTime}`,
        time_end: `2026-09-11 ${endTime}`,
      }),
    );
    const user = userEvent.setup();
    selectDay("Дата начала работы", 9);
    expectDate("Дата окончания работы", "2026-09-11");
    await waitFor(() => expect(screen.queryByRole("grid")).not.toBeInTheDocument());
    selectDay("Дата окончания работы", dayjs(endDate).date());
    expectDate("Дата начала работы", "2026-09-09");
    expectDate("Дата окончания работы", endDate);
    await confirmAction(user, "Сохранить");
    expect(props.add).toHaveBeenCalledExactlyOnceWith({
      id: 158,
      lamp_id: 1,
      time_start: `2026-09-09 ${startTime}`,
      time_end: `${endDate} ${endTime}`,
    });
    expect(props.showAlert).not.toHaveBeenCalled();
  },
);

test("LAM-D25 edited calendar dates still require a positive interval before confirmation", async () => {
  const { props } = openActivation();
  const user = userEvent.setup();
  selectDay("Дата окончания работы", 29);
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.showAlert).toHaveBeenCalledExactlyOnceWith(
    "Конечное время должно быть позже начального!",
  );
  expect(screen.queryByRole("dialog", { name: "Требуется подтверждение" })).not.toBeInTheDocument();
  expect(props.add).not.toHaveBeenCalled();
  selectDay("Дата начала работы", 29);
  await confirmAction(user, "Сохранить");
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 158,
    lamp_id: 1,
    time_start: "2026-11-29 10:00",
    time_end: "2026-11-29 22:00",
  });
});

test("LAM-D27 an invalid typed day blocks saving and correcting it preserves the activation time", async () => {
  const { props } = openActivation(activation({ time_start: "2026-11-30 10:15" }));
  const user = userEvent.setup();
  const day = () => dateField("Дата начала работы").getByRole("spinbutton", { name: "День" });
  await user.click(day());
  await user.keyboard("31{Tab}");
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  expect(props.showAlert).toHaveBeenCalledExactlyOnceWith(
    "Укажите корректные дату и время начала работы",
  );
  expect(screen.queryByRole("dialog", { name: "Требуется подтверждение" })).not.toBeInTheDocument();
  expect(props.add).not.toHaveBeenCalled();
  expectDate("Дата окончания работы", "2026-11-30");

  await user.click(day());
  await user.keyboard("29{Tab}");
  await confirmAction(user, "Сохранить");
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 158,
    lamp_id: 1,
    time_start: "2026-11-29 10:15",
    time_end: "2026-11-30 22:00",
  });
});

test.each([
  ["Отмена", "10"],
  ["Выбрать", "12"],
])(
  "LAM-D28 %s after scrolling the start hour in edit mode leaves a cleared end empty",
  async (action, hour) => {
    const { props } = openActivation();
    const user = userEvent.setup();
    await user.click(
      dateField("Дата окончания работы").getByRole("button", { name: "Очистить значение" }),
    );
    expectDate("Дата окончания работы", "");
    await user.click(screen.getAllByRole("button", { name: /^Выберите время/ })[0]);
    const hours = screen.getByRole("listbox", { name: "Выбрать часы" });
    fireEvent.scroll(hours, { target: { scrollTop: 12 * 40 } });
    expect(within(hours).getByRole("option", { selected: true })).toHaveTextContent(/^12$/);
    await user.click(screen.getByRole("button", { name: action }));
    await waitFor(() => expect(screen.queryAllByRole("listbox")).toHaveLength(0));

    expectDate("Дата начала работы", "2026-11-30");
    const start = within(screen.getByRole("group", { name: "Время начала" }));
    expect(start.getAllByRole("spinbutton").map((part) => part.textContent)).toEqual([hour, "00"]);
    expectDate("Дата окончания работы", "");
    const end = within(screen.getByRole("group", { name: "Время окончания" }));
    for (const section of ["Часы", "Минуты"]) {
      expect(end.getByRole("spinbutton", { name: section })).not.toHaveAttribute("aria-valuenow");
    }
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(props.showAlert).toHaveBeenCalledExactlyOnceWith("Выберите оба времени!");
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(props.add).not.toHaveBeenCalled();
  },
);

test("LAM-D29 Escape on the minute wheel cancels the draft without closing or saving the editor", async () => {
  const { props } = openActivation();
  const user = userEvent.setup();
  const editor = screen.getByRole("dialog");
  await user.click(screen.getAllByRole("button", { name: /^Выберите время/ })[0]);
  const minutes = screen.getByRole("listbox", { name: "Выбрать минуты" });
  minutes.focus();
  fireEvent.scroll(minutes, { target: { scrollTop: 3 * 40 } });
  expect(within(minutes).getByRole("option", { selected: true })).toHaveTextContent(/^15$/);
  expect(minutes).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryAllByRole("listbox")).toHaveLength(0));
  expect(screen.getByRole("dialog")).toBe(editor);
  expect(props.onClose).not.toHaveBeenCalled();
  expect(props.add).not.toHaveBeenCalled();

  await confirmAction(user, "Сохранить");
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 158,
    lamp_id: 1,
    time_start: "2026-11-30 10:00",
    time_end: "2026-11-30 22:00",
  });
});

test("LAM-D09 a pending lamp replacement cannot be submitted twice", async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const changeLamp = vi.fn(() => pending);
  const { props } = openActivation(activation(), { changeLamp });
  const user = userEvent.setup();
  try {
    await confirmAction(user, "Замена лампы");
    expect(props.changeLamp).toHaveBeenCalledTimes(1);
    const replacement = await screen.findByRole("button", { name: "Замена лампы", exact: true });
    expect(replacement).toBeDisabled();
    expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeDisabled();
    fireEvent.click(replacement);
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(props.add).not.toHaveBeenCalled();
    expect(
      props.changeLamp,
      "Повторное подтверждение не должно повторять незавершённую замену",
    ).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => {
      finish({ st: true });
      await pending;
    });
  }
  expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled();
  expect(props.showAlert).not.toHaveBeenCalled();
});

test.each(["success", "rejection"])(
  "LAM-D21 a replacement callback %s releases the lock and allows a later retry",
  async (outcome) => {
    let finish;
    let fail;
    const pending = new Promise((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
    const changeLamp = vi
      .fn()
      .mockImplementationOnce(() => pending)
      .mockResolvedValueOnce({ st: true });
    const { props } = openActivation(activation(), { changeLamp });
    const user = userEvent.setup();
    await confirmAction(user, "Замена лампы");
    expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeDisabled();
    await act(async () => {
      if (outcome === "rejection") fail(new Error("Replacement failed"));
      else finish({ st: true });
      await pending.catch(() => {});
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled(),
    );
    if (outcome === "rejection") {
      expect(props.showAlert).toHaveBeenCalledExactlyOnceWith("Не удалось заменить лампу");
    } else {
      expect(props.showAlert).not.toHaveBeenCalled();
    }
    await confirmAction(user, "Замена лампы");
    expect(props.changeLamp).toHaveBeenCalledTimes(2);
    expect(props.changeLamp.mock.calls).toEqual([[{ lamp_id: 1 }], [{ lamp_id: 1 }]]);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled(),
    );
  },
);

test("LAM-D22 closing and reopening for another lamp does not reset a pending replacement lock", async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const changeLamp = vi
    .fn()
    .mockImplementationOnce(() => pending)
    .mockResolvedValueOnce({ st: true });
  const { props, rerender } = openActivation(activation(), { changeLamp });
  const user = userEvent.setup();
  try {
    await confirmAction(user, "Замена лампы");
    const dialog = screen.getByRole("dialog", { name: "Редактирование активации" });
    await user.click(within(dialog).getByRole("button", { name: "", exact: true }));
    expect(props.onClose).toHaveBeenCalledOnce();
    rerender(
      <LampsModalAddActive
        {...props}
        open={false}
        itemEdit={null}
        typeActive={null}
      />,
    );
    rerender(
      <LampsModalAddActive
        {...props}
        itemEdit={activation({ id: 1291, lamp_id: 9, name: "Лампа кухни" })}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("Лампа кухни");
    const replacement = screen.getByRole("button", { name: "Замена лампы", exact: true });
    expect(replacement).toBeDisabled();
    expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeDisabled();
    fireEvent.click(replacement);
    fireEvent.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
    expect(props.add).not.toHaveBeenCalled();
    expect(props.changeLamp).toHaveBeenCalledExactlyOnceWith({ lamp_id: 1 });
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
  } finally {
    await act(async () => {
      finish({ st: false });
      await pending;
    });
  }
  expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled();
  await confirmAction(user, "Замена лампы");
  expect(props.changeLamp.mock.calls).toEqual([[{ lamp_id: 1 }], [{ lamp_id: 9 }]]);
});

test("LAM-D10 switching to another activation refreshes the displayed dates and save identity", async () => {
  const { props, rerender } = openActivation();
  const next = activation({
    id: 1291,
    lamp_id: 9,
    name: "Лампа кухни",
    time_start: "2026-11-29 22:30",
    time_end: "2026-11-29 23:30",
  });
  rerender(
    <LampsModalAddActive
      {...props}
      itemEdit={next}
    />,
  );
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("Лампа кухни");
  expectDate("Дата начала работы", "2026-11-29");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Сохранить", exact: true }));
  const confirmation = screen.getByRole("dialog", { name: "Требуется подтверждение" });
  expect(confirmation).toHaveTextContent('Подтверждаете сохранение изменений "Лампа кухни"?');
  await user.click(within(confirmation).getByRole("button", { name: "ОК", exact: true }));
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: 1291,
    lamp_id: 9,
    time_start: "2026-11-29 22:30",
    time_end: "2026-11-29 23:30",
  });
});

test("LAM-D11 choosing another hour preserves the activation calendar date", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <DateWithEditableTimePicker
      value={dayjs("2026-09-10 23:00")}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: /^Выберите время/ }));
  const hours = await screen.findByRole("listbox", { name: "Выбрать часы" });
  await user.click(within(hours).getByRole("option", { name: "10 часов", exact: true }));
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-10 10:00");
  expectDate("Дата", "2026-09-10");
});

test.each(["Escape", "close button"])(
  "LAM-D13 %s closes the activation and clears its draft before creating for another lamp",
  async (action) => {
    const { props, rerender } = openActivation();
    const user = userEvent.setup();
    if (action === "Escape") {
      await user.keyboard("{Escape}");
    } else {
      const dialog = screen.getByRole("dialog", { name: "Редактирование активации" });
      await user.click(within(dialog).getByRole("button", { name: "", exact: true }));
    }
    expect(props.onClose).toHaveBeenCalledOnce();
    expect(props.add).not.toHaveBeenCalled();
    expect(props.changeLamp).not.toHaveBeenCalled();
    rerender(
      <LampsModalAddActive
        {...props}
        open={false}
        itemEdit={null}
        typeActive={null}
      />,
    );
    rerender(
      <LampsModalAddActive
        {...props}
        itemEdit={{ id: 9, name: "Лампа кухни" }}
        typeActive="new"
      />,
    );
    expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("Лампа кухни");
    await user.click(screen.getByRole("button", { name: "Добавить", exact: true }));
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(props.showAlert).toHaveBeenCalledExactlyOnceWith("Выберите оба времени!");
    expect(props.add).not.toHaveBeenCalled();
    await chooseDateTime(user, 0, 10);
    await confirmAction(user, "Добавить");
    expect(props.add).toHaveBeenCalledExactlyOnceWith({
      id: "",
      lamp_id: 9,
      time_start: "2026-11-30 10:00",
      time_end: "2026-11-30 11:00",
    });
  },
);

test("LAM-D14 accepting a start with no end automatically adds one hour across midnight", async () => {
  const { props } = openActivation({ id: 9, name: "Лампа кухни" }, { typeActive: "new" });
  const user = userEvent.setup();
  await chooseDateTime(user, 0, 23, 30);
  await confirmAction(user, "Добавить");
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: "",
    lamp_id: 9,
    time_start: "2026-11-30 23:30",
    time_end: "2026-12-01 00:30",
  });
});

test("LAM-D15 accepting a start preserves an end time already chosen by the user", async () => {
  const { props } = openActivation({ id: 9, name: "Лампа кухни" }, { typeActive: "new" });
  const user = userEvent.setup();
  await chooseDateTime(user, 1, 22);
  await chooseDateTime(user, 0, 10);
  await confirmAction(user, "Добавить");
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: "",
    lamp_id: 9,
    time_start: "2026-11-30 10:00",
    time_end: "2026-11-30 22:00",
  });
});

test("LAM-D19 switching edit to new and choosing a different start uses the new lamp without the old activation ID", async () => {
  const { props, rerender } = openActivation();
  rerender(
    <LampsModalAddActive
      {...props}
      typeActive="new"
      itemEdit={{ id: 12, name: "Лампа кассы" }}
    />,
  );
  const user = userEvent.setup();
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("Лампа кассы");
  await user.click(screen.getByRole("button", { name: "Добавить", exact: true }));
  expect(screen.queryByRole("dialog", { name: "Требуется подтверждение" })).not.toBeInTheDocument();
  expect(props.add).not.toHaveBeenCalled();
  expect(props.showAlert).toHaveBeenCalledExactlyOnceWith("Выберите оба времени!");
  await chooseDateTime(user, 0, 11);
  await confirmAction(user, "Добавить");
  expect(props.add).toHaveBeenCalledExactlyOnceWith({
    id: "",
    lamp_id: 12,
    time_start: "2026-11-30 11:00",
    time_end: "2026-11-30 12:00",
  });
});

test("LAM-D17 an activation save still awaiting a response is not submitted twice", async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const { props } = openActivation(activation(), { add: vi.fn(() => pending) });
  const user = userEvent.setup();
  try {
    await confirmAction(user, "Сохранить");
    expect(props.add).toHaveBeenCalledTimes(1);
    const save = await screen.findByRole("button", { name: "Сохранить", exact: true });
    const replacement = screen.getByRole("button", { name: "Замена лампы", exact: true });
    expect(save).toBeDisabled();
    expect(replacement).toBeDisabled();
    fireEvent.click(save);
    fireEvent.click(replacement);
    expect(
      screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
    ).not.toBeInTheDocument();
    expect(
      props.add,
      "Незавершённое сохранение активации нельзя отправлять повторно",
    ).toHaveBeenCalledTimes(1);
    expect(props.changeLamp).not.toHaveBeenCalled();
  } finally {
    await act(async () => {
      finish({ st: true });
      await pending;
    });
  }
});

test.each(["Сохранить", "Замена лампы"])(
  "LAM-D23 pending %s blocks both actions until its callback settles",
  async (action) => {
    let finish;
    const pending = new Promise((resolve) => {
      finish = resolve;
    });
    const saving = action === "Сохранить";
    const add = saving ? vi.fn(() => pending) : vi.fn().mockResolvedValue({ st: true });
    const changeLamp = saving ? vi.fn().mockResolvedValue({ st: true }) : vi.fn(() => pending);
    const { props } = openActivation(activation(), { add, changeLamp });
    const user = userEvent.setup();
    try {
      await confirmAction(user, action);
      for (const label of ["Сохранить", "Замена лампы"]) {
        const button = screen.getByRole("button", { name: label, exact: true });
        expect(button).toBeDisabled();
        fireEvent.click(button);
      }
      expect(
        screen.queryByRole("dialog", { name: "Требуется подтверждение" }),
      ).not.toBeInTheDocument();
      expect(props.add).toHaveBeenCalledTimes(saving ? 1 : 0);
      expect(props.changeLamp).toHaveBeenCalledTimes(saving ? 0 : 1);
    } finally {
      await act(async () => {
        finish({ st: false });
        await pending;
      });
    }
    expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled();
    await confirmAction(user, saving ? "Замена лампы" : "Сохранить");
    expect(props.add).toHaveBeenCalledOnce();
    expect(props.changeLamp).toHaveBeenCalledExactlyOnceWith({ lamp_id: 1 });
  },
);

test("LAM-D24 a rejected activation-save callback releases both actions and permits replacement", async () => {
  let fail;
  const pending = new Promise((_resolve, reject) => {
    fail = reject;
  });
  const { props } = openActivation(activation(), {
    add: vi.fn(() => pending),
    changeLamp: vi.fn().mockResolvedValue({ st: true }),
  });
  const user = userEvent.setup();
  await confirmAction(user, "Сохранить");
  expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeDisabled();
  await act(async () => {
    fail(new Error("Activation save failed"));
    await pending.catch(() => {});
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Сохранить", exact: true })).toBeEnabled(),
  );
  expect(screen.getByRole("button", { name: "Замена лампы", exact: true })).toBeEnabled();
  expect(props.showAlert).toHaveBeenCalledExactlyOnceWith("Не удалось сохранить активацию");
  expect(props.onClose).not.toHaveBeenCalled();
  await confirmAction(user, "Замена лампы");
  expect(props.add).toHaveBeenCalledOnce();
  expect(props.changeLamp).toHaveBeenCalledExactlyOnceWith({ lamp_id: 1 });
});

test("LAM-D18 a closed activation dialog stays absent until a current item is supplied", () => {
  const { props, rerender } = openActivation(null, { open: false });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(props.add).not.toHaveBeenCalled();
  expect(props.changeLamp).not.toHaveBeenCalled();
  rerender(
    <LampsModalAddActive
      {...props}
      open
      itemEdit={activation()}
    />,
  );
  expect(screen.getByRole("dialog", { name: "Редактирование активации" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Лампа", exact: true })).toHaveValue("ОУФ6-08");
  expectDate("Дата окончания работы", "2026-11-30");
});
