import { contestHoursShortfall } from "./model";

export const KITCHEN_METRIC_HELP = {
  cook_seconds:
    "Суммарное время за период. Повар — этап 1, этап 2, этап 3 для пиццы. Наставник — этап 1, этап 2, этап 3 для пиццы. Нагрузку по предзаказу учитываем на назначенную дату и час. Учитываем только операции во время работы поваром: нагрузка в часы другой роли и в дни без смены показана отдельно и в итог не входит. Если роль сменилась внутри часа, нагрузку часа делим пропорционально времени в каждой роли.",
  worked_seconds:
    "Время работы поваром, учтённое по интервалам смены за выбранный период. Если в час предзаказа нет отработанного времени, проверяем смену и поварскую роль на начало каждого этапа приготовления. Рабочие часы не переносим.",
  workload_min_per_hour:
    "Поварскую нагрузку в минутах делим на время работы поваром в часах. За период берём общие суммы. Результат округляем до двух знаков при показе.",
  worked_days: "Число дней с положительным временем работы поваром за выбранный период.",
};

const COMMON_REASONS = {
  source_error: "Источник данных недоступен.",
  archive_metadata_mismatch: "Нагрузка за день требует сверки.",
  hours_metadata_mismatch: "Отработанное время за день требует сверки.",
  hours_unconfirmed: "Отработанное время за период подтверждено не полностью.",
  load_missing: "Нагрузка за день не подтверждена.",
  load_pending: "Нагрузка за день не подтверждена.",
  load_error: "Не удалось получить нагрузку за день.",
  load_partial: "Данные за день требуют проверки.",
  load_reviewed: "Нагрузка сверена с журналом кухни.",
};
const LOAD_MISMATCH =
  "Почасовая нагрузка не совпадает с исходными операциями по сотрудникам, часам и типам.";
const PERSONAL_REASONS = [
  {
    phrases: ["Не все необходимые источники доступны."],
    text: "Источник данных недоступен.",
    unrankedOnly: true,
  },
  {
    phrases: ["Запись о смене сотрудника не найдена; основание участия требует проверки."],
    text: "Не найдена смена сотрудника.",
  },
  {
    phrases: [
      "Нет полного подтверждённого отработанного времени.",
      "Нет подтверждённых поварских часов для нагрузки.",
    ],
    text: "Не подтверждено отработанное время.",
  },
  {
    phrases: [
      "Поварская роль в выбранном периоде не подтверждена.",
      "Поварская роль в этот день не подтверждена.",
    ],
    text: "Не подтверждена работа поваром.",
    partialRole: true,
  },
  {
    phrases: ["История роли не согласована с рабочей датой и должностью."],
    text: "Не подтверждена работа поваром.",
  },
  { phrases: ["Неоднозначный интервал смены."], text: "Не подтверждены интервалы смены." },
  { phrases: ["Минуты смены не совпадают с интервалами."], text: "Время смены требует проверки." },
  {
    phrases: ["Нагрузка за время работы в другой роли требует сверки."],
    text: "Нагрузка при смене роли требует сверки.",
  },
  { phrases: [LOAD_MISMATCH], text: "Нагрузка расходится с журналом кухни." },
  {
    phrases: ["Есть поварские операции в дни без смены; их нагрузка не учтена."],
    text: "Нагрузка в дни без смены не учтена.",
  },
  { phrases: ["Нагрузка за часть периода требует сверки."], text: "Нагрузка требует сверки." },
];

export function kitchenCommonWarnings(warnings = []) {
  const mapped = warnings.flatMap((warning) => {
    let message = COMMON_REASONS[warning?.code];
    if (!message) return [];
    if (
      warning.code === "load_partial" &&
      [
        warning.message,
        ...(Array.isArray(warning.issues)
          ? warning.issues
              .filter((issue) => issue?.employee_id == null)
              .map((issue) => issue?.message)
          : []),
      ].some((value) => typeof value === "string" && value.includes(LOAD_MISMATCH))
    )
      message = "Нагрузка расходится с журналом кухни.";
    return [{ code: warning.code, point_id: warning.point_id, date: warning.date, message }];
  });
  const mismatchDates = new Set(
    mapped
      .filter((item) => item.date && item.message === "Нагрузка расходится с журналом кухни.")
      .map((item) => JSON.stringify([item.point_id ?? null, item.date])),
  );
  return mapped.filter(
    (item) =>
      !(
        item.code === "load_partial" &&
        item.message === COMMON_REASONS.load_partial &&
        mismatchDates.has(JSON.stringify([item.point_id ?? null, item.date]))
      ),
  );
}

export function kitchenRowReason(row, personalIssues = []) {
  const current = typeof row.reason === "string" ? row.reason : "";
  const shortfall = row.rank == null ? contestHoursShortfall(current, row.metrics?.participation_months) : null;
  if (shortfall) return shortfall.text;
  if (row.rank == null && Array.isArray(row.metrics?.participation_months) &&
      row.metrics.participation_months.some((month) => month?.status === "unknown"))
    return row.metrics.participation_months.some((month) => month && Object.hasOwn(month, "qualifying_seconds"))
      ? "Часы для допуска требуют проверки."
      : "Часы по графику требуют проверки.";
  const worked = row.metrics?.worked_seconds;
  const hasConfirmedTime =
    (typeof worked === "number" || (typeof worked === "string" && worked.trim() !== "")) &&
    Number.isFinite(Number(worked)) &&
    Number(worked) > 0;
  const messages = [
    current,
    ...(row.rank == null && !hasConfirmedTime ? personalIssues.map((issue) => issue.message) : []),
  ];
  const reason = PERSONAL_REASONS.find(
    ({ phrases, unrankedOnly }) =>
      (!unrankedOnly || row.rank == null) &&
      messages.some(
        (message) =>
          typeof message === "string" && phrases.some((phrase) => message.includes(phrase)),
      ),
  );
  if (reason?.partialRole && row.rank == null && hasConfirmedTime)
    return "Поварская роль подтверждена не за все дни.";
  return (
    reason?.text ||
    (row.eligibility === "ineligible"
      ? "Не допущен"
      : row.rank == null
        ? "Место не рассчитано"
        : "—")
  );
}
