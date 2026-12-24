import dayjs from "dayjs";

import { api_laravel } from "@/src/api_new";

const MODULE = "stat_sale";

export const SOURCE_FILTER_OPTIONS = [
  { id: "site", name: "Сайт" },
  { id: "cafe", name: "Кафе" },
  { id: "kc", name: "КЦ" },
];
export const ALL_SOURCE_KEYS = SOURCE_FILTER_OPTIONS.map((source) => source.id);

export const GRANULARITY_LABELS = {
  day: "По дням",
  week: "По неделям",
  month: "По месяцам",
};
export const GRANULARITY_AUTO = "auto";
export const GRANULARITY_OPTIONS = [
  { id: GRANULARITY_AUTO, name: "Авто" },
  { id: "day", name: GRANULARITY_LABELS.day },
  { id: "week", name: GRANULARITY_LABELS.week },
  { id: "month", name: GRANULARITY_LABELS.month },
];

/** С начала месяца по вчера: за сегодня данные ещё неполные. */
export function defaultPeriod() {
  const end = dayjs().subtract(1, "day");
  return { start: end.startOf("month").format("YYYY-MM-DD"), end: end.format("YYYY-MM-DD") };
}

/** Тело запроса по выбранным фильтрам; все направления — без поля sources. */
export function buildQuery({ points, start, end, sources }) {
  return {
    points: points.map((point) => ({ id: point.id })),
    date_start: start,
    date_end: end,
    ...(sources.length < ALL_SOURCE_KEYS.length ? { sources } : {}),
  };
}

export async function requestBlock(method, payload) {
  const response = await api_laravel(MODULE, method, payload);
  const data = response?.data;
  if (!data?.st) {
    throw new Error(data?.text || "Не удалось загрузить данные");
  }
  return data;
}
