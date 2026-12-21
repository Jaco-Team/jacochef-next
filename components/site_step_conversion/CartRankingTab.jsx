"use client";

import { useEffect, useState } from "react";
import { Box, CircularProgress, Stack } from "@mui/material";
import { JacoButton } from "@/design-system/shared/ui";
import useApi from "@/src/hooks/useApi";
import { formatNumber, formatPercent } from "./format";
import { MetricTable, SectionCard, ToneChip } from "./widgets";
import {
  AiCommentCard, CartChangesCard, CartProgress, amount, groupValue, isAiComment, isCartChanges, isCartProgress, metrics,
} from "./RecommendationsTab";

const PREVIOUS = "cart_ranking_v2";
const CURRENT = "cart_ranking_v3";
const ARMS = [
  { key: "control", label: "A · Текущий порядок" },
  { key: "revenue", label: "B · По ожидаемой выручке" },
  { key: "complements", label: "C · Сначала дополнения" },
  { key: "premium", label: "D · Дорогие выше" },
];
const PURCHASE_ARMS = ARMS.map(arm => arm.key === "premium" ? { ...arm, label: "D · По покупкам из ленты" } : arm);
const LETTERS = { revenue: "B", complements: "C", premium: "D" };

const groupMetrics = [
  ...metrics,
  { key: "list_buyers", label: "Купили из ленты" },
  { key: "list_revenue", label: "Выручка из ленты", unit: "₽" },
  { key: "list_revenue_per_visitor", label: "Выручка из ленты на посетителя", unit: "₽" },
];

const effects = [
  { key: "list_revenue_per_visitor", label: "Выручка из ленты на посетителя" },
  { key: "average_order", label: "Средний чек" },
  { key: "revenue_per_visitor", label: "Выручка на посетителя" },
];

function isRankingReport(data) {
  return [PREVIOUS, CURRENT].includes(data?.experiment) && isCartProgress(data.progress) && Number.isFinite(data.confidence) &&
    ARMS.every(({ key }) => Number.isInteger(data.groups?.[key]?.visitors)) &&
    ARMS.slice(1).every(({ key }) => effects.every(effect => data.comparisons?.[key]?.[effect.key]));
}

function EffectCell({ effect, preliminary }) {
  const interval = effect.absolute_ci;
  const hasInterval = Array.isArray(interval) && interval.length === 2 && interval.every(Number.isFinite);
  const up = hasInterval && interval[0] > 0;
  const down = hasInterval && interval[1] < 0;
  return (
    <Stack spacing={0.25} sx={{ alignItems: "flex-end" }}>
      <Box sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
        {amount(effect.treatment_minus_control, "₽", true)}
        {Number.isFinite(effect.relative_lift_percent) && ` (${amount(effect.relative_lift_percent, "%", true)})`}
      </Box>
      <Box sx={{ fontSize: 13, color: "text.secondary" }}>
        {hasInterval ? `от ${amount(interval[0], "₽", true)} до ${amount(interval[1], "₽", true)}` : "мало данных"}
      </Box>
      {!preliminary && (up || down) && <ToneChip tone={up ? "success" : "danger"}>{up ? "Рост" : "Снижение"}</ToneChip>}
    </Stack>
  );
}

function ComparisonCard({ report, arms }) {
  const preliminary = !report.progress.targets_reached;
  const rows = [
    ...effects.map(effect => ({ ...effect, render: arm => <EffectCell effect={report.comparisons[arm][effect.key]} preliminary={preliminary} /> })),
    {
      key: "cart_at_enrollment",
      label: "Корзина при назначении группы",
      render: arm => amount(report.comparisons[arm].cart_at_enrollment?.treatment_minus_control, "₽", true),
    },
  ];
  return (
    <SectionCard title="Сравнение с группой A" note={preliminary ? "Предварительно: ориентиры теста ещё не набраны" : null}>
      <Stack spacing={1.5}>
        <MetricTable
          compact
          rows={rows}
          getRowKey={row => row.key}
          columns={[
            { key: "label", label: "Разница с A" },
            ...arms.slice(1).map(({ key, label }) => ({ key, label, align: "right", render: row => row.render(key) })),
          ]}
        />
        <Box sx={{ fontSize: 14, color: "text.secondary" }}>
          Главный показатель — выручка из ленты на посетителя: меняется только порядок ленты. Средний чек и выручка на посетителя показывают, не падает ли заказ в целом; они посчитаны с поправкой на корзину при назначении группы, когда её можно посчитать. Под разницей — возможный разброс с поправкой Холма на три сравнения: вероятность хотя бы одного ложного «Рост» или «Снижение» по показателю не больше {formatPercent((1 - report.confidence) * 100)}. Разница корзин при назначении — случайный перекос групп до теста, а не результат.
        </Box>
      </Stack>
    </SectionCard>
  );
}

function SampleRatioCard({ ratio }) {
  const shares = ARMS.map(({ key, label }) => `${label.split(" ")[0]} — ${formatPercent((ratio.shares?.[key] ?? NaN) * 100)}`).join(", ");
  let status = <ToneChip tone="success">Доли в норме</ToneChip>;
  let text = "Отклонения от равных долей в пределах случайных.";
  if (ratio.mismatch) {
    status = <ToneChip tone="danger">Группы неравные</ToneChip>;
    text = "Доли расходятся сильнее, чем бывает случайно. Скорее всего, ошибка в распределении по группам или в записи участников: сравнениям групп пока доверять нельзя.";
  } else if (!Number.isFinite(ratio.p_value)) {
    status = <ToneChip tone="muted">Пока не проверить</ToneChip>;
    text = "Для проверки пока мало участников.";
  }
  return (
    <SectionCard title="Доли групп" note={`Ожидается по ${formatPercent(ratio.expected_share * 100)}`}>
      <Stack spacing={1} sx={{ alignItems: "flex-start" }} role={ratio.mismatch ? "alert" : undefined}>
        {status}
        <Box>{shares}</Box>
        <Box sx={{ fontSize: 14, color: "text.secondary" }}>{text}</Box>
      </Stack>
    </SectionCard>
  );
}

export default function CartRankingTab() {
  const [archive, setArchive] = useState(false);
  return <RankingRound key={String(archive)} archive={archive} onToggle={() => setArchive(!archive)} />;
}

function RankingRound({ archive, onToggle }) {
  const { api_laravel } = useApi("site_step_conversion");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [aiComment, setAiComment] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const res = await api_laravel("get_cart_ranking_experiment", archive ? { experiment: PREVIOUS } : {});
        if (!current) return;
        if (!res?.st) throw new Error(res?.text || "Не удалось загрузить отчёт.");
        if (!isRankingReport(res.report) || (archive && res.report.experiment !== PREVIOUS)) {
          throw new Error("Сервер вернул неполный отчёт.");
        }
        setReport(res.report);
        setAiComment(isAiComment(res.ai_comment) ? res.ai_comment : null);
      } catch (err) {
        if (current) setError(err?.response?.data?.text || err?.message || "Не удалось загрузить отчёт.");
      }
    }
    load();
    return () => { current = false; };
  }, [api_laravel, archive, attempt]);

  async function requestComment() {
    setAiLoading(true);
    setAiError("");
    try {
      const res = await api_laravel("get_cart_recommendation_comment", { experiment: report.experiment });
      if (!res?.st) throw new Error(res?.text || "Не удалось получить комментарий ИИ.");
      if (!isAiComment(res.ai_comment)) throw new Error("ИИ вернул неполный комментарий.");
      setAiComment(res.ai_comment);
    } catch (err) {
      setAiError(err?.response?.data?.text || err?.message || "Не удалось получить комментарий ИИ.");
    } finally {
      setAiLoading(false);
    }
  }

  const currentRound = report?.experiment === CURRENT;
  const arms = currentRound ? PURCHASE_ARMS : ARMS;
  const switchRound = (archive || currentRound) && (
    <Box>
      <JacoButton tone="secondary" onClick={onToggle}>
        {archive ? "Вернуться к текущему тесту" : "Открыть предыдущий тест"}
      </JacoButton>
    </Box>
  );
  if (error) {
    return (
      <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
        {switchRound}
        <Box role="alert">{error}</Box>
        <JacoButton tone="secondary" onClick={() => { setError(""); setAttempt(n => n + 1); }}>
          Повторить загрузку
        </JacoButton>
      </Stack>
    );
  }
  if (!report) {
    return (
      <Stack role="status" direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <CircularProgress size={18} aria-hidden="true" />
        <span>Загружаем результаты эксперимента…</span>
      </Stack>
    );
  }

  const progress = (
    <CartProgress
      progress={report.progress}
      title={archive ? "Предыдущий A/B/C/D-тест порядка ленты" : "Ход A/B/C/D-теста порядка ленты"}
      stoppedNote="В новом тесте изменился алгоритм группы D."
    />
  );
  if (ARMS.every(({ key }) => !report.groups[key].visitors)) {
    return (
      <Stack role="status" spacing={1}>
        {switchRound}
        {progress}
        <Box>Пока нет участников A/B/C/D-теста порядка ленты.</Box>
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      {switchRound}
      {progress}
      {report.sample_ratio && <SampleRatioCard ratio={report.sample_ratio} />}
      <Box>
        Группа закрепляется за посетителем при первой выдаче ленты в корзине. A сохраняет текущий порядок, B выше ставит блюда с большей ожидаемой выручкой, C сначала предлагает дополнения к корзине.{" "}
        {currentRound
          ? "D сохраняет состав и первую позицию A. Дальше порядок учитывает выручку от блюд, которые добавили из ленты и оставили в завершённых заказах."
          : "В D сначала идут дорогие позиции."}{" "}
        Учитываются завершённые заказы после назначения группы.
      </Box>
      <ComparisonCard report={report} arms={arms} />
      <AiCommentCard comment={aiComment} loading={aiLoading} error={aiError} onRequest={requestComment} armLabels={LETTERS} />
      <SectionCard title="Группы эксперимента" note={report.host}>
        <Stack spacing={1.5}>
          <MetricTable
            compact
            rows={groupMetrics}
            getRowKey={metric => metric.key}
            columns={[
              { key: "label", label: "Показатель" },
              ...arms.map(({ key, label }) => ({ key, label, align: "right", render: metric => groupValue(report.groups[key], metric) })),
            ]}
          />
          <Box sx={{ fontSize: 14, color: "text.secondary" }}>
            Выручка из ленты — сумма товаров, добавленных из ленты и оставшихся в завершённом заказе. «Купили из ленты» — сколько посетителей группы оформили такой заказ, всего посетителей {formatNumber(ARMS.reduce((sum, { key }) => sum + report.groups[key].visitors, 0))}.
          </Box>
        </Stack>
      </SectionCard>
      {isCartChanges(report.cart_changes, arms.map(({ key }) => key)) && <CartChangesCard changes={report.cart_changes} columns={arms} />}
    </Stack>
  );
}
