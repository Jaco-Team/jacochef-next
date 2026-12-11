"use client";

import { useState } from "react";
import { Box, Stack } from "@mui/material";
import { displayText, formatMoney, formatNumber, formatPercent, formatSeconds } from "./format";
import RateAnomalyCard from "./RateAnomalyCard";
import {
  CodeText,
  FunnelBlock,
  KpiGrid,
  MetricTable,
  SectionCard,
  ShareCell,
  StackedDayChart,
  ToneChip,
  ToneText,
} from "./widgets";

const FUNNEL_TABS = [
  { id: "all", label: "Все" },
  { id: "bank_card", label: "Карта" },
  { id: "sbp", label: "СБП" },
];

function funnelSteps(funnels, id) {
  const source = funnels?.[id];
  if (Array.isArray(source)) return source;
  return source?.steps || [];
}

const SBP_EXPERIMENTS = [
  {
    key: "sbp_default_experiment",
    title: "Тест: СБП выбрана заранее",
    variants: { control: "Без выбора (контроль)", treatment: "СБП заранее (тест)" },
    about:
      "В группы входят клиенты с почтой, которые оформляют доставку и ещё не выбрали способ оплаты. В тестовой группе СБП уже выбрана, клиент может её сменить. Главное — оплаты СБП на 100 участников. «Заказали с любой оплатой» показывает, не теряем ли мы клиентов, которые платят при получении.",
    always: true,
  },
  {
    key: "sbp_experiment",
    title: "Тест: СБП выше карты",
    variants: { control: "Карта выше (контроль)", treatment: "СБП выше (тест)" },
    about: "В группы входили покупатели, увидевшие в корзине и карту, и СБП. В тестовой группе СБП стояла выше карты.",
    always: false,
  },
];
const ARMS = ["control", "treatment"];
const perHundred = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const signedHundredths = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

function withCount(value, count) {
  return Number.isFinite(count) ? `${value} (${formatNumber(count)})` : value;
}

const SBP_ROWS = [
  { key: "exposed_buyers", label: "Участники", render: (g) => formatNumber(g.exposed_buyers) },
  {
    key: "sbp_per_100",
    label: "Оплаты СБП на 100 участников",
    unit: "",
    render: (g) => withCount(Number.isFinite(g.sbp_per_100) ? perHundred.format(g.sbp_per_100) : "—", g.sbp_payments),
  },
  { key: "conversion", label: "Оплатили онлайн", unit: " п.п.", render: (g) => withCount(formatPercent(g.conversion), g.paid_buyers) },
  {
    key: "order_conversion",
    label: "Заказали с любой оплатой",
    unit: " п.п.",
    render: (g) => withCount(formatPercent(g.order_conversion), g.ordered_buyers),
  },
  {
    key: "offline_only_share",
    label: "Платили только при получении",
    render: (g) => withCount(formatPercent(g.offline_only_share), g.offline_only_buyers),
  },
  {
    key: "unpaid_online_share",
    label: "Онлайн-заказы без оплаты",
    render: (g) =>
      Number.isFinite(g.online_orders)
        ? `${formatPercent(g.unpaid_online_share)} (${formatNumber(g.unpaid_online_orders)} из ${formatNumber(g.online_orders)})`
        : "—",
  },
  { key: "average_check", label: "Средний чек", render: (g) => formatMoney(g.average_check) },
];

function DifferenceCell({ effect, unit }) {
  if (!effect || !Number.isFinite(effect.treatment_minus_control)) return "—";
  const [low, high] = Array.isArray(effect.absolute_ci) ? effect.absolute_ci : [];
  const hasInterval = Number.isFinite(low) && Number.isFinite(high);
  const format = (value) => `${signedHundredths.format(value)}${unit}`;
  return (
    <Stack spacing={0.25} sx={{ alignItems: "flex-end" }}>
      <Box sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>{format(effect.treatment_minus_control)}</Box>
      {hasInterval && (
        <Box sx={{ fontSize: 13, color: "text.secondary", whiteSpace: "nowrap" }}>
          от {format(low)} до {format(high)}
        </Box>
      )}
      {hasInterval && (low > 0 || high < 0) && (
        <ToneChip tone={low > 0 ? "success" : "danger"}>{low > 0 ? "Рост" : "Снижение"}</ToneChip>
      )}
    </Stack>
  );
}

function SbpSampleRatio({ ratio, variants }) {
  const shares = ARMS.map((arm) => `${variants[arm]} — ${formatPercent((ratio.shares?.[arm] ?? NaN) * 100)}`).join(", ");
  let status = <ToneChip tone="success">Доли в норме</ToneChip>;
  if (ratio.mismatch) status = <ToneChip tone="danger">Группы неравные</ToneChip>;
  else if (!Number.isFinite(ratio.p_value)) status = <ToneChip tone="muted">Пока не проверить</ToneChip>;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }} role={ratio.mismatch ? "alert" : undefined}>
      {status}
      <Box sx={{ fontSize: 14 }}>{shares}</Box>
      {ratio.mismatch && (
        <Box sx={{ fontSize: 14, color: "text.secondary" }}>
          Доли расходятся сильнее, чем бывает случайно: сравнениям групп пока доверять нельзя.
        </Box>
      )}
    </Stack>
  );
}

function hasParticipants(report) {
  return report.groups.some((group) => group?.exposed_buyers > 0);
}

function SbpExperimentCard({ report, experiment }) {
  const groups = Object.fromEntries(report.groups.map((group) => [group?.variant, group]));
  const comparisons = report.comparisons && typeof report.comparisons === "object" ? report.comparisons : null;
  const stopped =
    typeof report.stopped_at === "string"
      ? `Завершён ${report.stopped_at.slice(0, 10).split("-").reverse().join(".")}: СБП выше карты у всех`
      : null;
  return (
    <SectionCard title={experiment.title} note={stopped}>
      <Stack spacing={1.5}>
        <Box sx={{ fontSize: 14, color: "text.secondary" }}>
          {experiment.about} Итоги считаются за 7 дней после первого показа варианта, до конца этого срока они
          предварительные. В онлайн-оплаты не входит оплата при получении.
        </Box>
        {hasParticipants(report) ? (
          <>
            <MetricTable
              compact
              rows={SBP_ROWS}
              getRowKey={(row) => row.key}
              columns={[
                { key: "label", label: "Показатель" },
                ...ARMS.map((arm) => ({
                  key: arm,
                  label: experiment.variants[arm],
                  align: "right",
                  render: (row) => (groups[arm] ? row.render(groups[arm]) : "—"),
                })),
                ...(comparisons
                  ? [
                      {
                        key: "difference",
                        label: "Разница",
                        align: "right",
                        render: (row) =>
                          row.unit === undefined ? "" : <DifferenceCell effect={comparisons[row.key]} unit={row.unit} />,
                      },
                    ]
                  : []),
              ]}
            />
            {report.sample_ratio && <SbpSampleRatio ratio={report.sample_ratio} variants={experiment.variants} />}
            {comparisons && (
              <Box sx={{ fontSize: 14, color: "text.secondary" }}>
                Под разницей — возможный разброс: с вероятностью 95% настоящая разница внутри него. «Рост» или «Снижение»
                ставится, когда разброс не заходит за ноль.
              </Box>
            )}
          </>
        ) : (
          <Box sx={{ fontSize: 14 }}>За этот период участников нет.</Box>
        )}
      </Stack>
    </SectionCard>
  );
}

export default function PaymentsTab({ data, onRowClick, showSbpExperiment }) {
  const [funnel, setFunnel] = useState("all");
  const chart = data?.chart || {};

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <KpiGrid items={data?.kpis || []} />
      {showSbpExperiment &&
        SBP_EXPERIMENTS.map((experiment) => {
          const report = data?.[experiment.key];
          if (!Array.isArray(report?.groups) || (!experiment.always && !hasParticipants(report))) return null;
          return <SbpExperimentCard key={experiment.key} report={report} experiment={experiment} />;
        })}
      <StackedDayChart
        title={chart.title || "Успешные оплаты по способам"}
        subtitle={chart.subtitle || "по дате списания ЮKassa"}
        series={chart.series || []}
        points={chart.points || []}
      />
      <RateAnomalyCard
        title="Аномалии конверсии оплаты"
        points={data?.daily_rates || []}
        totalKey="started"
        successKey="paid"
        totalLabel="Начато"
        successLabel="Оплачено"
        color="#3B82F6"
      />
      <SectionCard
        title="Воронка оплаты"
        note="по payment_flow_id"
      >
        <FunnelBlock
          tabs={FUNNEL_TABS}
          value={funnel}
          onChange={setFunnel}
          steps={funnelSteps(data?.funnels, funnel)}
          color="#3B82F6"
        />
      </SectionCard>
      <SectionCard
        title="Способы оплаты"
        note="все переходы"
      >
        <MetricTable
          rows={data?.methods || []}
          getRowKey={(row) => row.code}
          columns={[
            {
              key: "method",
              label: "Способ",
              render: (row) => (
                <Box sx={{ display: "flex", gap: 1, alignItems: "baseline", flexWrap: "wrap" }}>
                  <Box>{row.method}</Box>
                  <CodeText>{row.code}</CodeText>
                </Box>
              ),
            },
            {
              key: "started",
              label: "Начато",
              align: "right",
              render: (row) => formatNumber(row.started),
            },
            {
              key: "paid",
              label: "Оплачено",
              align: "right",
              render: (row) => formatNumber(row.paid),
            },
            {
              key: "conversion",
              label: "Конверсия",
              align: "right",
              render: (row) => formatPercent(row.conversion),
            },
            {
              key: "amount",
              label: "Сумма",
              align: "right",
              render: (row) => formatMoney(row.amount),
            },
            {
              key: "median_sec",
              label: "Медиана до оплаты",
              align: "right",
              render: (row) => formatSeconds(row.median_sec),
            },
          ]}
        />
      </SectionCard>
      <SectionCard
        title="Ошибки и отмены по причинам"
        note="outcome = failure, отмены отдельно"
      >
        <MetricTable
          rows={data?.problems || []}
          getRowKey={(row) => row.code}
          columns={[
            { key: "reason", label: "Причина", render: (row) => row.reason },
            { key: "code", label: "Код", render: (row) => <CodeText>{row.code}</CodeText> },
            {
              key: "type_label",
              label: "Тип",
              render: (row) => <ToneChip tone={row.type_tone}>{row.type_label}</ToneChip>,
            },
            {
              key: "count",
              label: "Случаев",
              align: "right",
              render: (row) => formatNumber(row.count),
            },
            {
              key: "share",
              label: "Доля",
              align: "right",
              render: (row) => <ShareCell value={row.share} />,
            },
          ]}
        />
      </SectionCard>
      <SectionCard
        title="Последние проблемные оплаты"
        note="клик по строке — все события попытки (payment_flow_id)"
      >
        <MetricTable
          rows={data?.recent_problems || []}
          onRowClick={onRowClick}
          getRowKey={(row) => row.payment_flow_id || row.time}
          columns={[
            { key: "time", label: "Время", render: (row) => row.time },
            {
              key: "order_label",
              label: "Заказ",
              render: (row) => (
                <Box sx={{ color: "#DD1A32", fontWeight: 700 }}>{row.order_label}</Box>
              ),
            },
            { key: "point_name", label: "Точка", render: (row) => displayText(row.point_name) },
            { key: "method", label: "Способ", render: (row) => displayText(row.method) },
            { key: "stage", label: "Стадия", render: (row) => <CodeText>{row.stage}</CodeText> },
            {
              key: "reason",
              label: "Причина",
              render: (row) => <ToneText tone={row.reason_tone}>{row.reason}</ToneText>,
            },
            {
              key: "amount",
              label: "Сумма",
              align: "right",
              render: (row) => formatMoney(row.amount),
            },
          ]}
        />
      </SectionCard>
    </Box>
  );
}
