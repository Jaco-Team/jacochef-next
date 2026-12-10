import { expect, test } from "vitest";
import {
  buildContestRelativePeriod,
  clampContestDates,
  getContestDateBounds,
  getSamaraDate,
  validateContestFilters,
} from "@/components/bi/cafe_performance/contest/model";

const filters = {
  point_list: [{ id: 1 }],
  nomination: "kitchen_load",
  employee_id: null,
  date_start: "2026-09-01",
  date_end: "2026-12-07",
};
const now = new Date("2026-12-06T20:01:00Z");

test("CON-D01 campaign upper bound follows Samara midnight and closes on December 31", () => {
  expect(getSamaraDate(new Date("2026-12-06T19:59:59Z"))).toBe("2026-12-06");
  expect(getSamaraDate(now)).toBe("2026-12-07");
  expect(getContestDateBounds(now)).toEqual({
    minDate: "2026-09-01",
    maxDate: "2026-12-07",
    unavailable: false,
  });
  expect(getContestDateBounds(new Date("2027-01-03T08:00:00Z")).maxDate).toBe("2026-12-31");
  expect(getContestDateBounds(new Date("2026-08-31T08:00:00Z")).unavailable).toBe(true);
});

test.each([
  ["2026-09-01", "2026-12-07", true],
  ["2026-08-31", "2026-09-01", false],
  ["2026-12-07", "2026-12-08", false],
  ["2026-12-07", "2026-09-01", false],
  ["2026-09-31", "2026-10-01", false],
  [null, "2026-12-07", false],
])(
  "CON-D02 manual dates %s–%s are validated without changing input",
  (date_start, date_end, valid) => {
    const value = { ...filters, date_start, date_end };
    const original = { ...value };
    expect(validateContestFilters(value, now) === "").toBe(valid);
    expect(value).toEqual(original);
  },
);

test.each([
  ["day", "2026-09-03", "2026-09-03"],
  ["week", "2026-09-01", "2026-09-03"],
  ["month", "2026-09-01", "2026-09-03"],
])("CON-D03 %s preset clips only at the campaign start", (type, date_start, date_end) => {
  expect(buildContestRelativePeriod(type, new Date("2026-09-03T08:00:00Z"))).toEqual({
    date_start,
    date_end,
  });
});

test.each([
  ["day", "2026-12-31"],
  ["week", "2026-12-25"],
  ["month", "2026-12-02"],
])("CON-D04 %s preset after campaign closes at its last day", (type, date_start) => {
  expect(buildContestRelativePeriod(type, new Date("2027-01-03T08:00:00Z"))).toEqual({
    date_start,
    date_end: "2026-12-31",
  });
});

test.each([
  ["2026-08-25", "2026-08-31", "2026-09-01", "2026-09-01"],
  ["2026-08-31", "2026-09-03", "2026-09-01", "2026-09-03"],
  ["2026-12-08", "2027-01-01", "2026-12-07", "2026-12-07"],
  ["2026-12-07", "2026-12-07", "2026-12-07", "2026-12-07"],
])(
  "CON-D05 inherited %s–%s clips to closest valid dates without defaulting the full campaign",
  (start, end, date_start, date_end) => {
    const source = { ...filters, period_type: "day", date_start: start, date_end: end };
    expect(clampContestDates(source, now)).toEqual({ ...source, date_start, date_end });
    expect(source.date_start).toBe(start);
  },
);
