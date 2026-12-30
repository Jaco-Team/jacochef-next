import { useState } from "react";
import dayjs from "dayjs";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { fireEvent, renderWithProviders, screen, waitFor, within } from "../../render";
import { calendarButton, dateField, expectDate, selectDay } from "./activation-date";
import DateWithEditableTimePicker from "@/components/journal_of_work_of_bactericidal_lamps/DateWithEditableTimePicker";

beforeEach(() => {
  vi.setSystemTime(new Date("2026-11-30T12:00:00+04:00"));
  setPointer("fine");
});

function setPointer(pointer) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query) => ({
      matches: query.includes(`pointer: ${pointer}`),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    })),
  );
}

function TimeDraft({ initialValue = null, onChange }) {
  const [value, setValue] = useState(initialValue);
  return (
    <DateWithEditableTimePicker
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

function timeButton() {
  return screen.getByRole("button", { name: /^Выберите время/ });
}

const rowHeight = 40;
const hourList = () => screen.getByRole("listbox", { name: "Выбрать часы" });
const minuteList = () => screen.getByRole("listbox", { name: "Выбрать минуты" });

function hourOption(hour) {
  return within(hourList()).getByRole("option", {
    name: `${hour} часов`,
  });
}

function minuteOption(minute) {
  return within(minuteList()).getByRole("option", {
    name: `${minute} минут`,
  });
}

function expectWheelTime(hour, minute) {
  expect(hourOption(hour)).toHaveAttribute("aria-selected", "true");
  expect(minuteOption(minute)).toHaveAttribute("aria-selected", "true");
  expect(hourList().scrollTop).toBe(hour * rowHeight);
  expect(minuteList().scrollTop).toBe((minute / 5) * rowHeight);
}

test("LAM-T01 a disabled time picker cannot open or change its value and works after being enabled", async () => {
  const onChange = vi.fn();
  const value = dayjs("2026-09-10 23:00");
  const { rerender } = renderWithProviders(
    <DateWithEditableTimePicker
      value={value}
      onChange={onChange}
      disabled
    />,
  );
  const user = userEvent.setup();
  const picker = timeButton();
  expect(picker).toBeDisabled();
  const date = calendarButton("Дата");
  expect(date).toBeDisabled();
  for (const section of dateField("Дата").getAllByRole("spinbutton")) {
    expect(section).toHaveAttribute("aria-disabled", "true");
  }
  fireEvent.click(date);
  expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  fireEvent.click(picker);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
  expectDate("Дата", "2026-09-10");
  rerender(
    <DateWithEditableTimePicker
      value={value}
      onChange={onChange}
      disabled={false}
    />,
  );
  await user.click(timeButton());
  await user.click(hourOption(10));
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-10 10:00");
});

test("LAM-T02 selecting an initially empty time uses the current calendar date", async () => {
  const onChange = vi.fn();
  renderWithProviders(<TimeDraft onChange={onChange} />);
  expectDate("Дата", "");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Выберите время", exact: true }));
  await user.click(hourOption(10));
  await user.click(minuteOption(30));
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-11-30 10:30");
  expectDate("Дата", "2026-11-30");
});

test("LAM-T03 changing minutes keeps the selected hour and calendar date", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-09-10 23:00")}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  await user.click(timeButton());
  await user.click(minuteOption(30));
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-10 23:30");
  expectDate("Дата", "2026-09-10");
});

test("LAM-T04 changing a calendar date keeps hours and minutes, and subsequent time edits keep that date", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-09-10 23:30")}
      onChange={onChange}
    />,
  );
  selectDay("Дата", 9);
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange.mock.calls[0][0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-09 23:30");
  const user = userEvent.setup();
  await user.click(timeButton());
  await user.click(hourOption(10));
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-09 10:30");
  expectDate("Дата", "2026-09-09");
});

test("LAM-T05 clearing the calendar date passes an empty value to the form", () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-09-10 23:30")}
      onChange={onChange}
    />,
  );
  fireEvent.click(dateField("Дата").getByRole("button", { name: "Очистить значение" }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  expectDate("Дата", "");
});

test("LAM-T06 choosing a date with no previous value starts at midnight", () => {
  const onChange = vi.fn();
  renderWithProviders(<TimeDraft onChange={onChange} />);
  selectDay("Дата", 9);
  expectDate("Дата", "2026-11-09");
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange.mock.calls[0][0].format("YYYY-MM-DD HH:mm")).toBe("2026-11-09 00:00");
});

test("LAM-T07 the calendar opens on the selected day and cancellation leaves the draft unchanged", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-09-10 23:30")}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  await user.click(calendarButton("Дата"));
  expect(screen.getByRole("gridcell", { name: "10" })).toHaveAttribute("aria-selected", "true");
  await user.click(screen.getByRole("button", { name: "Отмена" }));
  expectDate("Дата", "2026-09-10");
  expect(onChange).not.toHaveBeenCalled();
});

test("LAM-T08 the 24-hour popup highlights 10:00 and lists every five-minute step", async () => {
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-12-01 10:00")}
      onChange={vi.fn()}
    />,
  );
  await userEvent.setup().click(timeButton());

  const lists = screen.getAllByRole("listbox");
  expect(lists).toHaveLength(2);
  for (const list of lists) {
    expect(getComputedStyle(list).overflowY).toBe("scroll");
  }
  const hours = within(hourList());
  const minutes = within(minuteList());
  expect(hours.getAllByRole("option").map((item) => item.textContent)).toEqual(
    Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0")),
  );
  expect(minutes.getAllByRole("option").map((item) => item.textContent)).toEqual([
    "00",
    "05",
    "10",
    "15",
    "20",
    "25",
    "30",
    "35",
    "40",
    "45",
    "50",
    "55",
  ]);
  expect(hours.getByRole("option", { selected: true })).toHaveTextContent(/^10$/);
  expect(minutes.getByRole("option", { selected: true })).toHaveTextContent(/^00$/);
  expect(screen.getByRole("button", { name: "Отмена" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Выбрать" })).toBeEnabled();
});

test.each([
  ["Отмена", "10:00"],
  ["Выбрать", "10:15"],
])("LAM-T09 %s after selecting 10:15 leaves %s on the original date", async (action, expected) => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-12-01 10:00")}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  await user.click(timeButton());
  await user.click(minuteOption(15));
  expect(minuteOption(15)).toHaveAttribute("aria-selected", "true");
  await user.click(screen.getByRole("button", { name: action }));
  await waitFor(() => expect(screen.queryAllByRole("listbox")).toHaveLength(0));

  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe(`2026-12-01 ${expected}`);
  expectDate("Дата", "2026-12-01");
  const field = within(screen.getByRole("group", { name: "Время" }));
  expect(field.getAllByRole("spinbutton").map((part) => part.textContent)).toEqual(
    expected.split(":"),
  );
});

test.each([
  [0, 0, "00:00"],
  [23, 55, "23:55"],
])(
  "LAM-T10 choosing hour %i and minute %i keeps the selected calendar day",
  async (hour, minute, expected) => {
    const onChange = vi.fn();
    renderWithProviders(
      <TimeDraft
        initialValue={dayjs("2026-12-02 10:15")}
        onChange={onChange}
      />,
    );
    const user = userEvent.setup();
    await user.click(timeButton());
    await user.click(hourOption(hour));
    await user.click(minuteOption(minute));
    expectWheelTime(hour, minute);
    await user.click(screen.getByRole("button", { name: "Выбрать" }));
    expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe(`2026-12-02 ${expected}`);
    expectDate("Дата", "2026-12-02");
  },
);

test("LAM-T11 cancelling a time selection restores an empty draft and its floating label", async () => {
  const onChange = vi.fn();
  renderWithProviders(<TimeDraft onChange={onChange} />);
  const user = userEvent.setup();
  const label = screen.getByText("Время", { selector: "label" });
  expect(label).toHaveAttribute("data-shrink", "true");
  await user.click(timeButton());
  await user.click(hourOption(10));
  await user.click(minuteOption(15));
  expect(onChange.mock.calls.at(-1)[0].format("HH:mm")).toBe("10:15");
  await user.click(screen.getByRole("button", { name: "Отмена" }));
  expect(onChange).toHaveBeenLastCalledWith(null);
  expectDate("Дата", "");
  expect(label).toHaveAttribute("data-shrink", "true");
  const field = within(screen.getByRole("group", { name: "Время" }));
  for (const section of ["Часы", "Минуты"]) {
    expect(field.getByRole("spinbutton", { name: section })).not.toHaveAttribute("aria-valuenow");
  }
});

test("LAM-T12 keyboard input keeps a minute outside the five-minute list without rounding", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-12-02 10:00")}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("spinbutton", { name: "Минуты" }));
  await user.keyboard("17{Tab}");
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-12-02 10:17");
  await user.click(timeButton());
  expect(onChange.mock.calls.at(-1)[0].format("HH:mm")).toBe("10:17");
  fireEvent.scroll(hourList(), { target: { scrollTop: 12 * rowHeight } });
  expect(onChange.mock.calls.at(-1)[0].format("HH:mm")).toBe("12:17");
  await user.click(screen.getByRole("button", { name: "Отмена" }));
  await waitFor(() => expect(screen.queryAllByRole("listbox")).toHaveLength(0));
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-12-02 10:17");

  await user.click(timeButton());
  await user.click(hourOption(11));
  await user.click(screen.getByRole("button", { name: "Выбрать" }));
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-12-02 11:17");
  expectDate("Дата", "2026-12-02");
});

test("LAM-T13 after clearing and reselecting a date, cancel restores the new midnight", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-11-10 10:00")}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  await user.click(dateField("Дата").getByRole("button", { name: "Очистить значение" }));
  expect(onChange).toHaveBeenLastCalledWith(null);
  selectDay("Дата", 12);
  await waitFor(() => expect(screen.queryByRole("grid")).not.toBeInTheDocument());
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-11-12 00:00");

  await user.click(timeButton());
  await user.click(minuteOption(15));
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-11-12 00:15");
  await user.click(screen.getByRole("button", { name: "Отмена" }));
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-11-12 00:00");
  expectDate("Дата", "2026-11-12");
});

test("LAM-T14 opening 22:00 positions both five-row wheels at the selected values", async () => {
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-12-01 22:00")}
      onChange={vi.fn()}
    />,
  );
  await userEvent.setup().click(timeButton());

  expectWheelTime(22, 0);
  for (const list of [hourList(), minuteList()]) {
    const selected = within(list).getByRole("option", { selected: true });
    expect(list).toHaveStyle({ height: `${5 * rowHeight}px`, scrollSnapType: "y mandatory" });
    expect(selected).toHaveStyle({ height: `${rowHeight}px`, scrollSnapAlign: "center" });
  }
});

test.each([
  ["Отмена", 22, 0],
  ["Выбрать", 21, 15],
])(
  "LAM-T15 scrolling updates each column immediately and %s persists on reopen",
  async (action, hour, minute) => {
    const onChange = vi.fn();
    renderWithProviders(
      <TimeDraft
        initialValue={dayjs("2026-12-01 22:00")}
        onChange={onChange}
      />,
    );
    const user = userEvent.setup();
    await user.click(timeButton());
    fireEvent.scroll(hourList(), { target: { scrollTop: 21 * rowHeight } });
    expectWheelTime(21, 0);
    expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-12-01 21:00");
    fireEvent.scroll(minuteList(), { target: { scrollTop: 3 * rowHeight } });
    expectWheelTime(21, 15);
    expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-12-01 21:15");

    await user.click(screen.getByRole("button", { name: action }));
    await waitFor(() => expect(screen.queryAllByRole("listbox")).toHaveLength(0));
    await user.click(timeButton());
    expectWheelTime(hour, minute);
    expectDate("Дата", "2026-12-01");
  },
);

test("LAM-T16 arrows move one step and Home and End reach the limits of each wheel", async () => {
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-12-01 10:15")}
      onChange={vi.fn()}
    />,
  );
  const user = userEvent.setup();
  await user.click(timeButton());
  hourList().focus();
  await user.keyboard("{ArrowDown}");
  expectWheelTime(11, 15);
  await user.keyboard("{End}");
  expectWheelTime(23, 15);
  minuteList().focus();
  await user.keyboard("{ArrowUp}");
  expectWheelTime(23, 10);
  await user.keyboard("{Home}");
  expectWheelTime(23, 0);
  expectDate("Дата", "2026-12-01");
});

test("LAM-T17 clicking the neighboring values above midnight selects 23:55 on the same day", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-12-01 00:00")}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  await user.click(timeButton());
  for (const [list, value] of [
    [hourList(), "23"],
    [minuteList(), "55"],
  ]) {
    const neighbor = within(list)
      .getAllByText(value)
      .find((item) => item.closest('[aria-hidden="true"]'));
    expect(neighbor).toBeInTheDocument();
    await user.click(neighbor);
  }
  expectWheelTime(23, 55);
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-12-01 23:55");
});

test("LAM-T18 a coarse pointer opens both wheels and accepts a new time in the mobile dialog", async () => {
  setPointer("coarse");
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-12-01 10:00")}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  await user.click(timeButton());
  expect(within(await screen.findByRole("dialog")).getAllByRole("listbox")).toHaveLength(2);
  await user.click(hourOption(11));
  await user.click(minuteOption(15));
  await user.click(screen.getByRole("button", { name: "Выбрать" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-12-01 11:15");
  expectDate("Дата", "2026-12-01");
});

test.each([
  ["fine", "empty"],
  ["coarse", "empty"],
  ["fine", "cleared"],
])(
  "LAM-T19 %s pointer, %s field: untouched midnight is published only on confirmation",
  async (pointer, state) => {
    setPointer(pointer);
    const initialValue = state === "cleared" ? dayjs("2026-12-02 22:00") : null;
    const onChange = vi.fn();
    renderWithProviders(
      <TimeDraft
        initialValue={initialValue}
        onChange={onChange}
      />,
    );
    const user = userEvent.setup();
    const closeWheel = async (name) => {
      await user.click(screen.getByRole("button", { name }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    };

    if (state === "cleared") {
      await user.click(dateField("Дата").getByRole("button", { name: "Очистить значение" }));
      expect(onChange).toHaveBeenLastCalledWith(null);
      await user.click(timeButton());
      expectWheelTime(0, 0);
      await closeWheel("Отмена");
      expectDate("Дата", "");
      expect(timeButton()).toHaveAccessibleName("Выберите время");
      onChange.mockClear();
    }

    await user.click(timeButton());
    expectWheelTime(0, 0);
    expect(onChange).not.toHaveBeenCalled();
    await closeWheel("Выбрать");
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.calls[0][0].format("YYYY-MM-DD HH:mm")).toBe("2026-11-30 00:00");
    expectDate("Дата", "2026-11-30");

    await user.click(timeButton());
    expectWheelTime(0, 0);
    await user.click(minuteOption(15));
    expect(onChange.mock.calls.at(-1)[0].format("HH:mm")).toBe("00:15");
    await closeWheel("Отмена");
    expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-11-30 00:00");
    expectDate("Дата", "2026-11-30");
  },
);

test.each([
  ["fine", "accepted"],
  ["coarse", "accepted"],
  ["fine", "empty"],
])("LAM-T20 %s pointer: Escape in the action bar restores the %s value", async (pointer, state) => {
  setPointer(pointer);
  const initialValue = state === "accepted" ? dayjs("2026-12-02 10:00") : null;
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={initialValue}
      onChange={onChange}
    />,
  );
  const user = userEvent.setup();
  if (state === "accepted") {
    await user.click(timeButton());
    await user.click(minuteOption(15));
    await user.click(screen.getByRole("button", { name: "Выбрать" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  }

  await user.click(timeButton());
  await user.click(minuteOption(30));
  expect(onChange.mock.calls.at(-1)[0].minute()).toBe(30);
  const accept = screen.getByRole("button", { name: "Выбрать" });
  accept.focus();
  expect(accept).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  if (state === "empty") {
    expect(onChange).toHaveBeenLastCalledWith(null);
    expectDate("Дата", "");
    expect(timeButton()).toHaveAccessibleName("Выберите время");
  } else {
    expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-12-02 10:15");
    expectDate("Дата", "2026-12-02");
    await user.click(timeButton());
    expectWheelTime(10, 15);
  }
});
