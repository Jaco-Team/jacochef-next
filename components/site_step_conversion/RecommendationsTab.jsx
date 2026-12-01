"use client";

import { useEffect, useState } from "react";
import { Box, CircularProgress, Stack } from "@mui/material";
import { JacoButton } from "@/design-system/shared/ui";
import useApi from "@/src/hooks/useApi";
import RecommendationFunnel, { isFunnelReport } from "./RecommendationFunnel";
import { formatNumber } from "./format";
import { MetricTable, SectionCard, ToneChip } from "./widgets";

const decimal = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const signed = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: "exceptZero",
});

const metrics = [
  { key: "visitors", label: "Посетители" },
  { key: "buyers", label: "Покупатели" },
  { key: "orders", label: "Завершённые заказы" },
  { key: "revenue", label: "Выручка", unit: "₽" },
  { key: "average_order", label: "Средний чек", unit: "₽" },
  { key: "buyer_conversion", label: "Конверсия в покупателя", unit: "%" },
  { key: "revenue_per_visitor", label: "Выручка на посетителя", unit: "₽" },
];

function amount(value, unit, withSign = false) {
  if (!Number.isFinite(value)) return "—";
  return `${(withSign ? signed : decimal).format(value)} ${unit}`;
}

function groupValue(group, { key, unit }) {
  const value = group[key];
  if (!Number.isFinite(value)) return "—";
  if (!unit) return formatNumber(value);
  return amount(unit === "%" ? value * 100 : value, unit);
}

function EffectCard({ report, metric, title }) {
  const effect = report.effects[metric];
  const delta = report.treatment_minus_control[metric];
  const interval = effect.absolute_ci95;
  const hasInterval = Array.isArray(interval) && interval.length === 2 && interval.every(Number.isFinite);
  let tone = "muted";
  let verdict = "Эффект пока не определён";
  if (hasInterval && interval[0] > 0) {
    tone = "success";
    verdict = "Рост";
  } else if (hasInterval && interval[1] < 0) {
    tone = "danger";
    verdict = "Снижение";
  }

  return (
    <SectionCard title={title}>
      <Stack spacing={1} alignItems="flex-start">
        <ToneChip tone={tone}>{verdict}</ToneChip>
        <Box sx={{ fontSize: { xs: 24, md: 30 }, fontWeight: 700, lineHeight: 1.25 }}>
          {amount(delta, "₽", true)}
        </Box>
        <Box>Относительное изменение {amount(effect.relative_lift_percent, "%", true)}</Box>
        <Box sx={{ fontSize: 14, color: "text.secondary" }}>
          {hasInterval
            ? `95% доверительный интервал от ${amount(interval[0], "₽", true)} до ${amount(interval[1], "₽", true)}`
            : "Для оценки 95% доверительного интервала пока недостаточно данных."}
        </Box>
      </Stack>
    </SectionCard>
  );
}

export default function RecommendationsTab({ start, end, view = "report" }) {
  const funnel = view === "funnel";
  const { api_laravel } = useApi("site_step_conversion");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const validRange = /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start <= end;

  useEffect(() => {
    if (!validRange) return;
    let current = true;
    async function load() {
      try {
        const method = funnel ? "get_recommendation_funnel" : "get_recommendations";
        const res = await api_laravel(method, { date_start: start, date_end: end });
        if (!current) return;
        if (!res?.st) throw new Error(res?.text || "Не удалось загрузить отчёт.");
        const data = res.report;
        const complete = funnel ? isFunnelReport(data) : (
          Number.isFinite(data?.control?.visitors) && Number.isFinite(data?.treatment?.visitors) &&
          data?.effects?.average_order && data?.effects?.revenue_per_visitor && data?.treatment_minus_control
        );
        if (!complete) {
          throw new Error("Сервер вернул неполный отчёт.");
        }
        setReport(data);
      } catch (err) {
        if (current) setError(err?.response?.data?.text || err?.message || "Не удалось загрузить отчёт.");
      }
    }
    load();
    return () => { current = false; };
  }, [api_laravel, start, end, validRange, attempt, funnel]);

  if (!validRange) return <Box role="status">Выберите начальную и конечную даты по порядку.</Box>;
  if (error) {
    return (
      <Stack spacing={1.5} alignItems="flex-start">
        <Box role="alert">{error}</Box>
        <JacoButton tone="secondary" onClick={() => { setError(""); setAttempt(n => n + 1); }}>
          Повторить загрузку
        </JacoButton>
      </Stack>
    );
  }
  if (!report) {
    return (
      <Stack role="status" direction="row" spacing={1} alignItems="center">
        <CircularProgress size={18} aria-hidden="true" />
        <span>{funnel ? "Загружаем воронку рекомендаций…" : "Загружаем результаты эксперимента…"}</span>
      </Stack>
    );
  }
  if (funnel) return <RecommendationFunnel report={report} />;

  const exclusions = [
    report.invalid_visitor_ids_excluded > 0 &&
      `с некорректным идентификатором — ${formatNumber(report.invalid_visitor_ids_excluded)}`,
    report.mismatched_assignment_excluded > 0 &&
      `с несовпадающей группой эксперимента — ${formatNumber(report.mismatched_assignment_excluded)}`,
  ].filter(Boolean);
  const exclusionNote = exclusions.length > 0 && (
    <Box sx={{ fontSize: 14, color: "text.secondary" }}>
      Из расчёта исключены посетители {exclusions.join(", ")}.
    </Box>
  );
  if (!report.control.visitors && !report.treatment.visitors) {
    return (
      <Stack role="status" spacing={1}>
        <Box>За выбранный период нет посетителей с подтверждённым участием в эксперименте.</Box>
        {exclusionNote}
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      <Box>Сравниваем группы по завершённым заказам за выбранные даты включительно, по самарскому времени. Если во время теста менялись веса товаров, результат объединяет все наборы весов за период. Итоговый эффект оценивайте по окончании запланированного срока эксперимента.</Box>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" } }}>
        <EffectCard report={report} metric="average_order" title="Изменение среднего чека" />
        <EffectCard report={report} metric="revenue_per_visitor" title="Изменение выручки на посетителя" />
      </Box>
      <SectionCard title="Группы эксперимента" note={report.host}>
        <MetricTable
          compact
          rows={metrics}
          getRowKey={metric => metric.key}
          columns={[
            { key: "label", label: "Показатель" },
            { key: "control", label: "Без рекомендаций", align: "right", render: metric => groupValue(report.control, metric) },
            { key: "treatment", label: "С рекомендациями", align: "right", render: metric => groupValue(report.treatment, metric) },
          ]}
        />
      </SectionCard>
      {exclusionNote}
    </Stack>
  );
}
