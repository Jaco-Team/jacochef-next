"use client";

import { useState } from "react";
import { Box, ButtonBase, Stack } from "@mui/material";
import { JacoButton, JacoModal, JacoSegmentedTabs, JacoTextInput } from "@/design-system/shared/ui";
import { formatNumber, formatPercent } from "./format";
import { MetricTable, SectionCard } from "./widgets";

const surfaces = [
  { id: "item_page", label: "Карточка товара" },
  { id: "cart_upsell", label: "Корзина" },
];

const listMetrics = [
  { key: "issued_lists", label: "Выдано лент" },
  { key: "visible_lists", label: "Появились на экране", listShare: true },
  { key: "opened_lists", label: "Из ленты открыли блюдо", listShare: true },
  { key: "added_lists", label: "Из ленты добавили блюдо", listShare: true },
];

const dishMetrics = [
  { key: "issued", label: "Выдано блюд", shortLabel: "Выдано" },
  { key: "opened", label: "Открыли блюдо", shortLabel: "Открыли", rate: "open_rate" },
  { key: "added", label: "Добавили в корзину", shortLabel: "Добавили", rate: "add_rate" },
];

const count = value => Number.isSafeInteger(value) && value >= 0;
const rate = value => value === null || (Number.isFinite(value) && value >= 0 && value <= 1);
const hasCounts = row => count(row?.issued) && count(row.opened) && count(row.added) && rate(row.open_rate) && rate(row.add_rate);
const hasPositions = rows => Array.isArray(rows) && rows.every(row => hasCounts(row) && (row.position === null || (Number.isInteger(row.position) && row.position > 0)));

export function isFunnelReport(report) {
  return surfaces.every(({ id }) => {
    const data = report?.surfaces?.[id];
    return hasCounts(data) && count(data.issued_lists) && count(data.opened_lists) && count(data.added_lists) && (data.visible_lists === null || count(data.visible_lists)) &&
      hasPositions(data.positions) && Array.isArray(data.items) && data.items.every(item =>
        hasCounts(item) && Number.isSafeInteger(item.item_id) && typeof item.name === "string" && hasPositions(item.positions));
  });
}

function metricValue(row, metric) {
  const value = row[metric.key];
  if (value === null) return "Нет данных";
  const share = metric.listShare
    ? (row.issued_lists ? value / row.issued_lists : null)
    : row[metric.rate];
  return (
    <>
      {formatNumber(value)}
      {share !== undefined && (
        <Box component="span" sx={{ display: "block", fontSize: 12, color: "text.secondary" }}>
          {share === null ? "—" : formatPercent(share * 100)}
        </Box>
      )}
    </>
  );
}

const countColumns = dishMetrics.map(metric => ({
  key: metric.key, label: metric.shortLabel, align: "right",
  render: row => metricValue(row, metric),
}));

function ComparisonTable({ metrics, report }) {
  return (
    <MetricTable
      compact
      rows={metrics}
      getRowKey={row => row.key}
      columns={[
        { key: "label", label: "Показатель" },
        ...surfaces.map(({ id, label }) => ({ key: id, label, align: "right", render: metric => metricValue(report.surfaces[id], metric) })),
      ]}
    />
  );
}

function PositionsTable({ rows }) {
  return (
    <MetricTable
      compact
      rows={rows}
      getRowKey={row => row.position ?? "unknown"}
      columns={[
        { key: "position", label: "Позиция", render: row => row.position === null ? "Не указана" : formatNumber(row.position) },
        ...countColumns,
      ]}
    />
  );
}

function FunnelDetails({ data, surfaceLabel }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  if (!data.issued) return <Box role="status">За выбранный период здесь не выдавались блюда.</Box>;

  const term = query.trim().toLocaleLowerCase("ru");
  const filtered = data.items.filter(item => item.name.toLocaleLowerCase("ru").includes(term));
  return (
    <Stack spacing={2}>
      <Box component="details">
        <Box component="summary" sx={{ cursor: "pointer", width: "fit-content", py: 0.75, fontWeight: 600 }}>
          Сводка по позициям ленты
        </Box>
        <PositionsTable rows={data.positions} />
      </Box>
      <JacoTextInput type="search" label="Найти блюдо" value={query} onChange={event => setQuery(event.target.value)} sx={{ maxWidth: 400 }} />
      {filtered.length ? (
        <MetricTable
          compact
          rows={filtered}
          getRowKey={row => row.item_id}
          columns={[
            { key: "name", label: "Блюдо", render: item => (
              <ButtonBase
                aria-label={`Позиции блюда «${item.name}»`}
                onClick={() => setSelected(item)}
                sx={{ color: "primary.main", textAlign: "left", justifyContent: "flex-start", minHeight: 36, overflowWrap: "anywhere", textDecoration: "underline" }}
              >
                {item.name}
              </ButtonBase>
            ) },
            ...countColumns,
          ]}
        />
      ) : <Box role="status">По этому названию блюд не найдено.</Box>}
      {selected && (
        <JacoModal open onClose={() => setSelected(null)} title={selected.name} maxWidth="sm"
          actions={<JacoButton compact tone="secondary" onClick={() => setSelected(null)}>Закрыть</JacoButton>}>
          <Box sx={{ mb: 1.5, color: "text.secondary" }}>{surfaceLabel} · Позиции блюда в ленте</Box>
          <PositionsTable rows={selected.positions} />
        </JacoModal>
      )}
    </Stack>
  );
}

export default function RecommendationFunnel({ report }) {
  const [surface, setSurface] = useState("item_page");
  if (surfaces.every(({ id }) => !report.surfaces[id].issued_lists)) {
    return <Box role="status">За выбранный период сайт не выдал рекомендаций в карточке товара и корзине.</Box>;
  }
  return (
    <Stack spacing={2}>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" } }}>
        <SectionCard title="Ленты рекомендаций" note="Даты включительно, по Самаре">
          <ComparisonTable report={report} metrics={listMetrics} />
          <Stack spacing={0.75} sx={{ mt: 2, color: "text.secondary", fontSize: 14 }}>
            <Box>Доли рассчитаны от всех выданных лент. Открытия и добавления учитываются независимо. Блюдо можно добавить сразу из ленты.</Box>
            <Box>Браузер регистрирует появление ленты, когда видна хотя бы одна рекомендация. Блокировщики аналитики могут скрыть часть просмотров.</Box>
            {surfaces.some(({ id }) => report.surfaces[id].visible_lists === null) && <Box>Для части отчёта недоступны данные о появлении ленты на экране.</Box>}
          </Stack>
        </SectionCard>
        <SectionCard title="Действия с блюдами">
          <ComparisonTable report={report} metrics={dishMetrics} />
          <Box sx={{ mt: 2, color: "text.secondary", fontSize: 14 }}>Каждое блюдо учитывается один раз в пределах одной выдачи. Доли открытий и добавлений рассчитаны от выданных блюд.</Box>
        </SectionCard>
      </Box>
      <SectionCard title="Блюда и позиции">
        <Stack spacing={2}>
          <JacoSegmentedTabs items={surfaces} value={surface} onChange={(_, id) => setSurface(id)} size="compact" sx={{ maxWidth: 400 }} aria-label="Место выдачи" />
          <FunnelDetails key={surface} data={report.surfaces[surface]} surfaceLabel={surfaces.find(item => item.id === surface).label} />
        </Stack>
      </SectionCard>
    </Stack>
  );
}
