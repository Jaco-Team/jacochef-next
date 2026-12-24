"use client";

import { useEffect, useState } from "react";
import { Box, CircularProgress, Stack } from "@mui/material";
import { JacoButton, JacoSegmentedTabs } from "@/design-system/shared/ui";
import useApi from "@/src/hooks/useApi";
import { formatNumber, formatPercent } from "./format";
import { MetricTable, SectionCard, ToneChip } from "./widgets";
import {
  AiCommentCard, CartChangesCard, CartProgress, amount, groupValue, isAiComment, isCartChanges, isCartProgress, metrics,
} from "./RecommendationsTab";

const ARMS = {
  control: { label: "A · Текущий порядок", text: "A — текущий порядок." },
  revenue: { label: "B · По ожидаемой выручке", text: "B выше ставит блюда с большей ожидаемой выручкой." },
  complements: { label: "C · Сначала дополнения", text: "C сначала предлагает дополнения к корзине." },
  premium: {
    label: "D · По покупкам из ленты",
    text: "D сохраняет состав и первую позицию A, дальше порядок учитывает выручку от блюд, которые добавили из ленты и оставили в завершённых заказах.",
  },
  repeat: { label: "E · Вы уже брали", text: "E ставит в начало до трёх блюд из прошлых заказов клиента, дальше идёт лента A. Гость видит ленту A." },
  addition: {
    label: "F · По ожидаемой прибавке",
    text: "F выше ставит блюда с большей ожидаемой прибавкой к заказу: учитывает шанс, что блюдо добавят из ленты, его цену и как часто оно заменяет другое. Сет не бывает первым.",
  },
};
const FOUR_GROUPS = ["control", "revenue", "complements", "premium"];
const ROUNDS = {
  cart_ranking_v2: {
    title: "Раунд 1", arms: FOUR_GROUPS, stoppedNote: "В следующем раунде изменился алгоритм группы D.",
    labels: { premium: { label: "D · Дорогие выше", text: "В D сначала идут дорогие позиции." } },
  },
  cart_ranking_v3: {
    title: "Раунд 2", arms: FOUR_GROUPS, stoppedNote: "В следующем раунде вместо группы C появились E и F.",
  },
  cart_ranking_v4: { title: "Раунд 3", arms: ["control", "revenue", "premium", "repeat", "addition"] },
};

function roundArms(experiment) {
  const { arms, labels } = ROUNDS[experiment];
  return arms.map(key => ({ key, ...ARMS[key], ...labels?.[key] }));
}

const letter = arm => arm.label.split(" ")[0];

const groupMetrics = [
  ...metrics,
  { key: "list_buyers", label: "Купили из ленты" },
  { key: "list_revenue", label: "Выручка из ленты", unit: "₽" },
  { key: "list_revenue_per_visitor", label: "Выручка из ленты на посетителя", unit: "₽" },
  { key: "list_net_revenue", label: "Прибавка от ленты", unit: "₽" },
  { key: "list_net_revenue_per_visitor", label: "Прибавка от ленты на посетителя", unit: "₽" },
  { key: "cart_growth_per_order", label: "Рост корзины до заказа", unit: "₽" },
];

const NET = "list_net_revenue_per_visitor";
const effects = [
  { key: "list_revenue_per_visitor", label: "Выручка из ленты на посетителя", required: true },
  { key: NET, label: "Прибавка от ленты на посетителя" },
  { key: "cart_growth_per_order", label: "Рост корзины до заказа" },
  { key: "average_order", label: "Средний чек", required: true },
  { key: "revenue_per_visitor", label: "Выручка на посетителя", required: true },
  { key: "buyer_conversion", label: "Конверсия в покупателя", unit: "п.п.", scale: 100 },
];

function isRankingReport(data) {
  const arms = ROUNDS[data?.experiment]?.arms;
  return Boolean(arms) && isCartProgress(data.progress) && Number.isFinite(data.confidence) &&
    arms.every(key => Number.isInteger(data.groups?.[key]?.visitors)) &&
    arms.slice(1).every(key => effects.every(effect => !effect.required || data.comparisons?.[key]?.[effect.key]));
}

function EffectCell({ effect, preliminary, unit = "₽", scale = 1 }) {
  const interval = effect.absolute_ci;
  const hasInterval = Array.isArray(interval) && interval.length === 2 && interval.every(Number.isFinite);
  const up = hasInterval && interval[0] > 0;
  const down = hasInterval && interval[1] < 0;
  const scaled = value => Number.isFinite(value) ? value * scale : value;
  return (
    <Stack spacing={0.25} sx={{ alignItems: "flex-end" }}>
      <Box sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
        {amount(scaled(effect.treatment_minus_control), unit, true)}
        {Number.isFinite(effect.relative_lift_percent) && ` (${amount(effect.relative_lift_percent, "%", true)})`}
      </Box>
      <Box sx={{ fontSize: 13, color: "text.secondary" }}>
        {hasInterval ? `от ${amount(scaled(interval[0]), unit, true)} до ${amount(scaled(interval[1]), unit, true)}` : "мало данных"}
      </Box>
      {!preliminary && (up || down) && <ToneChip tone={up ? "success" : "danger"}>{up ? "Рост" : "Снижение"}</ToneChip>}
    </Stack>
  );
}

function ComparisonCard({ report, arms }) {
  const preliminary = !report.progress.targets_reached;
  const net = report.primary_metric === NET;
  const shown = effects.filter(effect => arms.slice(1).every(({ key }) => report.comparisons[key][effect.key]))
    .sort((a, b) => (b.key === report.primary_metric) - (a.key === report.primary_metric));
  const has = key => shown.some(effect => effect.key === key);
  const primary = arms.filter(({ key }) => report.primary_arms?.includes(key)).map(letter);
  const observed = arms.slice(1).map(letter).filter(name => !primary.includes(name));
  const split = primary.length > 0 && observed.length > 0;
  const rows = [
    ...shown.map(effect => ({
      ...effect,
      render: arm => (
        <EffectCell effect={report.comparisons[arm][effect.key]} preliminary={preliminary} unit={effect.unit} scale={effect.scale} />
      ),
    })),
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
        {split && (
          <Box>
            Победителя выбираем между {primary.join(" и ")}. {observed.join(" и ")} оставлены для наблюдения: участников в них меньше, поэтому разброс шире.
          </Box>
        )}
        <Box sx={{ fontSize: 14, color: "text.secondary" }}>
          Главный показатель — {net ? "прибавка от ленты на посетителя" : "выручка из ленты на посетителя"}: меняется только лента.{" "}
          {has(NET) && "Прибавка — сумма товаров из ленты минус то, что в том же заказе убрали из корзины: так не считается замена одного блюда другим. "}
          {has("cart_growth_per_order") && `Рост корзины — на сколько итоговый заказ больше корзины при первом показе ленты, в среднем на заказ; изменение больше ${amount(report.cart_growth_limit, "₽")} считается равным этой сумме. `}
          Средний чек, выручка на посетителя{has("buyer_conversion") && " и конверсия"} показывают, не падает ли заказ в целом; чек и выручка посчитаны с поправкой на корзину при назначении группы, когда её можно посчитать. Под разницей — возможный разброс с поправкой Холма на число сравнений: вероятность хотя бы одного ложного «Рост» или «Снижение» по показателю{split && ` среди ${primary.join(" и ")}, а отдельно среди ${observed.join(" и ")}`} не больше {formatPercent((1 - report.confidence) * 100)}. Разница корзин при назначении — случайный перекос групп до теста, а не результат.
        </Box>
      </Stack>
    </SectionCard>
  );
}

function SampleRatioCard({ ratio, arms }) {
  const list = values => arms.map(arm => `${letter(arm)} — ${formatPercent((values?.[arm.key] ?? NaN) * 100)}`).join(", ");
  let status = <ToneChip tone="success">Доли в норме</ToneChip>;
  let text = "Отклонения от ожидаемых долей в пределах случайных.";
  if (ratio.mismatch) {
    status = <ToneChip tone="danger">Доли не сходятся</ToneChip>;
    text = "Доли расходятся сильнее, чем бывает случайно. Скорее всего, ошибка в распределении по группам или в записи участников: сравнениям групп пока доверять нельзя.";
  } else if (!Number.isFinite(ratio.p_value)) {
    status = <ToneChip tone="muted">Пока не проверить</ToneChip>;
    text = "Для проверки пока мало участников.";
  }
  return (
    <SectionCard title="Доли групп" note={Number.isFinite(ratio.expected_share) ? `Ожидается по ${formatPercent(ratio.expected_share * 100)}` : `Ожидается: ${list(ratio.expected_shares)}`}>
      <Stack spacing={1} sx={{ alignItems: "flex-start" }} role={ratio.mismatch ? "alert" : undefined}>
        {status}
        <Box>{list(ratio.shares)}</Box>
        <Box sx={{ fontSize: 14, color: "text.secondary" }}>{text}</Box>
      </Stack>
    </SectionCard>
  );
}

export default function CartRankingTab() {
  const [selected, setSelected] = useState(null);
  const [rounds, setRounds] = useState([]);
  return (
    <Stack spacing={2}>
      {rounds.length > 1 && (
        <JacoSegmentedTabs
          aria-label="Раунды теста ленты"
          size="compact"
          sx={{ maxWidth: 480 }}
          items={rounds.map(({ experiment }, index) => ({
            id: experiment, label: index ? ROUNDS[experiment].title : `${ROUNDS[experiment].title}, текущий`,
          }))}
          value={selected ?? rounds[0].experiment}
          onChange={(_, experiment) => setSelected(experiment === rounds[0].experiment ? null : experiment)}
        />
      )}
      <RankingRound key={selected ?? "current"} experiment={selected} onRounds={setRounds} />
    </Stack>
  );
}

function RankingRound({ experiment, onRounds }) {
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
        const res = await api_laravel("get_cart_ranking_experiment", experiment ? { experiment } : {});
        if (!current) return;
        if (!res?.st) throw new Error(res?.text || "Не удалось загрузить отчёт.");
        if (!isRankingReport(res.report) || (experiment && res.report.experiment !== experiment)) {
          throw new Error("Сервер вернул неполный отчёт.");
        }
        setReport(res.report);
        onRounds((res.report.rounds ?? []).filter(round => ROUNDS[round.experiment]));
        setAiComment(isAiComment(res.ai_comment) ? res.ai_comment : null);
      } catch (err) {
        if (current) setError(err?.response?.data?.text || err?.message || "Не удалось загрузить отчёт.");
      }
    }
    load();
    return () => { current = false; };
  }, [api_laravel, experiment, attempt, onRounds]);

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
        <span>Загружаем результаты эксперимента…</span>
      </Stack>
    );
  }

  const arms = roundArms(report.experiment);
  const progress = (
    <CartProgress
      progress={report.progress}
      title={report.progress.stopped_at ? "Завершённый тест порядка ленты" : "Ход теста порядка ленты"}
      stoppedNote={ROUNDS[report.experiment].stoppedNote}
    />
  );
  if (arms.every(({ key }) => !report.groups[key].visitors)) {
    return (
      <Stack role="status" spacing={1}>
        {progress}
        <Box>Пока нет участников теста порядка ленты.</Box>
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      {progress}
      {report.sample_ratio && <SampleRatioCard ratio={report.sample_ratio} arms={arms} />}
      <Box>
        Группа закрепляется за посетителем при первой выдаче ленты в корзине. {arms.map(({ text }) => text).join(" ")}{" "}
        Учитываются завершённые заказы после назначения группы.
      </Box>
      <ComparisonCard report={report} arms={arms} />
      <AiCommentCard comment={aiComment} loading={aiLoading} error={aiError} onRequest={requestComment} armLabels={Object.fromEntries(arms.slice(1).map(arm => [arm.key, letter(arm)]))} />
      <SectionCard title="Группы эксперимента" note={report.host}>
        <Stack spacing={1.5}>
          <MetricTable
            compact
            rows={groupMetrics.filter(({ key }) => key in report.groups.control)}
            getRowKey={metric => metric.key}
            columns={[
              { key: "label", label: "Показатель" },
              ...arms.map(({ key, label }) => ({ key, label, align: "right", render: metric => groupValue(report.groups[key], metric) })),
            ]}
          />
          <Box sx={{ fontSize: 14, color: "text.secondary" }}>
            Выручка из ленты — сумма товаров, добавленных из ленты и оставшихся в завершённом заказе. «Купили из ленты» — сколько посетителей группы оформили такой заказ, всего посетителей {formatNumber(arms.reduce((sum, { key }) => sum + report.groups[key].visitors, 0))}.
          </Box>
        </Stack>
      </SectionCard>
      {isCartChanges(report.cart_changes, arms.map(({ key }) => key)) && <CartChangesCard changes={report.cart_changes} columns={arms} />}
    </Stack>
  );
}
