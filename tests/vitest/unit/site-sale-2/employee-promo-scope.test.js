import { expect, test } from "vitest";
import {
  parseEmployeePromoTemplateRoute,
  employeePromoTemplatePath,
  employeePromoScopeKey,
  availableEmployeePromoAppointments,
  availableEmployeePromoTerritories,
} from "@/components/site_sale_2/employeePromoScope";
import {
  getEmptyEmployeePromoForm,
  hydrateEmployeePromoConfig,
  buildEmployeePromoConfigPayload,
} from "@/components/site_sale_2/employeePromoConfig";

test.each(["0", "1", "46"])("keeps existing numeric territory route %s", (id) => {
  expect(parseEmployeePromoTemplateRoute(id)).toEqual({ initialPromoCity: Number(id) });
  expect(employeePromoTemplatePath(Number(id))).toBe(`/site_sale_2/employee_promos/${id}`);
});

test("appointment route is independent from city with the same id", () => {
  expect(parseEmployeePromoTemplateRoute("appointment-46")).toEqual({
    initialPromoCity: 0,
    initialPromoAppointment: 46,
  });
  expect(employeePromoTemplatePath(0, 46)).toBe("/site_sale_2/employee_promos/appointment-46");
  expect(employeePromoScopeKey({ promo_city: 46 })).not.toBe(
    employeePromoScopeKey({ promo_city: 0, promo_appointment_id: 46 }),
  );
});

test.each([
  "appointment-0",
  "appointment--1",
  "appointment-01",
  "appointment-1.2",
  "appointment-9007199254740992",
  "-1",
  "1.5",
  "1x",
  "9007199254740992",
  "",
  undefined,
  ["1"],
])("rejects malformed or unsafe route %j", (id) => {
  expect(parseEmployeePromoTemplateRoute(id)).toBeNull();
});

test("current, inactive and scheduled templates all reserve their appointment", () => {
  const templates = [
    { promo_appointment_id: 33, config: { is_active: 1 } },
    { promo_appointment_id: 46, config: { is_active: 0 } },
    { promo_appointment_id: 47, scheduled_config: { is_active: 1 } },
    { promo_city: 48, config: { is_active: 1 } },
  ];
  expect(
    availableEmployeePromoAppointments(
      templates,
      [33, 46, 47, 48].map((id) => ({ id, name: String(id) })),
    ),
  ).toEqual([{ id: 48, name: "48" }]);
});

test("appointment template never occupies network or blocks city creation", () => {
  expect(
    availableEmployeePromoTerritories(
      [{ promo_city: 0, promo_appointment_id: 33, config: { is_active: 1 } }],
      [{ id: 1, name: "Тольятти" }],
    ),
  ).toEqual([
    { id: 0, name: "Вся сеть" },
    { id: 1, name: "Тольятти" },
  ]);
});

test("legacy network/city conflicts and occupied territories remain", () => {
  const cities = [
    { id: 1, name: "Тольятти" },
    { id: 2, name: "Самара" },
  ];
  expect(
    availableEmployeePromoTerritories([{ promo_city: 0, config: { is_active: 1 } }], cities),
  ).toEqual([]);
  expect(
    availableEmployeePromoTerritories([{ promo_city: 1, config: { is_active: 1 } }], cities),
  ).toEqual([cities[1]]);
});

test("appointment config survives hydration and serializes network geography", () => {
  const form = hydrateEmployeePromoConfig({
    promo_city: 2,
    promo_appointment_id: 46,
    promo_in_count: 2,
    promo_items_sale: "[]",
  });
  expect(form.promo_appointment_id).toBe(46);
  expect(form.city).toBe(0);
  expect(buildEmployeePromoConfigPayload({ ...form, city: 2 })).toMatchObject({
    promo_appointment_id: 46,
    promo_city: 0,
    promo_point: 0,
    promo_in_count: 2,
  });
});

test("legacy city hydration and payload retain their territory", () => {
  const form = hydrateEmployeePromoConfig({ promo_city: 2, promo_in_count: 1 });
  expect(buildEmployeePromoConfigPayload(form)).toMatchObject({
    promo_appointment_id: 0,
    promo_city: 2,
    promo_point: 0,
  });
  expect(getEmptyEmployeePromoForm().promo_appointment_id).toBe(0);
});
