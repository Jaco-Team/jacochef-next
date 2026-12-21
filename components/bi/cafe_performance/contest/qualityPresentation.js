export { contestCalculatedPeriod as qualityCalculatedPeriod } from "./model";

export const qualityAdmissionLabel = (eligibility) =>
  eligibility === "eligible"
    ? "Допущен"
    : eligibility === "ineligible"
      ? "Не допущен"
      : "Требуется проверка";

export const contestEventSourceName = (source) =>
  ({ err_order_price_users: "Статистика ошибок", err_orders: "Статистика ошибок", fines_err: "Реестр замечаний" })[source] ||
  source ||
  "—";

export const QUALITY_METRIC_HELP = {
  confirmed_errors:
    "Количество подтверждённых персональных ошибок за выбранный период. 0 — отсутствие ошибок подтверждено; прочерк — данных для проверки недостаточно.",
  confirmed_remarks:
    "Количество подтверждённых персональных замечаний за выбранный период. 0 — отсутствие замечаний подтверждено; прочерк — данных для проверки недостаточно.",
  worked_days:
    "Число отработанных дней сотрудника за выбранный период по данным графика, независимо от должности. Прочерк — данных недостаточно.",
};
const COVERAGE_CODES = new Set([
  "source_error",
  "error_coverage_unconfirmed",
  "remark_coverage_unconfirmed",
  "orders_coverage_unknown",
  "unassigned_error",
  "unassigned_remark",
  "v2_responsibility_unknown",
]);
export const hasQualityCoverageWarning = (warnings = []) =>
  warnings.some((warning) => COVERAGE_CODES.has(warning?.code));

function qualityDiagnosticText(value, concise = false) {
  return typeof value === "string"
    ? value.replaceAll(
        "Назначение виновного отличается от дополнительного решения; используется err_order_price_users.user_id.",
        concise
          ? "Ответственного нужно сверить."
          : "Назначение сотрудника расходится с дополнительным решением. В расчёте использована основная запись.",
      )
    : value;
}

export function qualityHumanWarnings(warnings = []) {
  return (Array.isArray(warnings) ? warnings : []).map((warning) =>
    typeof warning === "string"
      ? qualityDiagnosticText(warning)
      : warning && typeof warning === "object"
        ? {
            ...warning,
            message: qualityDiagnosticText(warning.message),
            ...(Array.isArray(warning.issues)
              ? {
                  issues: warning.issues.map((issue) =>
                    issue && typeof issue === "object"
                      ? { ...issue, message: qualityDiagnosticText(issue.message) }
                      : issue,
                  ),
                }
              : {}),
          }
        : warning,
  );
}

export function qualityReason(
  value,
  { eligibility, metrics, warnings = [], concise = false, remarksIncluded = true } = {},
) {
  let text = typeof value === "string" ? value : "";
  const coverage = warnings.filter((warning) => COVERAGE_CODES.has(warning?.code));
  coverage.forEach((warning) => {
    if (typeof warning.message === "string" && warning.message)
      text = text.replaceAll(warning.message, "");
  });
  if (coverage.length) {
    text = text
      .replaceAll("Нельзя подтвердить отсутствие ошибок и замечаний за весь период.", "")
      .replaceAll("Отсутствие ошибок и замечаний не подтверждено.", "")
      .replaceAll("Нельзя подтвердить отсутствие ошибок за весь период.", "")
      .replaceAll("Отсутствие ошибок не подтверждено.", "");
  }
  if (coverage.some((warning) => warning.code === "source_error"))
    text = text.replaceAll("Не все необходимые источники доступны.", "");
  text = qualityDiagnosticText(text, concise);
  const positive = (number) =>
    (typeof number === "number" || (typeof number === "string" && number.trim() !== "")) &&
    Number.isFinite(Number(number)) &&
    Number(number) > 0;
  const errors = positive(metrics?.confirmed_errors);
  const remarks = remarksIncluded && positive(metrics?.confirmed_remarks);
  if (eligibility === "ineligible" && (errors || remarks)) {
    [
      "Есть подтверждённые персональные ошибки или замечания.",
      "Есть подтверждённые ошибки или замечания.",
      "Есть подтверждённые ошибки и замечания.",
      "Есть подтверждённая персональная ошибка.",
      "Подтверждена персональная ошибка.",
      "Есть подтверждённая ошибка.",
      "Есть подтверждённые ошибки.",
      "Есть подтверждённые замечания.",
      "Есть подтверждённая ошибка",
    ].forEach((phrase) => {
      text = text.replaceAll(phrase, "");
    });
    const confirmed =
      errors && remarks
        ? "Есть подтверждённые ошибки и замечания."
        : errors
          ? "Есть подтверждённые ошибки."
          : "Есть подтверждённые замечания.";
    return `${confirmed}${text.trim() ? ` ${text.trim()}` : ""}`;
  }
  [
    [
      "Есть подтверждённые персональные ошибки или замечания.",
      "Есть подтверждённые ошибки или замечания.",
    ],
    ["Есть подтверждённая персональная ошибка.", "Есть подтверждённая ошибка."],
    [
      "Нельзя подтвердить отсутствие ошибок и замечаний за весь период.",
      "Отсутствие ошибок и замечаний не подтверждено.",
    ],
    ["Нельзя подтвердить отсутствие ошибок за весь период.", "Отсутствие ошибок не подтверждено."],
  ].forEach(([original, readable]) => {
    text = text.replaceAll(original, readable);
  });
  return text.trim();
}

export function qualityPersonalIssues(issues, warnings, { concise = false } = {}) {
  return issues.flatMap((issue) => {
    const message = qualityReason(issue.message, { warnings, concise });
    return message ? [{ ...issue, message }] : [];
  });
}

export function qualityCommonWarnings(warnings, summary) {
  return qualityHumanWarnings(
    warnings.flatMap((warning) => {
      if (
        summary?.point_id == null ||
        summary?.employee_id == null ||
        warning?.point_id == null ||
        String(warning.point_id) !== String(summary.point_id) ||
        !Array.isArray(warning.issues) ||
        !warning.issues.length
      )
        return [warning];
      const issues = warning.issues.filter(
        (issue) =>
          issue?.employee_id == null || String(issue.employee_id) !== String(summary.employee_id),
      );
      return issues.length ? [{ ...warning, issues }] : [];
    }),
  );
}
