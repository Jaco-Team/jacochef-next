import { expect } from "vitest";
import { fireEvent, screen, within } from "../../render";

export function dateField(label) {
  return within(screen.getByRole("group", { name: label }));
}

export function expectDate(label, isoDate) {
  const sections = dateField(label).getAllByRole("spinbutton");
  expect(sections.map((part) => part.getAttribute("aria-label"))).toEqual(["День", "Месяц", "Год"]);
  const expected = isoDate ? isoDate.split("-").reverse() : ["ДД", "ММ", "ГГГГ"];
  expect(sections.map((part) => part.textContent)).toEqual(expected);
}

export function calendarButton(label) {
  return dateField(label).getByRole("button", { name: /^Выберите дату/ });
}

export function selectDay(label, day) {
  fireEvent.click(calendarButton(label));
  fireEvent.click(screen.getByRole("gridcell", { name: String(day) }));
}
