import { expect, test } from "vitest";
import {
  getEmployeePromoStatsTemplateOptions,
  getEmployeePromoIssueTemplatePresentation,
  getEmployeePromoTemplatePresentation,
} from "@/components/site_sale_2/employeePromoUsage";

const cities = [
  { id: 1, name: "Тольятти" },
  { id: 2, name: "Самара" },
];
const appointments = [
  { id: 8, name: "Курьер" },
  { id: 1, name: "Программист" },
];

test("template options retain inactive current and scheduled-only scopes and prefer current ids", () => {
  const options = getEmployeePromoStatsTemplateOptions(
    [
      { config: { id: 15, promo_city: 0, promo_appointment_id: 0, is_active: 0 } },
      {
        config: { id: 6, promo_city: 0, promo_appointment_id: 8, is_active: 0 },
        scheduled_config: { id: 60, promo_city: 0, promo_appointment_id: 8 },
      },
      { scheduled_config: { id: 7, promo_city: 0, promo_appointment_id: 1, is_active: 0 } },
      { config: { id: 2, promo_city: 1, promo_appointment_id: 0 } },
      { config: { id: 5, promo_city: 2, promo_appointment_id: 0 } },
    ],
    cities,
    appointments,
  );
  expect(options).toEqual([
    { id: 0, name: "Все шаблоны" },
    { id: 15, name: "Вся сеть", category: "Территория" },
    { id: 6, name: "Курьер", category: "По должности" },
    { id: 7, name: "Программист", category: "По должности" },
    { id: 2, name: "Тольятти", category: "Территория" },
    { id: 5, name: "Самара", category: "Территория" },
  ]);
});

test("unavailable malformed and duplicate ids never create incorrect filter options", () => {
  expect(
    getEmployeePromoStatsTemplateOptions(
      [
        null,
        {},
        { config: { id: 0 } },
        { config: { id: "2x" } },
        { config: { id: 6, promo_appointment_id: 8 } },
        { config: { id: 6, promo_appointment_id: 8 } },
      ],
      cities,
      appointments,
    ),
  ).toEqual([
    { id: 0, name: "Все шаблоны" },
    { id: 6, name: "Курьер", category: "По должности" },
  ]);
  expect(getEmployeePromoStatsTemplateOptions(null)).toEqual([{ id: 0, name: "Все шаблоны" }]);
});

test.each([
  [
    {
      template: { id: 6, promo_city: 0, promo_appointment_id: 8 },
      employee_promo_config_id: 6,
      appointment_id: 1,
    },
    { name: "Курьер", category: "По должности" },
  ],
  [
    { template: { id: 2, promo_city: 1, promo_appointment_id: 0 } },
    { name: "Тольятти", category: "Территория" },
  ],
  [
    { template: { id: 15, promo_city: 0, promo_appointment_id: 0 } },
    { name: "Вся сеть", category: "Территория" },
  ],
  [
    { template: null, employee_promo_config_id: 6, city_id: 1, appointment_id: 8 },
    { name: "Шаблон №6", category: null },
  ],
  [{ employee_promo_config_id: 999 }, { name: "Шаблон №999", category: null }],
  [{}, { name: "—", category: null }],
])(
  "issue label uses issued template metadata and never current employee/cafe fields %#",
  (row, expected) => {
    expect(getEmployeePromoIssueTemplatePresentation(row, cities, appointments)).toEqual(expected);
  },
);

test("missing catalogue names keep valid metadata scope without misclassifying null", () => {
  expect(
    getEmployeePromoTemplatePresentation(
      { id: 4, promo_appointment_id: 100 },
      cities,
      appointments,
    ),
  ).toEqual({ name: "Должность №100", category: "По должности" });
  expect(
    getEmployeePromoTemplatePresentation(
      { id: 4, promo_city: 100, promo_appointment_id: 0 },
      cities,
      appointments,
    ),
  ).toEqual({ name: "Город №100", category: "Территория" });
  expect(getEmployeePromoTemplatePresentation(null)).toEqual({ name: "—", category: null });
});
