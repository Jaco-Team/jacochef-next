import { useState } from "react";
import dayjs from "dayjs";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { fireEvent, renderWithProviders, screen, within } from "../../render";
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
  const picker = screen.getByRole("button", { name: /Choose time/ });
  expect(picker).toBeDisabled();
  const date = screen.getByLabelText("Дата", { exact: true });
  expect(date).toBeDisabled();
  fireEvent.change(date, { target: { value: "2026-09-09" } });
  fireEvent.click(picker);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Дата", { exact: true })).toHaveValue("2026-09-10");
  rerender(
    <DateWithEditableTimePicker
      value={value}
      onChange={onChange}
      disabled={false}
    />,
  );
  await user.click(screen.getByRole("button", { name: /Choose time/ }));
  await user.click(
    within(screen.getByRole("listbox", { name: "Select hours" })).getByRole("option", {
      name: "10 hours",
      exact: true,
    }),
  );
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-10 10:00");
});

test("LAM-T02 selecting an initially empty time uses the current calendar date", async () => {
  const onChange = vi.fn();
  renderWithProviders(<TimeDraft onChange={onChange} />);
  expect(screen.getByLabelText("Дата", { exact: true })).toHaveValue("");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Choose time", exact: true }));
  await user.click(
    within(screen.getByRole("listbox", { name: "Select hours" })).getByRole("option", {
      name: "10 hours",
      exact: true,
    }),
  );
  await user.click(
    within(screen.getByRole("listbox", { name: "Select minutes" })).getByRole("option", {
      name: "30 minutes",
      exact: true,
    }),
  );
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-11-30 10:30");
  expect(screen.getByLabelText("Дата", { exact: true })).toHaveValue("2026-11-30");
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
  await user.click(screen.getByRole("button", { name: /Choose time/ }));
  await user.click(
    within(screen.getByRole("listbox", { name: "Select minutes" })).getByRole("option", {
      name: "30 minutes",
      exact: true,
    }),
  );
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-10 23:30");
  expect(screen.getByLabelText("Дата", { exact: true })).toHaveValue("2026-09-10");
});

test("LAM-T04 changing a calendar date keeps hours and minutes, and subsequent time edits keep that date", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-09-10 23:30")}
      onChange={onChange}
    />,
  );
  fireEvent.change(screen.getByLabelText("Дата", { exact: true }), {
    target: { value: "2026-09-09" },
  });
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange.mock.calls[0][0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-09 23:30");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: /Choose time/ }));
  await user.click(
    within(screen.getByRole("listbox", { name: "Select hours" })).getByRole("option", {
      name: "10 hours",
      exact: true,
    }),
  );
  expect(onChange.mock.calls.at(-1)[0].format("YYYY-MM-DD HH:mm")).toBe("2026-09-09 10:30");
  expect(screen.getByLabelText("Дата", { exact: true })).toHaveValue("2026-09-09");
});

test("LAM-T05 clearing the calendar date passes an empty value to the form", () => {
  const onChange = vi.fn();
  renderWithProviders(
    <TimeDraft
      initialValue={dayjs("2026-09-10 23:30")}
      onChange={onChange}
    />,
  );
  fireEvent.change(screen.getByLabelText("Дата", { exact: true }), { target: { value: "" } });
  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  expect(screen.getByLabelText("Дата", { exact: true })).toHaveValue("");
});
