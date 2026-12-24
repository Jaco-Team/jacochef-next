import { formatChange, formatInt, formatMetric, formatPercent, rangeLabel, roundPercent } from "../dashboard/dashboardFormat";

// Светлые оттенки красного и зелёного: основные цвета не читаются на тёмном фоне подсказки.
const DOWN_COLOR = "#FDA4AF";
const UP_COLOR = "#86EFAC";

const PREVIOUS_LABELS = {
  month: { value: "Месяц назад", change: "м/м" },
  week: { value: "Неделю назад", change: "н/н" },
};

const bold = (text, color = "") => `[bold ${color}]${text}[/]`;

function changeText(label, value) {
  if (value === null || value === undefined) return "";
  const rounded = roundPercent(value);
  const color = rounded === 0 ? "" : rounded < 0 ? DOWN_COLOR : UP_COLOR;
  return ` · ${label} ${bold(`${formatChange(value)}%`, color)}`;
}

const percentText = (value) => (value === null || value === undefined ? "—" : `${formatPercent(value)}%`);

function targetLines(point, card) {
  if (!point.targets) return [];

  if (card.key === "efficiency") {
    return [
      ["Роллы", "rolls"],
      ["Пицца", "pizza"],
    ].map(
      ([title, key]) =>
        `${title}: ${bold(formatInt(point.current[key]))} из ${formatInt(point.targets[key])} · ${bold(percentText(point.progress[key]))}`,
    );
  }

  return [
    `Цель: ${bold(formatInt(point.targets[card.key]))} · выполнено ${bold(percentText(point.progress[card.key]))}`,
  ];
}

/** Подсказка точки графика «Продаж» в разметке amCharts. */
export function salesTooltip({ point, card, granularity, period }) {
  const metric = card.key;
  const previousLabels = PREVIOUS_LABELS[granularity];
  const lines = [bold(point.label)];

  if (point.partial) {
    const start = point.date_start > period.date_start ? point.date_start : period.date_start;
    const end = point.date_end < period.date_end ? point.date_end : period.date_end;
    lines.push(`Только за ${rangeLabel({ date_start: start, date_end: end })}`);
  }

  lines.push(
    `${card.title}: ${bold(formatMetric(metric, point.current[metric]))}`,
    ...targetLines(point, card),
    `Год назад: ${bold(formatMetric(metric, point.prev_year[metric]))}${changeText("г/г", point.yoy?.[metric])}`,
  );

  if (point.previous && previousLabels) {
    lines.push(
      `${previousLabels.value}: ${bold(formatMetric(metric, point.previous.values[metric]))}${changeText(previousLabels.change, point.previous.change[metric])}`,
    );
  }

  return lines.join("\n");
}
