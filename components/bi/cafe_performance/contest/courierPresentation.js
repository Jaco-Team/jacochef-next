const COVERAGE_CODES = new Set([
  "source_error",
  "error_coverage_unconfirmed",
  "remark_coverage_unconfirmed",
  "orders_coverage_unknown",
  "unassigned_error",
  "unassigned_remark",
  "v2_responsibility_unknown",
]);
export const isCourierCoverageWarning = (warning) => COVERAGE_CODES.has(warning?.code);

export function courierReason(value, row) {
  let text = typeof value === "string" ? value : "";
  if (row?.eligibility === "pending") {
    text = text
      .replaceAll("Допуск курьера требует проверки роли и полноты персональных событий.", "")
      .replaceAll("Данные кафе неполны; подробности приведены в предупреждениях.", "");
    if (text.trim() === "Требуется проверка" || text.trim() === "Требуется проверка.") text = "";
  }
  const generic = "Есть подтверждённая ошибка или замечание об ожидании.";
  if (row?.eligibility === "ineligible" && !text.trim() && row.reason?.includes(generic))
    text = generic;
  if (row?.eligibility === "ineligible" && text.includes(generic)) {
    const positive = (value) =>
      (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
      Number.isFinite(Number(value)) &&
      Number(value) > 0;
    const errors = positive(row.metrics?.confirmed_errors);
    const waiting = positive(row.metrics?.waiting_remarks);
    if (errors || waiting)
      text = text.replaceAll(
        generic,
        errors && waiting
          ? "Есть подтверждённые ошибки и замечания об ожидании."
          : errors
            ? "Есть подтверждённые ошибки."
            : "Есть подтверждённые замечания об ожидании.",
      );
  }
  return text.trim();
}

export function courierPersonalIssues(issues, row, reason = "") {
  return issues.flatMap((issue) => {
    const message = courierReason(issue.message, row);
    return message && message !== reason ? [{ ...issue, message }] : [];
  });
}

function courierSourceReason(warnings) {
  const sourceNames = {
    roster: "графика",
    role_history: "истории должностей",
    orders: "заказов",
    order_bounds: "заказов",
    errors: "учёта ошибок",
    decisions: "учёта ошибок",
    v2: "учёта ошибок",
    remarks: "учёта замечаний",
    users: "справочника сотрудников",
    roles: "справочника должностей",
    managers: "назначения ответственного",
    participation_hours: "часов участия",
    participation_vacations: "графика отсутствий",
  };
  const sources = [
    ...new Set(
      warnings
        .filter((warning) => warning?.code === "source_error")
        .flatMap((warning) => {
          const keys =
            typeof warning.message === "string"
              ? warning.message.match(/^Источник недоступен: (.+)\.$/)?.[1]
              : null;
          return keys
            ? keys.split(", ").flatMap((key) => {
                const source = key.match(/^([a-z_]+)(?::\d+)?$/)?.[1];
                return sourceNames[source] ? [sourceNames[source]] : [];
              })
            : [];
        }),
    ),
  ];
  if (!sources.length) return "";
  const names =
    sources.length === 1 ? sources[0] : `${sources.slice(0, -1).join(", ")} и ${sources.at(-1)}`;
  return `Недоступны данные ${names}.`;
}

export function courierScopedWarnings(meta, pointId) {
  const point = (Array.isArray(meta?.points) ? meta.points : []).find(
    (item) => String(item.point_id) === String(pointId),
  );
  const belongs = (warning) =>
    warning?.point_id == null || String(warning.point_id) === String(pointId);
  return [
    ...(Array.isArray(point?.warnings) ? point.warnings : []).filter(belongs).map((warning) => ({
      ...(typeof warning === "string" ? { message: warning } : warning),
      point_id: pointId,
    })),
    ...(Array.isArray(meta?.warnings) ? meta.warnings : []).filter(belongs),
  ];
}

export function courierPendingReason(row, warnings = [], personalIssues = []) {
  if (row?.eligibility !== "pending") return "";
  const scoped = warnings.filter(
    (warning) =>
      warning?.point_id == null ||
      row.point_id == null ||
      String(warning.point_id) === String(row.point_id),
  );
  const ownIssues = courierPersonalIssues(personalIssues, row);
  let personal = courierReason(row.reason, row);
  if (scoped.some((warning) => warning?.code === "source_error"))
    personal = personal.replaceAll("Не все необходимые источники доступны.", "");
  ownIssues.forEach((issue) => {
    personal = personal.replaceAll(issue.message, "");
  });
  scoped.forEach((warning) => {
    if (
      typeof warning?.message === "string" &&
      warning.message &&
      (isCourierCoverageWarning(warning) ||
        ["delivery_without_driver", "order_date_invalid", "responsible_date_invalid"].includes(
          warning.code,
        )) &&
      warning.message !== "Полнота заказов не подтверждена." &&
      warning.message !== "Не подтверждена работа курьером."
    ) {
      personal = personal.replaceAll(warning.message, "");
    }
  });
  personal = personal.trim();
  if (personal || ownIssues.length) return personal;
  const codes = new Set(scoped.map((warning) => warning?.code));
  const sourceReason = courierSourceReason(scoped);
  if (sourceReason) return sourceReason;
  const critical = [
    ["delivery_without_driver", "У завершённой доставки не указан курьер."],
    ["order_date_invalid", "Есть заказы без установленной даты."],
    ["responsible_date_invalid", "Не установлена дата назначения ответственного."],
    ["unassigned_error", "Не подтверждено персональное назначение части ошибок."],
    ["v2_responsibility_unknown", "Не подтверждено персональное назначение части ошибок."],
    ["unassigned_remark", "Не подтверждено персональное назначение части замечаний."],
  ].find(([code]) => codes.has(code));
  if (critical) return critical[1];
  if (codes.has("error_coverage_unconfirmed") && codes.has("remark_coverage_unconfirmed"))
    return "Доставки рассчитаны; сведения об ошибках и замечаниях требуют проверки.";
  if (codes.has("error_coverage_unconfirmed")) return "Не подтверждена полнота учёта ошибок.";
  if (codes.has("remark_coverage_unconfirmed"))
    return "Доставки рассчитаны; сведения о замечаниях требуют проверки.";
  if (codes.has("orders_coverage_unknown") && row.rank == null)
    return "Полнота заказов не подтверждена.";
  if (codes.has("source_error")) return "Не все необходимые источники доступны.";
  return "Причина проверки не указана в данных расчёта.";
}
