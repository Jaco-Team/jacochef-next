"use client";

import { useEffect, useState } from "react";
import { Box, CircularProgress, Stack } from "@mui/material";
import { JacoButton } from "@/design-system/shared/ui";
import useApi from "@/src/hooks/useApi";
import RecommendationFunnel, { isFunnelReport } from "./RecommendationFunnel";
import { formatNumber, formatPercent } from "./format";
import { MetricTable, SectionCard, ToneChip } from "./widgets";

const decimal = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const signed = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: "exceptZero",
});

export const metrics = [
  { key: "visitors", label: "Посетители" },
  { key: "buyers", label: "Покупатели" },
  { key: "orders", label: "Завершённые заказы" },
  { key: "revenue", label: "Выручка", unit: "₽" },
  { key: "average_order", label: "Средний чек", unit: "₽" },
  { key: "buyer_conversion", label: "Конверсия в покупателя", unit: "%" },
  { key: "revenue_per_visitor", label: "Выручка на посетителя", unit: "₽" },
];

const methods = {
  report: "get_recommendations",
  cart: "get_cart_recommendation_experiment",
  funnel: "get_recommendation_funnel",
};

const dateTime = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

function isCartReport(data) {
  return data?.experiment === "cart_set_addon_v1" && isCartProgress(data.progress);
}

export function isCartProgress(progress) {
  return Boolean(progress) &&
    (progress.started_at === null || dateTime.test(progress.started_at)) &&
    Number.isInteger(progress.elapsed_days) && progress.elapsed_days >= 0 &&
    Number.isInteger(progress.completed_orders) && progress.completed_orders >= 0 &&
    Number.isInteger(progress.target_days) && progress.target_days > 0 &&
    Number.isInteger(progress.target_orders) && progress.target_orders > 0 &&
    typeof progress.targets_reached === "boolean";
}

const shortDate = value => value?.replace(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}):\d{2}$/, "$3.$2.$1 $4");

export function CartProgress({ progress, title = "Ход A/B-теста корзины", stoppedNote = "Вместо него идёт A/B/C/D-тест порядка ленты." }) {
  const start = shortDate(progress.started_at);
  const stop = typeof progress.stopped_at === "string" && dateTime.test(progress.stopped_at) ? shortDate(progress.stopped_at) : null;
  return (
    <SectionCard title={title} note={start && (stop ? `С ${start} по ${stop} по Самаре` : `С ${start} по Самаре`)}>
      <Stack spacing={0.75}>
        {stop && <Box sx={{ fontWeight: 700 }}>Тест остановлен {stop}. {stoppedNote}</Box>}
        <Box>Завершено заказов — {formatNumber(progress.completed_orders)} из {formatNumber(progress.target_orders)}</Box>
        <Box>Полных дней с первого участия — {formatNumber(progress.elapsed_days)} из {formatNumber(progress.target_days)}</Box>
        <Box>{progress.targets_reached ? "Достигнуты оба ориентира для оценки результата." : "Для оценки результата нужны оба ориентира."}</Box>
      </Stack>
    </SectionCard>
  );
}

export function amount(value, unit, withSign = false) {
  if (!Number.isFinite(value)) return "—";
  return `${(withSign ? signed : decimal).format(value)} ${unit}`;
}

export function groupValue(group, { key, unit }) {
  const value = group[key];
  if (!Number.isFinite(value)) return "—";
  if (!unit) return formatNumber(value);
  return amount(unit === "%" ? value * 100 : value, unit);
}

const cartChangeRows = [
  { key: "with", label: "Заказы с покупкой из ленты", render: g => `${formatNumber(g.with_recommended.orders)} из ${formatNumber(g.orders)}` },
  { key: "replaced_with", label: "Что-то убрали из корзины — при покупке из ленты", render: g => replacedShare(g.with_recommended) },
  { key: "replaced_without", label: "Что-то убрали из корзины — без ленты", render: g => replacedShare(g.without_recommended) },
  { key: "recommended", label: "Купили из ленты на сумму", render: g => amount(g.with_recommended.average_recommended, "₽") },
  { key: "removed_with", label: "Убрали из корзины на сумму — при покупке из ленты", render: g => amount(g.with_recommended.average_removed, "₽") },
  { key: "removed_without", label: "Убрали из корзины на сумму — без ленты", render: g => amount(g.without_recommended.average_removed, "₽") },
  { key: "growth_with", label: "Корзина изменилась к заказу — при покупке из ленты", render: g => amount(g.with_recommended.average_growth, "₽", true) },
  { key: "growth_without", label: "Корзина изменилась к заказу — без ленты", render: g => amount(g.without_recommended.average_growth, "₽", true) },
  { key: "dropped", label: "Добавили из ленты, но потом убрали", render: g => formatNumber(g.dropped_recommended.orders) },
];

function replacedShare(group) {
  if (!Number.isFinite(group.replaced_share)) return "—";
  return `${formatPercent(group.replaced_share * 100)} (${formatNumber(group.replaced)} из ${formatNumber(group.orders)})`;
}

const abColumns = [
  { key: "control", label: "A · Текущая выдача" },
  { key: "treatment", label: "B · Дополнение до 300 ₽" },
];

export function isCartChanges(changes, arms = ["control", "treatment"]) {
  return arms.every(arm => {
    const group = changes?.[arm];
    return Number.isInteger(group?.orders) && Number.isInteger(group?.with_recommended?.orders) &&
      Number.isInteger(group?.without_recommended?.orders) && Number.isInteger(group?.dropped_recommended?.orders);
  });
}

export function CartChangesCard({ changes, columns = abColumns }) {
  return (
    <SectionCard title="Товары из ленты: дополняют или заменяют" note="Корзина при открытии ленты → итоговый заказ, суммы в среднем на заказ">
      <Stack spacing={1.5}>
        <MetricTable
          compact
          rows={cartChangeRows}
          getRowKey={row => row.key}
          columns={[
            { key: "label", label: "Показатель" },
            ...columns.map(({ key, label }) => ({ key, label, align: "right", render: row => row.render(changes[key]) })),
          ]}
        />
        <Box sx={{ fontSize: 14, color: "text.secondary" }}>
          Корзину меняют и без ленты, поэтому сравнивайте строки «при покупке из ленты» и «без ленты». Если при покупке из ленты из корзины убирают заметно чаще и на большую сумму, товар из ленты заменяет то, что там уже было.
        </Box>
      </Stack>
    </SectionCard>
  );
}

function EffectCard({ report, metric, title, preliminary = false }) {
  const effect = report.effects[metric];
  const delta = report.treatment_minus_control[metric];
  const interval = effect.absolute_ci95;
  const hasInterval = Array.isArray(interval) && interval.length === 2 && interval.every(Number.isFinite);
  let tone = "muted";
  let verdict = "Эффект пока не определён";
  if (preliminary) {
    verdict = "Предварительная оценка";
  } else if (hasInterval && interval[0] > 0) {
    tone = "success";
    verdict = "Рост";
  } else if (hasInterval && interval[1] < 0) {
    tone = "danger";
    verdict = "Снижение";
  }

  return (
    <SectionCard title={title}>
      <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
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

const verdicts = {
  better: { tone: "success", label: "Лучше" },
  worse: { tone: "danger", label: "Хуже" },
  unclear: { tone: "muted", label: "Пока не ясно" },
};

export function isAiComment(comment) {
  return Boolean(verdicts[comment?.verdict]) && typeof comment.headline === "string" &&
    Array.isArray(comment.details) && comment.details.every(item => typeof item === "string") &&
    Number.isInteger(comment.based_on?.completed_orders) &&
    (comment.verdicts === undefined || Object.values(comment.verdicts ?? {}).every(value => Boolean(verdicts[value])));
}

export function AiCommentCard({ comment, loading, error, onRequest, armLabels = null }) {
  const verdict = comment && verdicts[comment.verdict];
  const generatedAt = shortDate(comment?.generated_at);
  const armVerdicts = armLabels && comment?.verdicts
    ? Object.entries(armLabels).filter(([arm]) => verdicts[comment.verdicts[arm]]) : [];
  return (
    <SectionCard
      title="Комментарий ИИ"
      note={comment && `По данным на ${generatedAt} · ${formatNumber(comment.based_on.completed_orders)} заказов`}
    >
      <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
        {comment ? (
          <>
            <Stack direction="row" spacing={1}>
              <ToneChip tone={verdict.tone}>{verdict.label}</ToneChip>
              {!comment.based_on.targets_reached && <ToneChip tone="muted">Предварительно</ToneChip>}
            </Stack>
            {armVerdicts.length > 0 && (
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                {armVerdicts.map(([arm, label]) => (
                  <ToneChip key={arm} tone={verdicts[comment.verdicts[arm]].tone}>{label} — {verdicts[comment.verdicts[arm]].label.toLowerCase()}</ToneChip>
                ))}
              </Stack>
            )}
            <Box sx={{ fontWeight: 700 }}>{comment.headline}</Box>
            <Box component="ul" sx={{ m: 0, pl: 2.5, display: "grid", gap: 0.75 }}>
              {comment.details.map((item, index) => <li key={index}>{item}</li>)}
            </Box>
            {comment.recommendation && <Box>{comment.recommendation}</Box>}
            <Box sx={{ fontSize: 14, color: "text.secondary" }}>
              Текст написал ИИ{comment.model ? ` (${comment.model})` : ""}. Итог «лучше» или «хуже» посчитан по интервалам, цифры сверяйте с таблицами.
            </Box>
          </>
        ) : (
          <Box>ИИ разберёт результаты теста: стало лучше или хуже, почему и что делать дальше.</Box>
        )}
        {error && <Box role="alert" sx={{ color: "error.main" }}>{error}</Box>}
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <JacoButton tone={comment ? "secondary" : "primary"} loading={loading} onClick={onRequest}>
            {comment ? "Обновить комментарий" : "Получить комментарий ИИ"}
          </JacoButton>
          {loading && <Box role="status" sx={{ fontSize: 14, color: "text.secondary" }}>ИИ разбирает отчёт, это займёт до минуты…</Box>}
        </Stack>
      </Stack>
    </SectionCard>
  );
}

export default function RecommendationsTab({ start, end, view = "report" }) {
  const funnel = view === "funnel";
  const cart = view === "cart";
  const { api_laravel } = useApi("site_step_conversion");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [aiComment, setAiComment] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const validRange = cart || (/^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start <= end);

  useEffect(() => {
    if (!validRange) return;
    let current = true;
    async function load() {
      try {
        const res = await api_laravel(methods[view], cart ? {} : { date_start: start, date_end: end });
        if (!current) return;
        if (!res?.st) throw new Error(res?.text || "Не удалось загрузить отчёт.");
        const data = res.report;
        const complete = funnel ? isFunnelReport(data) : (
          Number.isFinite(data?.control?.visitors) && Number.isFinite(data?.treatment?.visitors) &&
          data?.effects?.average_order && data?.effects?.revenue_per_visitor && data?.treatment_minus_control
        );
        if (!complete || (cart && !isCartReport(data))) {
          throw new Error("Сервер вернул неполный отчёт.");
        }
        setReport(data);
        if (cart) setAiComment(isAiComment(res.ai_comment) ? res.ai_comment : null);
      } catch (err) {
        if (current) setError(err?.response?.data?.text || err?.message || "Не удалось загрузить отчёт.");
      }
    }
    load();
    return () => { current = false; };
  }, [api_laravel, start, end, validRange, attempt, view, funnel, cart]);

  async function requestComment() {
    setAiLoading(true);
    setAiError("");
    try {
      const res = await api_laravel("get_cart_recommendation_comment", {});
      if (!res?.st) throw new Error(res?.text || "Не удалось получить комментарий ИИ.");
      if (!isAiComment(res.ai_comment)) throw new Error("ИИ вернул неполный комментарий.");
      setAiComment(res.ai_comment);
    } catch (err) {
      setAiError(err?.response?.data?.text || err?.message || "Не удалось получить комментарий ИИ.");
    } finally {
      setAiLoading(false);
    }
  }

  if (!validRange) return <Box role="status">Выберите начальную и конечную даты по порядку.</Box>;
  if (error) {
    return (
      <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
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
        {cart && <CartProgress progress={report.progress} />}
        <Box>{cart ? "Пока нет участников A/B-теста корзины." : "За выбранный период нет посетителей с подтверждённым участием в эксперименте."}</Box>
        {exclusionNote}
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      {cart ? (
        <>
          <CartProgress progress={report.progress} />
          <Box>Вариант закрепляется за посетителем при первой подходящей выдаче в корзине. В группе A сохраняется текущая выдача, в группе B первый сет заменяется дополнением до 300 ₽. Учитываются завершённые заказы после назначения варианта.</Box>
        </>
      ) : (
        <Box>Сравниваем группы по завершённым заказам за выбранные даты включительно, по самарскому времени. После запуска отдельного A/B-теста корзины группы этого отчёта различаются по показу рекомендаций в карточке блюда. Если во время теста менялись веса товаров, результат объединяет все наборы весов за период. Итоговый эффект оценивайте по окончании запланированного срока эксперимента.</Box>
      )}
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" } }}>
        <EffectCard report={report} metric="average_order" title="Изменение среднего чека" preliminary={cart && !report.progress.targets_reached} />
        <EffectCard report={report} metric="revenue_per_visitor" title="Изменение выручки на посетителя" preliminary={cart && !report.progress.targets_reached} />
      </Box>
      {cart && <AiCommentCard comment={aiComment} loading={aiLoading} error={aiError} onRequest={requestComment} />}
      <SectionCard title="Группы эксперимента" note={report.host}>
        <MetricTable
          compact
          rows={metrics}
          getRowKey={metric => metric.key}
          columns={[
            { key: "label", label: "Показатель" },
            { key: "control", label: cart ? "A · Текущая выдача" : "Без рекомендаций", align: "right", render: metric => groupValue(report.control, metric) },
            { key: "treatment", label: cart ? "B · Дополнение до 300 ₽" : "С рекомендациями", align: "right", render: metric => groupValue(report.treatment, metric) },
          ]}
        />
      </SectionCard>
      {cart && isCartChanges(report.cart_changes) && <CartChangesCard changes={report.cart_changes} />}
      {exclusionNote}
    </Stack>
  );
}
