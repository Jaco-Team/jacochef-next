import { useLayoutEffect, useRef } from "react";
import Box from "@mui/material/Box";

import { uiColors } from "@/design-system/shared/ui";

export const CURRENT_COLOR = "#DD1A32";
export const PREVIOUS_COLOR = "#6B7280";

export function ChartLegend({ items }) {
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", fontSize: 13, color: uiColors.text }}>
      {items.map((item) => (
        <Box
          key={item.label}
          sx={{ display: "flex", alignItems: "center", gap: 1 }}
        >
          <Box sx={{ width: 18, borderTop: `2px ${item.dashed ? "dashed" : "solid"} ${item.color}` }} />
          {item.label}
        </Box>
      ))}
    </Box>
  );
}

function axisBounds(values, axis) {
  if (axis) return axis;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = (max - min || max || 1) * 0.2;
  return { min: Math.max(0, min - padding), max: max + padding };
}

/**
 * Линии с подписью у каждой точки.
 * data: [{ label, tooltip, [field], [`${field}Text`] }]; series: [{ field, color, dashed, labelBelow }].
 * axis — фиксированные границы шкалы, без них шкала строится по данным.
 */
export default function CrmDashboardLineChart({ data, series, axis, numberFormat = "#,###", height = 260, label }) {
  const chartRef = useRef(null);

  useLayoutEffect(() => {
    let root;
    let disposed = false;

    const initChart = async () => {
      const am5 = await import("@amcharts/amcharts5");
      const am5xy = await import("@amcharts/amcharts5/xy");
      if (disposed || !chartRef.current) return;

      root = am5.Root.new(chartRef.current);
      root.numberFormatter.set("numberFormat", numberFormat);
      root.locale = { ...root.locale, _thousandSeparator: " " };

      const chart = root.container.children.push(
        am5xy.XYChart.new(root, {
          panX: false,
          panY: false,
          wheelX: "none",
          wheelY: "none",
          paddingTop: 24,
          paddingRight: 16,
          paddingBottom: 0,
          paddingLeft: 0,
        }),
      );

      const xRenderer = am5xy.AxisRendererX.new(root, { minGridDistance: 32 });
      xRenderer.grid.template.set("strokeOpacity", 0);
      xRenderer.labels.template.setAll({ fontSize: 12, fill: am5.color(uiColors.text), paddingTop: 8 });
      const xAxis = chart.xAxes.push(am5xy.CategoryAxis.new(root, { categoryField: "label", renderer: xRenderer }));
      xAxis.data.setAll(data);

      const yRenderer = am5xy.AxisRendererY.new(root, { minGridDistance: 40 });
      yRenderer.grid.template.setAll({ stroke: am5.color(0xe8ebf0), strokeOpacity: 1 });
      yRenderer.labels.template.setAll({ fontSize: 12, fill: am5.color(uiColors.text), paddingRight: 8 });
      const values = data.flatMap((item) => series.map(({ field }) => item[field])).filter(Number.isFinite);
      const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, { ...axisBounds(values, axis), strictMinMax: Boolean(axis), renderer: yRenderer }),
      );

      const lines = series.map(({ field, color, dashed, labelBelow }, index) => {
        const tooltip = am5.Tooltip.new(root, {
          getFillFromSprite: false,
          autoTextColor: false,
          pointerOrientation: "horizontal",
          labelText: "{tooltip}",
        });
        tooltip.get("background").setAll({ fill: am5.color(0x1f2937), fillOpacity: 0.95, strokeOpacity: 0 });
        tooltip.label.setAll({ fill: am5.color(0xffffff), fontSize: 12, lineHeight: 1.45 });

        const line = chart.series.push(
          am5xy.LineSeries.new(root, {
            xAxis,
            yAxis,
            categoryXField: "label",
            valueYField: field,
            // Подпись крайней точки не должна обрезаться границей графика.
            maskBullets: false,
            stroke: am5.color(color),
            // Подсказка одна на точку: в её тексте сразу все линии.
            tooltip: index === 0 ? tooltip : undefined,
          }),
        );
        line.strokes.template.setAll({
          strokeWidth: 2,
          strokeDasharray: dashed ? [6, 5] : undefined,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        });
        line.bullets.push(() =>
          am5.Bullet.new(root, {
            sprite: am5.Circle.new(root, {
              radius: 4,
              fill: am5.color(0xffffff),
              stroke: am5.color(color),
              strokeWidth: 2,
            }),
          }),
        );
        line.bullets.push(() =>
          am5.Bullet.new(root, {
            sprite: am5.Label.new(root, {
              text: `{${field}Text}`,
              populateText: true,
              centerX: am5.p50,
              centerY: labelBelow ? am5.p0 : am5.p100,
              dy: labelBelow ? 4 : -4,
              fontSize: 12,
              fontWeight: "600",
              fill: am5.color(uiColors.textStrong),
            }),
          }),
        );
        line.data.setAll(data);
        return line;
      });

      const cursor = chart.set(
        "cursor",
        am5xy.XYCursor.new(root, { behavior: "none", xAxis, snapToSeries: [lines[0]], snapToSeriesBy: "x" }),
      );
      cursor.lineY.set("visible", false);
      cursor.lineX.setAll({ stroke: am5.color(0x9ca3af), strokeDasharray: [4, 4] });
    };

    initChart();

    return () => {
      disposed = true;
      root?.dispose();
    };
  }, [data, series, axis, numberFormat]);

  return (
    <Box
      ref={chartRef}
      role="img"
      aria-label={label}
      sx={{ width: "100%", height }}
    />
  );
}
