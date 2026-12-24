"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import Box from "@mui/material/Box";

import { uiColors } from "@/design-system/shared/ui";

import { calculateYAxisBounds } from "../utils";
import { accountCoverageText, formatMetric } from "./dashboardFormat";

const CURRENT_COLOR = 0xdd1a32;
const PREV_COLOR = 0x9ca3af;

function axisFormat(metric) {
  if (metric === "revenue") return "#.#a";
  if (metric === "orders_per_client") return "#.00";
  return "#,###";
}

export function TrendLegend({ currentLabel, prevLabel }) {
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        gap: "6px 18px",
        fontSize: 13,
        color: uiColors.text,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box sx={{ width: 18, height: 3, borderRadius: 2, backgroundColor: uiColors.primary }} />
        {currentLabel}
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box sx={{ width: 18, borderTop: "2px dashed #9CA3AF" }} />
        {prevLabel}
      </Box>
    </Box>
  );
}

const toNumber = (value) => (value === null || value === undefined ? null : Number(value));
const toText = (metric, values) => {
  const value = values?.[metric];
  const text = value == null ? "—" : formatMetric(metric, value);
  return metric === "orders_per_client" && values?.orders_per_client_coverage !== undefined
    ? `${text} · ${accountCoverageText(values.orders_per_client_coverage)}`
    : text;
};

/**
 * График динамики по выбранной метрике:
 * - mode="yoy": выбранный период и тот же период прошлого года (points).
 * - mode="ytd": факт и план нарастающим итогом с начала года по месяцам (ytdPoints).
 * getTooltip(point) — одна общая подсказка на точку вместо отдельной у каждой линии.
 */
export default function DashboardTrendChart({
  mode = "yoy",
  points,
  ytdPoints,
  metric,
  source = "total",
  currentName,
  prevName,
  height = 300,
  getTooltip,
}) {
  const chartRef = useRef(null);

  const data = useMemo(() => {
    if (mode === "ytd") {
      return (ytdPoints ?? []).map((point) => {
        const fact = point.fact?.[metric];
        const plan = point.plan?.[metric];

        return {
          label: point.label,
          current: toNumber(fact),
          prev: toNumber(plan),
          currentText: fact == null ? "—" : formatMetric(metric, fact),
          prevText: plan == null ? "—" : formatMetric(metric, plan),
        };
      });
    }

    return (points ?? []).map((point) => {
      const values = source === "total" ? point : point.by_source?.[source];
      const current = values?.current?.[metric];
      const prev = values?.prev_year?.[metric];

      return {
        label: point.label,
        current: toNumber(current),
        prev: toNumber(prev),
        currentText: toText(metric, values?.current),
        prevText: toText(metric, values?.prev_year),
        tooltipText: getTooltip?.(point),
      };
    });
  }, [mode, points, ytdPoints, metric, source, getTooltip]);
  const hasValues = data.some((item) => item.current !== null || item.prev !== null);

  useLayoutEffect(() => {
    if (!chartRef.current || !hasValues) return undefined;

    let root;
    let disposed = false;

    const initChart = async () => {
      const am5 = await import("@amcharts/amcharts5");
      const am5xy = await import("@amcharts/amcharts5/xy");
      const am5locales_ru_RU = await import("@amcharts/amcharts5/locales/ru_RU");

      if (disposed || !chartRef.current) return;

      root = am5.Root.new(chartRef.current);
      root.locale = { ...am5locales_ru_RU.default, _decimalSeparator: "." };
      root.numberFormatter.setAll({
        numberFormat: "#,###",
        bigNumberPrefixes: [
          { number: 1e3, suffix: " тыс" },
          { number: 1e6, suffix: " млн" },
        ],
      });

      const chart = root.container.children.push(
        am5xy.XYChart.new(root, {
          panX: false,
          panY: false,
          wheelX: "none",
          wheelY: "none",
          paddingTop: 8,
          paddingRight: 8,
          paddingBottom: 0,
          paddingLeft: 0,
        }),
      );

      // Подписи недель («29 дек – 4 янв») вдвое длиннее остальных: с обычным шагом они накладываются.
      const hasLongLabels = data.some((item) => String(item.label ?? "").length > 10);
      const xRenderer = am5xy.AxisRendererX.new(root, { minGridDistance: hasLongLabels ? 104 : 48 });
      xRenderer.grid.template.setAll({ stroke: am5.color(0xe8ebf0), strokeOpacity: 0 });
      xRenderer.labels.template.setAll({
        fontSize: 12,
        fill: am5.color(0x5e5e5e),
        paddingTop: 8,
      });
      const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, { categoryField: "label", renderer: xRenderer }),
      );
      xAxis.data.setAll(data);

      const yRenderer = am5xy.AxisRendererY.new(root, { minGridDistance: 40 });
      yRenderer.grid.template.setAll({ stroke: am5.color(0xe8ebf0), strokeOpacity: 1 });
      yRenderer.labels.template.setAll({ fontSize: 12, fill: am5.color(0x5e5e5e), paddingRight: 8 });
      // Ось по данным, как в «Динамике продаж»: без пустого места под линиями.
      const bounds = calculateYAxisBounds([
        { values: data.map((item) => item.current) },
        { values: data.map((item) => item.prev) },
      ]);
      const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
          min: bounds.min,
          max: bounds.max,
          strictMinMax: true,
          numberFormat: axisFormat(metric),
          renderer: yRenderer,
        }),
      );

      const createSeries = ({ name, field, textField, color, dashed }) => {
        const tooltip = am5.Tooltip.new(root, {
          getFillFromSprite: false,
          autoTextColor: false,
          labelText: getTooltip
            ? "{tooltipText}"
            : `[bold]{categoryX}[/]\n${name}: [bold]{${textField}}[/]`,
          // Подробная подсказка выше обычной: сбоку от точки она не закрывает линии.
          ...(getTooltip && { pointerOrientation: "horizontal" }),
        });
        tooltip.get("background").setAll({
          fill: am5.color(0x1f2937),
          fillOpacity: 0.95,
          stroke: am5.color(color),
          strokeWidth: 2,
          cornerRadius: 8,
        });
        tooltip.label.setAll({
          fill: am5.color(0xffffff),
          fontSize: 12,
          ...(getTooltip && { lineHeight: 1.45 }),
        });

        const series = chart.series.push(
          am5xy.LineSeries.new(root, {
            name,
            xAxis,
            yAxis,
            categoryXField: "label",
            valueYField: field,
            connect: metric !== "orders_per_client",
            stroke: am5.color(color),
            fill: am5.color(color),
            tooltip: getTooltip && dashed ? undefined : tooltip,
          }),
        );
        series.strokes.template.setAll({
          strokeWidth: dashed ? 2 : 2.5,
          strokeDasharray: dashed ? [6, 5] : undefined,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        });
        if (!dashed && data.length <= 62) {
          series.bullets.push(() =>
            am5.Bullet.new(root, {
              sprite: am5.Circle.new(root, {
                radius: data.length > 31 ? 2.5 : 4,
                fill: am5.color(color),
                stroke: am5.color(0xffffff),
                strokeWidth: 1.5,
              }),
            }),
          );
        }
        series.data.setAll(data);
        series.appear(400);
        return series;
      };

      const prevSeries = createSeries({
        name: prevName,
        field: "prev",
        textField: "prevText",
        color: PREV_COLOR,
        dashed: true,
      });
      const currentSeries = createSeries({
        name: currentName,
        field: "current",
        textField: "currentText",
        color: CURRENT_COLOR,
        dashed: false,
      });

      const cursor = chart.set(
        "cursor",
        am5xy.XYCursor.new(root, {
          behavior: "none",
          xAxis,
          snapToSeries: getTooltip ? [currentSeries] : [currentSeries, prevSeries],
          // Подсказка одна на точку, поэтому важна только ближайшая дата, а не высота курсора.
          ...(getTooltip && { snapToSeriesBy: "x" }),
        }),
      );
      cursor.lineY.set("visible", false);
      cursor.lineX.setAll({ stroke: am5.color(0x9ca3af), strokeDasharray: [4, 4] });

      chart.appear(400, 50);
    };

    initChart();

    return () => {
      disposed = true;
      root?.dispose();
    };
  }, [data, hasValues, metric, currentName, prevName, getTooltip]);

  if (!hasValues) {
    return (
      <Box
        sx={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          fontSize: 14,
          color: uiColors.text,
        }}
      >
        По этому направлению показатель не считается
      </Box>
    );
  }

  return (
    <Box
      ref={chartRef}
      sx={{ width: "100%", height }}
    />
  );
}
