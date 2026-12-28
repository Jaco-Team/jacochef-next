import { courierPendingReason, courierReason } from "./courierPresentation";
import { managerReason } from "./managerPresentation";
import { qualityReason } from "./qualityPresentation";
import { kitchenRowReason } from "./kitchenPresentation";
import {
  contestHoursShortfall,
  COURIER_TIME_RATINGS,
  formatContestClock,
  formatContestDuration,
  formatContestNumber,
  formatContestWorkload,
  positiveId,
} from "./model";

const plurals = new Intl.PluralRules("ru");
const ratio = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

function unit(value, one, few, many) {
  return { one, few, many }[plurals.select(Number(value))] || many;
}

export function formatManagerRatio(metrics) {
  const count = metrics?.orders_over_40;
  const days = metrics?.responsible_days;
  return formatContestNumber(count) !== "—" && count >= 0 && positiveId(days)
    ? ratio.format(count / days)
    : "—";
}

function withoutPlace(nomination, row, issues, warnings, includeRemarks) {
  const personal = issues[0]?.message;
  let reason;
  if (nomination === "courier") {
    reason = row.eligibility === "pending"
      ? courierPendingReason(row, warnings, issues)
      : courierReason(row.reason, row);
  } else {
    const text = (row.reason || "").replaceAll("Данные кафе неполны; подробности приведены в предупреждениях.", "");
    reason = nomination === "quality"
      ? qualityReason(text, { ...row, warnings, concise: true, remarksIncluded: includeRemarks })
      : managerReason(text);
  }
  if (reason && reason !== "Причина проверки не указана в данных расчёта.") return reason;
  if (personal) return personal;
  if (row.eligibility === "ineligible") return "Не допущен";
  if (row.eligibility === "pending") return "Требуется проверка допуска";
  return "Место не рассчитано";
}

export function displayScore(nomination, row, { issues = [], warnings, includeRemarks, minHours }) {
  const metrics = row.metrics || {};
  const ranked = positiveId(row.rank);
  const shortfall = ranked ? null : contestHoursShortfall(row.reason, metrics.participation_months, minHours)?.caption;
  if (nomination === "kitchen_load") {
    const reason = kitchenRowReason(row, issues);
    const time = formatContestDuration(metrics.worked_seconds).replace(/ ч 0 мин$/, " ч");
    const days = metrics.worked_days;
    return {
      value: formatContestWorkload(metrics.workload_min_per_hour),
      unit: "мин/ч",
      caption: shortfall || (reason !== "—" ? reason : [
        time !== "—" ? time : "Часы не подтверждены",
        days != null ? `${formatContestNumber(days, 0)} ${unit(days, "день", "дня", "дней")}` : null,
      ].filter(Boolean).join(" · ")),
    };
  }
  if (nomination === "manager_speed") {
    const days = metrics.responsible_days;
    const count = metrics.orders_over_40;
    const value = formatManagerRatio(metrics);
    return {
      value,
      unit: "в день",
      caption: !ranked
        ? withoutPlace(nomination, row, issues, warnings, includeRemarks)
        : value === "—"
          ? "Недостаточно данных для расчёта"
          : `${formatContestNumber(count, 0)} ${unit(count, "нарушение", "нарушения", "нарушений")} за ${formatContestNumber(days, 0)} ${unit(days, "день", "дня", "дней")}`,
    };
  }

  const timeRating = COURIER_TIME_RATINGS.find((item) => item.id === nomination);
  const courier = Boolean(timeRating) || nomination === "courier";
  if (timeRating && ranked) {
    const orders = metrics[timeRating.orders];
    return {
      value: formatContestClock(metrics[timeRating.average]),
      unit: "мин",
      caption: `${formatContestNumber(orders, 0)} ${unit(orders, "доставка", "доставки", "доставок")}${timeRating.id === "by_time" ? " в радиусе" : ""}`,
    };
  }
  const result = courier ? metrics.delivered_orders : metrics.worked_days;
  const errors = metrics.confirmed_errors;
  const remarks = courier ? metrics.waiting_remarks : includeRemarks ? metrics.confirmed_remarks : null;
  const facts = [];
  if (errors > 0 || (ranked && formatContestNumber(errors) !== "—"))
    facts.push(`${formatContestNumber(errors, 0)} ${unit(errors, "ошибка", "ошибки", "ошибок")}`);
  if (remarks > 0)
    facts.push(`${formatContestNumber(remarks, 0)} ${unit(remarks, "замечание", "замечания", "замечаний")}${courier ? " об ожидании" : ""}`);
  if (shortfall) facts.push(shortfall);
  if (nomination === "courier" && ranked && facts.length && metrics.timed_orders > 0)
    facts.push(`в среднем ${formatContestClock(metrics.delivery_avg_seconds)} мин`);
  return {
    value: timeRating ? formatContestClock(metrics[timeRating.average]) : formatContestNumber(result, 0),
    unit: timeRating ? "мин" : courier ? unit(result, "доставка", "доставки", "доставок") : unit(result, "день", "дня", "дней"),
    caption: facts.length
      ? facts.join(" · ")
      : ranked
        ? "Ошибки требуют проверки"
        : withoutPlace(courier ? "courier" : nomination, row, issues, warnings, includeRemarks),
  };
}
