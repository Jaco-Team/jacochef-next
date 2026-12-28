export const CONTEST_NOMINATIONS = [
  { id: "kitchen_load", name: "Король кухни" },
  { id: "quality", name: "Безупречность в работе" },
  { id: "manager_speed", name: "Скорость и точность" },
  { id: "courier", name: "Мастер логистики" },
];

export const CONTEST_METRICS = {
  kitchen_load: [
    { key: "cook_seconds", label: "Поварская нагрузка", format: "duration" },
    { key: "worked_seconds", label: "Отработано поваром", format: "duration" },
    { key: "workload_min_per_hour", label: "Нагрузка, мин/ч", format: "number" },
    { key: "worked_days", label: "Отработано дней", format: "integer" },
    { key: "participation_seconds", label: "Отработано поваром с 01.09", format: "duration", optional: true },
  ],
  quality: [
    { key: "confirmed_errors", label: "Подтверждённые ошибки", format: "integer" },
    { key: "confirmed_remarks", label: "Подтверждённые замечания", format: "integer" },
    { key: "worked_days", label: "Отработано дней", format: "integer" },
    { key: "participation_seconds", label: "Отработано часов с 01.09", format: "duration", optional: true },
  ],
  manager_speed: [
    { key: "responsible_days", label: "Дней ответственным", format: "integer" },
    { key: "measured_orders", label: "Заказов с измерением", format: "integer" },
    { key: "orders_over_40", label: "Заказы дольше 40 минут", format: "integer" },
    { key: "handoff_avg_seconds", label: "Среднее время отдачи", format: "duration" },
  ],
  courier: [
    { key: "delivered_orders", label: "Выполненные доставки", format: "integer" },
    { key: "confirmed_errors", label: "Подтверждённые ошибки", format: "integer" },
    { key: "waiting_remarks", label: "Замечания об ожидании", format: "integer" },
    { key: "delivery_avg_seconds", label: "Среднее время", format: "duration", optional: true },
    { key: "radius_avg_seconds", label: "Среднее время в радиусе", format: "duration", optional: true },
    { key: "participation_seconds", label: "Отработано курьером с 01.09", format: "duration", optional: true },
  ],
};

// Рейтинги курьеров по времени: id — поле строки с местом, допуском и причиной.
export const COURIER_TIME_RATINGS = [
  { id: "by_avg_time", label: "Среднее время", average: "delivery_avg_seconds", orders: "timed_orders" },
  { id: "by_time", label: "Среднее время в радиусе", average: "radius_avg_seconds", orders: "radius_orders" },
];

export const getContestMetrics = (nomination) => CONTEST_METRICS[nomination] || [];

const finiteNumber = (value) =>
  (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
  Number.isFinite(Number(value));

const metricValue = (key) => (row) => {
  const raw = row.metrics?.[key];
  return finiteNumber(raw) ? Number(raw) : null;
};
const managerRatio = (row) => {
  const long = metricValue("orders_over_40")(row);
  const days = metricValue("responsible_days")(row);
  return long != null && days > 0 ? long / days : null;
};
// Без места участники идут по показателю номинации, пустые значения — последними.
const NOMINATION_ORDER = {
  kitchen_load: [[metricValue("workload_min_per_hour"), -1]],
  quality: [[metricValue("confirmed_errors"), 1], [metricValue("worked_days"), -1]],
  manager_speed: [[managerRatio, 1]],
  courier: [[metricValue("delivered_orders"), -1]],
  by_avg_time: [[metricValue("delivery_avg_seconds"), 1]],
  by_time: [[metricValue("radius_avg_seconds"), 1]],
};

export function sortContestRows(rows, field, direction, nomination = null) {
  const compare = (left, right) => (left < right ? -1 : left > right ? 1 : 0);
  const value = (row) => {
    const raw = row[field] ?? row.metrics?.[field] ?? null;
    return field === "employee_name" ? raw : finiteNumber(raw) ? Number(raw) : null;
  };
  const nominationOrder = (left, right) => {
    for (const [read, sign] of field === "rank" ? NOMINATION_ORDER[nomination] || [] : []) {
      const a = read(left);
      const b = read(right);
      const order = a == null || b == null ? compare(a == null, b == null) : compare(a, b) * sign;
      if (order) return order;
    }
    return 0;
  };
  return [...rows].sort((left, right) => {
    const pointOrder = compare(Number(left.point_id), Number(right.point_id));
    if (pointOrder) return pointOrder;
    const a = value(left);
    const b = value(right);
    const order =
      (a == null || b == null
        ? compare(a == null, b == null)
        : compare(a, b) * (direction === "desc" ? -1 : 1)) || nominationOrder(left, right);
    return (
      order ||
      compare(left.employee_name ?? "", right.employee_name ?? "") ||
      compare(Number(left.employee_id), Number(right.employee_id))
    );
  });
}

export function formatContestDuration(value) {
  if (!finiteNumber(value) || Number(value) < 0) return "—";
  const seconds = Math.round(Number(value));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) return `${hours} ч ${minutes} мин${rest ? ` ${rest} сек` : ""}`;
  if (minutes > 0) return `${minutes} мин${rest ? ` ${rest} сек` : ""}`;
  return `${rest} сек`;
}

export function formatContestClock(value) {
  if (!finiteNumber(value) || Number(value) < 0) return "—";
  const seconds = Math.round(Number(value));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const participationMonth = new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC" });

const participationDuration = (seconds) =>
  seconds === 0 ? "0 ч" : formatContestDuration(seconds).replace(/ ч 0 мин$/, " ч");

export function contestVacationHoursPerDay(participation) {
  return participation?.mode === "monthly" && positiveId(participation.vacation_hours_per_day)
    ? Number(participation.vacation_hours_per_day)
    : null;
}

export function contestParticipationMonths(months) {
  if (!Array.isArray(months)) return [];
  return months.filter((item) => /^\d{4}-(0[1-9]|1[0-2])$/.test(item?.month)).map((item) => {
    const name = participationMonth.format(new Date(item.month + "-01T00:00:00Z"));
    return {
      label: name[0].toUpperCase() + name.slice(1),
      status: item.status,
      hours: participationDuration(item.seconds),
      qualifyingHours: Object.hasOwn(item, "qualifying_seconds") ? participationDuration(item.qualifying_seconds) : undefined,
      vacation: Number.isInteger(item.vacation_days) && item.vacation_days >= 0
        ? `${item.vacation_days} дн. · ${participationDuration(item.vacation_seconds)}`
        : "—",
      shiftDates: Array.isArray(item.vacation_shift_dates)
        ? item.vacation_shift_dates.filter(validDate).map(formatContestDate)
        : [],
    };
  });
}

export function contestHoursShortfall(reason, months, minHours) {
  if (Array.isArray(months)) {
    const missing = contestParticipationMonths(months).filter((item) => item.status === "shortfall");
    if (!missing.length) return null;
    const target = positiveId(minHours) ? ` из ${minHours} ч` : "";
    const caption = missing.map(({ label, hours, qualifyingHours }) =>
      `${label} · ${qualifyingHours ?? hours}${target}`).join(" · ");
    return { text: reason || `Недостаточно часов. ${caption}`, caption };
  }
  // В сохранённых версиях до помесячного допуска часы указаны только в причине.
  const match =
    typeof reason === "string"
      ? reason.match(/Отработано (\d+) ч(?: \d+ мин)?, для участия нужно больше (\d+) ч\./)
      : null;
  return match ? { text: match[0], caption: `${match[1]} из ${match[2]} ч` } : null;
}

// На своей вкладке рейтинг по времени заменяет в строке место, допуск и причину.
const courierTimeRow = (row, id) => (row?.[id] ? { ...row, ...row[id] } : row);

export function courierTimeContest(contest, { id }) {
  const { data, detail, sortBy, sortDir } = contest;
  return {
    ...contest,
    data: {
      ...data,
      rows: sortContestRows(data.rows.map((row) => courierTimeRow(row, id)), sortBy, sortDir, id),
      meta: {
        ...data.meta,
        points: data.meta.points?.map((point) => ({
          ...point,
          ranked_count: point[`${id}_ranked_count`],
        })),
      },
    },
    detail: {
      ...detail,
      employee: courierTimeRow(detail?.employee, id),
      data: detail?.data ? { ...detail.data, summary: courierTimeRow(detail.data.summary, id) } : detail?.data,
    },
  };
}

export function formatContestNumber(value, digits = 2) {
  return finiteNumber(value)
    ? Number(value).toLocaleString("ru-RU", { maximumFractionDigits: digits })
    : "—";
}

export function formatContestWorkload(value) {
  return finiteNumber(value)
    ? Number(value).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "—";
}

export function formatContestDate(value) {
  if (typeof value !== "string") return "—";
  const date = value.slice(0, 10);
  return validDate(date) ? date.split("-").reverse().join(".") : "—";
}

export function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function contestCalculatedPeriod(point, requested) {
  const period = point?.calculated_period;
  if (
    !validDate(period?.date_start) ||
    !validDate(period?.date_end) ||
    period.date_start > period.date_end ||
    !validDate(requested?.date_start) ||
    !validDate(requested?.date_end) ||
    period.date_start < requested.date_start ||
    period.date_end > requested.date_end ||
    (period.date_start === requested.date_start && period.date_end === requested.date_end)
  )
    return null;
  return period;
}

export function positiveId(value) {
  return (
    (typeof value === "number" || typeof value === "string") &&
    /^[1-9]\d*$/.test(String(value)) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) <= 2147483647
  );
}

export function getContestPoints(points, config) {
  if (!Array.isArray(config?.point_ids) || !config.point_ids.every(positiveId)) return [];
  const ids = new Set(config.point_ids.map(Number));
  return (Array.isArray(points) ? points : []).filter(
    (point) => positiveId(point?.id) && ids.has(Number(point.id)),
  );
}

export function scopeContestPoints(filters, points) {
  const allowed = new Map(points.map((point) => [Number(point.id), point]));
  return {
    ...filters,
    point_list: (Array.isArray(filters.point_list) ? filters.point_list : [])
      .filter((point) => allowed.has(Number(point?.id)))
      .map((point) => allowed.get(Number(point.id))),
  };
}

export function validateContestPoints(filters, points, config) {
  if (!Array.isArray(config?.point_ids) || !config.point_ids.every(positiveId))
    return "Не удалось загрузить список кафе конкурса. Обновите страницу.";
  if (!points.length) return "Нет доступных вам кафе конкурса.";
  if (!Array.isArray(filters.point_list) || !filters.point_list.length)
    return "Выберите кафе для конкурса.";
  const ids = new Set(points.map((point) => Number(point.id)));
  return filters.point_list.some((point) => !ids.has(Number(point?.id)))
    ? "Выберите кафе, участвующие в конкурсе."
    : "";
}

export const CONTEST_PERIOD = { date_start: "2026-09-01", date_end: "2026-12-31" };

export function getSamaraDate(now = new Date()) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Samara",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function getContestDateBounds(now = new Date()) {
  const period = CONTEST_PERIOD;
  const today = getSamaraDate(now);
  return {
    minDate: period.date_start,
    maxDate: today ? [today, period.date_end].sort()[0] : "",
    unavailable: !today || today < period.date_start,
  };
}

export function contestDateBoundsHint(bounds) {
  if (!bounds.maxDate) return "Не удалось определить текущую дату.";
  if (bounds.unavailable) return `Конкурс начинается ${formatContestDate(bounds.minDate)}.`;
  return `Выберите даты конкурса с ${formatContestDate(bounds.minDate)} по ${formatContestDate(bounds.maxDate)} включительно.`;
}

export function validateContestDateRange(filters, bounds) {
  if (bounds.unavailable) return contestDateBoundsHint(bounds);
  if (!validDate(filters.date_start) || !validDate(filters.date_end))
    return "Укажите существующие даты в формате ГГГГ-ММ-ДД.";
  if (filters.date_start > filters.date_end)
    return "Дата начала не должна быть позже даты окончания.";
  if (filters.date_start < bounds.minDate || filters.date_end > bounds.maxDate)
    return contestDateBoundsHint(bounds);
  return "";
}

export function clampContestDates(filters, now = new Date()) {
  const bounds = getContestDateBounds(now);
  if (
    bounds.unavailable ||
    !validDate(filters.date_start) ||
    !validDate(filters.date_end) ||
    filters.date_start > filters.date_end
  )
    return filters;
  const clamp = (date) =>
    date < bounds.minDate ? bounds.minDate : date > bounds.maxDate ? bounds.maxDate : date;
  return { ...filters, date_start: clamp(filters.date_start), date_end: clamp(filters.date_end) };
}

export function buildContestRelativePeriod(periodType, now = new Date()) {
  const bounds = getContestDateBounds(now);
  if (bounds.unavailable) return { date_start: null, date_end: null };
  const days = periodType === "week" ? 6 : periodType === "month" ? 29 : 0;
  const start = new Date(`${bounds.maxDate}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - days);
  const dateStart = start.toISOString().slice(0, 10);
  return {
    date_start: dateStart < bounds.minDate ? bounds.minDate : dateStart,
    date_end: bounds.maxDate,
  };
}

export function supportsContestVersions(filters, now = new Date()) {
  return (
    filters?.point_list?.length === 1 &&
    positiveId(filters.point_list[0]?.id) &&
    !validateContestDateRange(filters, getContestDateBounds(now))
  );
}

export function isFinalContestPeriod(filters, now = new Date()) {
  return (
    filters?.date_start === CONTEST_PERIOD.date_start &&
    filters.date_end === CONTEST_PERIOD.date_end &&
    getSamaraDate(now) > CONTEST_PERIOD.date_end
  );
}

export function validateContestFilters(filters = {}, now = new Date()) {
  if (!Array.isArray(filters.point_list) || !filters.point_list.length)
    return "Выберите хотя бы одно кафе.";
  if (filters.point_list.some((point) => !positiveId(point?.id)))
    return "Некорректный список кафе.";
  if (!validDate(filters.date_start) || !validDate(filters.date_end))
    return "Укажите обе даты в формате ГГГГ-ММ-ДД.";
  const days =
    (Date.parse(`${filters.date_end}T00:00:00Z`) - Date.parse(`${filters.date_start}T00:00:00Z`)) /
      86400000 +
    1;
  if (days < 1 || days > 366)
    return "Выберите корректный период продолжительностью не более 366 дней.";
  const dateIssue = validateContestDateRange(filters, getContestDateBounds(now));
  if (dateIssue) return dateIssue;
  if (!CONTEST_NOMINATIONS.some((item) => item.id === filters.nomination))
    return "Выберите номинацию.";
  if (filters.employee_id != null && !positiveId(filters.employee_id))
    return "Некорректный сотрудник.";
  if (filters.version_id != null && !positiveId(filters.version_id)) return "Некорректная версия итогов.";
  if (filters.version_id != null && !supportsContestVersions(filters, now))
    return "Для просмотра версии выберите одно кафе.";
  return "";
}

export function contestBaseKey(filters = {}) {
  return JSON.stringify({
    date_start: filters.date_start ?? null,
    date_end: filters.date_end ?? null,
    point_ids: [
      ...new Set(
        (Array.isArray(filters.point_list) ? filters.point_list : []).map((point) =>
          Number(point?.id),
        ),
      ),
    ].sort((a, b) => a - b),
  });
}

export function buildContestPayload(
  applied,
  { page = 0, perPage = 50, sortBy = "rank", sortDir = "asc", allParticipants = false } = {},
) {
  return {
    date_start: applied.date_start,
    date_end: applied.date_end,
    point_list: [...new Set(applied.point_list.map((point) => Number(point.id)))].map((id) => ({
      id,
    })),
    nomination: applied.nomination,
    ...(applied.version_id != null ? { version_id: applied.version_id } : {}),
    ...(applied.employee_id != null ? { employee_id: Number(applied.employee_id) } : {}),
    sort_by: sortBy,
    sort_dir: sortDir,
    ...(allParticipants === true
      ? { all_participants: true }
      : { page: page + 1, per_page: perPage }),
  };
}

export function buildContestDetailsPayload(
  applied,
  employee,
  { page = 0, perPage = 50, date = null } = {},
) {
  return {
    date_start: applied.date_start,
    date_end: applied.date_end,
    point_id: Number(employee.point_id),
    employee_id: Number(employee.employee_id),
    nomination: applied.nomination,
    ...(applied.version_id != null ? { version_id: applied.version_id } : {}),
    ...(date ? { date } : {}),
    sort_by: "date",
    sort_dir: "asc",
    page: page + 1,
    per_page: perPage,
  };
}

export const contestQueryKey = (payload) => JSON.stringify(payload);

export function contestEmployeeName(value, fallback = "Сотрудник") {
  const name = typeof value === "string" ? value.trim() : "";
  return name && !/^Сотрудник\s*(?:#|№|ID)\s*\d+$/i.test(name) ? name : fallback;
}

export function buildContestParticipants(rows = []) {
  const employees = new Map();
  rows.forEach((row) => {
    if (!positiveId(row?.employee_id)) return;
    const id = Number(row.employee_id);
    const item = employees.get(id) || {
      id,
      name: "Сотрудник",
      places: new Set(),
      roles: new Set(),
      pairs: new Set(),
    };
    const name = contestEmployeeName(row.employee_name, "");
    if (name) item.name = name;
    const pair = [row.point_name, row.role].filter(Boolean).join(" · ");
    if (pair) item.pairs.add(pair);
    if (row.point_name) item.places.add(row.point_name);
    if (row.role) item.roles.add(row.role);
    employees.set(id, item);
  });
  const items = [...employees.values()];
  const contexts = (item) => {
    const place = [...item.places].sort().join("; ");
    const role = [...item.roles].sort().join("; ");
    return [place, role, [...item.pairs].sort().join("; ")];
  };
  return items.map((item) => {
    const namesakes = items.filter(
      (other) => other.name.toLocaleLowerCase("ru") === item.name.toLocaleLowerCase("ru"),
    );
    const choices = contexts(item);
    const context =
      namesakes.length > 1
        ? choices.find(
            (value, index) =>
              value &&
              namesakes.every((other) => other === item || contexts(other)[index] !== value),
          ) || choices[2]
        : "";
    return {
      id: item.id,
      name: item.name,
      label: context ? `${item.name} · ${context}` : item.name,
    };
  });
}
