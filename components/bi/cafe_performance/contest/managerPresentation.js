export const PREORDER_START_HELP =
  "Для предзаказа отсчёт начинается с выхода на стол или начала приготовления первой позиции — что произошло раньше.";

export const PREORDER_LIMIT_HELP =
  "Предзаказ считается нарушением, только если прошло больше 40 минут и кухня выдала его позже назначенного времени.";

export const NO_KITCHEN_HELP =
  "Продажи без приготовления не входят в замеры, среднее время отдачи и число пропусков.";

export const FULL_DATES_HELP =
  "В графике выдача указана раньше оформления. Для проверки порога используем полные даты и время. Если они не подтверждают выдачу, замер отсутствует.";

export const MANAGER_METRIC_HELP = {
  responsible_days:
    "Число дней, когда сотрудник назначен ответственным за кафе. Каждый день учитывается один раз. Прочерк — значение не определено.",
  measured_orders:
    "Учитываются обычные заказы с корректным временем оформления и отдачи, а также предзаказы с замером до выдачи кухней. " +
    PREORDER_START_HELP + " " + FULL_DATES_HELP + " " + NO_KITCHEN_HELP,
  orders_over_40:
    "Для обычного заказа от оформления до отдачи должно пройти строго больше 40 минут. Ровно 40 минут не учитывается. " +
    PREORDER_LIMIT_HELP +
    " Для места число таких заказов делится на дни ответственным. Чем меньше результат, тем выше место. При равном результате место общее. Прочерк — данных для проверки недостаточно.",
  handoff_avg_seconds:
    "В среднее входят завершённые неудалённые заказы с замером, включая предзаказы, выданные вовремя. Для обычных заказов считаем от оформления, для предзаказов — от первого из двух событий (выход на стол или начало приготовления). Справочный показатель, на место не влияет. Прочерк — нет корректных измерений.",
};

export function managerMeasurementStatus(order, excluded = "Вне расчёта") {
  if (order.measurement_source === "no_kitchen") return "Без приготовления";
  if (!order.preorder) {
    if (order.long_candidate === false) return excluded;
    if (typeof order.over_40 !== "boolean") return "Нет замера";
    const result = order.over_40 ? "Больше 40 минут" : "Не больше 40 минут";
    return order.measurement_source === "full_dates" ? result + " · по полным датам" : result;
  }
  if (order.long_candidate === false)
    return order.preorder_at ? "Предзаказ · вне расчёта" : "Предзаказ";
  if (order.over_40 === true) return "Предзаказ · нарушение";
  if (order.over_40 !== false) return "Предзаказ · нет замера";
  if (Number.isFinite(order.preorder_delta_seconds) && order.preorder_delta_seconds <= 0)
    return "Предзаказ · вовремя, без нарушения";
  return "Предзаказ · без нарушения";
}

export function managerReason(value) {
  const text = typeof value === "string" ? value : "";
  const specific = "Есть заказы без корректного времени для проверки порога 40 минут.";
  const general = "Недостаточно однозначно назначенных заказов с валидным временем.";
  return text.includes(specific) && text.includes(general)
    ? text.replaceAll(general, "").replace(/ {2,}/g, " ").trim()
    : text.trim();
}
