import dayjs from "dayjs";

import { api_laravel } from "@/src/api_new";

/** Последний закрытый месяц: текущий ещё не полный, и сравнивать его с прошлым нельзя. */
export function defaultPeriod() {
  const month = dayjs().startOf("month").subtract(1, "month");
  return { start: month.format("YYYY-MM-DD"), end: month.endOf("month").format("YYYY-MM-DD") };
}

export async function requestDashboard(method, { points, start, end }) {
  const response = await api_laravel("crm", method, {
    points: points.map((point) => ({ id: point.id })),
    date_start: start,
    date_end: end,
  });
  const data = response?.data;
  if (!data?.st) {
    throw new Error(data?.text || "Не удалось загрузить данные");
  }
  return data;
}
