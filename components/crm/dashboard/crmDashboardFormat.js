import dayjs from "dayjs";

import { uiColors } from "@/design-system/shared/tokens";

const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const MONTHS_NOMINATIVE = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
const MONTHS_FULL = [
  "январь",
  "февраль",
  "март",
  "апрель",
  "май",
  "июнь",
  "июль",
  "август",
  "сентябрь",
  "октябрь",
  "ноябрь",
  "декабрь",
];

const intFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const tenthFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

const isEmpty = (value) => value === null || value === undefined;
const withMinus = (value, format) => `${value < 0 ? "−" : ""}${format(Math.abs(value))}`;

/** Целое с пробелами между разрядами; нет значения — прочерк. */
export function formatInt(value) {
  if (isEmpty(value)) return "—";
  const rounded = Math.round(Number(value) || 0);
  return withMinus(rounded, (number) => intFormatter.format(number));
}

/** До десятых, без нуля в конце: 5.9, −3.7, 2; нет значения — прочерк. */
export function formatTenth(value) {
  if (isEmpty(value)) return "—";
  const rounded = roundTenth(value);
  return withMinus(rounded, (number) => tenthFormatter.format(number).replace(",", "."));
}

export function formatPercent(value) {
  return isEmpty(value) ? "—" : `${formatTenth(value)}%`;
}

function roundTenth(value) {
  const number = Number(value) || 0;
  const rounded = Math.round(Math.abs(number) * 10) / 10;
  return number < 0 && rounded !== 0 ? -rounded : rounded;
}

/** Рост зелёный, падение красное; для «плохих» показателей (ушедшие, потерянные) — наоборот. */
export function changeColor(value, growthIsBad = false) {
  const rounded = isEmpty(value) ? 0 : roundTenth(value);
  if (rounded === 0) return uiColors.text;
  return rounded > 0 !== growthIsBad ? uiColors.successHover : uiColors.danger;
}

/** pluralRu(5, ["аккаунт", "аккаунта", "аккаунтов"]) → «аккаунтов». */
export function pluralRu(value, [one, few, many]) {
  const n = Math.abs(Math.round(Number(value) || 0)) % 100;
  const last = n % 10;
  if (n > 10 && n < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

export function dateLabel(value) {
  const date = dayjs(value);
  return `${date.date()} ${MONTHS_SHORT[date.month()]} ${date.year()}`;
}

export const monthLabel = (value) => MONTHS_NOMINATIVE[dayjs(value).month()];

/** Период словами: «ноябрь 2026», «1–23 дек 2026» или «5 окт 2026 – 20 дек 2026». */
export function periodLabel(period) {
  const start = dayjs(period.date_start);
  const end = dayjs(period.date_end);
  if (start.date() === 1 && end.isSame(start.endOf("month"), "day")) {
    return `${MONTHS_FULL[start.month()]} ${start.year()}`;
  }
  if (start.isSame(end, "day")) return dateLabel(start);
  if (start.isSame(end, "month")) return `${start.date()}–${dateLabel(end)}`;
  return `${dateLabel(start)} – ${dateLabel(end)}`;
}

const HEAT_FROM = [252, 236, 239];
const HEAT_TO = [178, 18, 43];

/**
 * Один тон от светлого к тёмному. Корень сглаживает разброс: иначе из-за одной ячейки
 * с десятками тысяч аккаунтов остальные выглядят одинаково пустыми.
 */
export function heatColor(value, max) {
  const ratio = max > 0 ? Math.sqrt(Math.max(0, Number(value) || 0) / max) : 0;
  const channels = HEAT_FROM.map((from, index) => Math.round(from + (HEAT_TO[index] - from) * ratio));
  return {
    backgroundColor: `rgb(${channels.join(", ")})`,
    color: ratio > 0.52 ? "#FFFFFF" : uiColors.textStrong,
  };
}
