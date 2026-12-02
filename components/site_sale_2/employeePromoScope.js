export function employeePromoAppointmentId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function employeePromoScopeKey(template) {
  const appointment = employeePromoAppointmentId(template?.promo_appointment_id);
  return appointment > 0
    ? `appointment:${appointment}`
    : `territory:${Number(template?.promo_city) || 0}`;
}

export function employeePromoTemplatePath(promoCity, promoAppointment = 0) {
  const appointment = employeePromoAppointmentId(promoAppointment);
  return `/site_sale_2/employee_promos/${appointment > 0 ? `appointment-${appointment}` : promoCity}`;
}

export function parseEmployeePromoTemplateRoute(value) {
  if (typeof value !== "string") return null;
  const appointmentMatch = /^appointment-([1-9]\d*)$/.exec(value);
  if (appointmentMatch) {
    const appointment = employeePromoAppointmentId(appointmentMatch[1]);
    return appointment > 0 ? { initialPromoCity: 0, initialPromoAppointment: appointment } : null;
  }
  if (!/^\d+$/.test(value)) return null;
  const city = Number(value);
  return Number.isSafeInteger(city) && city >= 0 ? { initialPromoCity: city } : null;
}

export function employeePromoVersionActive(config) {
  return (
    !!config &&
    (config.is_active == null || config.is_active === true || Number(config.is_active) === 1)
  );
}

export function employeePromoTemplateHasActiveState(template) {
  return [template?.config, template?.scheduled_config].some(employeePromoVersionActive);
}

export function availableEmployeePromoTerritories(templates, cities) {
  const territories = (Array.isArray(templates) ? templates : []).filter(
    (template) => employeePromoAppointmentId(template?.promo_appointment_id) === 0,
  );
  const occupied = new Set(territories.map((template) => Number(template.promo_city) || 0));
  const hasNetwork = territories.some(
    (template) =>
      Number(template.promo_city) === 0 && employeePromoTemplateHasActiveState(template),
  );
  const hasCity = territories.some(
    (template) => Number(template.promo_city) > 0 && employeePromoTemplateHasActiveState(template),
  );
  return [
    { id: 0, name: "Вся сеть" },
    ...(cities || []).filter((city) => Number(city.id) > 0),
  ].filter(
    (option) =>
      !occupied.has(Number(option.id)) && (Number(option.id) === 0 ? !hasCity : !hasNetwork),
  );
}

export function availableEmployeePromoAppointments(templates, appointments) {
  const occupied = new Set(
    (templates || []).map((template) => employeePromoAppointmentId(template?.promo_appointment_id)),
  );
  return (appointments || []).filter(
    (appointment) =>
      employeePromoAppointmentId(appointment?.id) > 0 && !occupied.has(Number(appointment.id)),
  );
}
