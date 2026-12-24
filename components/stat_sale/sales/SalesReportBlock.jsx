"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";

import { JacoSelect, uiColors } from "@/design-system/shared/ui";

import DashboardBlock from "../dashboard/DashboardBlock";
import DashboardCafeRating from "../dashboard/DashboardCafeRating";
import DashboardKpiCards from "../dashboard/DashboardKpiCards";
import DashboardTrendChart, { TrendLegend } from "../dashboard/DashboardTrendChart";
import { rangeLabel } from "../dashboard/dashboardFormat";
import {
  GRANULARITY_AUTO,
  GRANULARITY_LABELS,
  GRANULARITY_OPTIONS,
  requestBlock,
} from "../dashboard/dashboardQuery";
import { salesTooltip } from "./salesTooltip";

export const CARDS_COUNT = 5;
export const CARDS_COLUMNS = {
  xs: "repeat(2, minmax(0, 1fr))",
  md: `repeat(${CARDS_COUNT}, minmax(0, 1fr))`,
};
// На узком экране «Эффективность» занимает всю строку, остальные четыре карточки идут по две.
export const EFFICIENCY_CARD_SX = { gridColumn: { xs: "1 / -1", md: "auto" } };

const CHART_HEIGHT = 240;

const RATINGS = {
  cities: { title: "Города", nameLabel: "Город" },
  cafes: { title: "Кафе", nameLabel: "Кафе" },
};

/** true, когда блок приблизился к экрану: одиннадцать графиков сразу заметно тормозят страницу. */
function useNearViewport() {
  const ref = useRef(null);
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    if (isNear || !ref.current) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setIsNear(true);
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(ref.current);

    return () => observer.disconnect();
  }, [isNear]);

  return [ref, isNear];
}

/** Блок отчёта «Продажи»: сеть, город или кафе. Карточка и группировка переключаются только в нём. */
export default function SalesReportBlock({ block, period, query, loading, openAlert }) {
  const [metric, setMetric] = useState("efficiency");
  const [granularity, setGranularity] = useState(GRANULARITY_AUTO);
  const [regrouped, setRegrouped] = useState(null);
  const [chartRef, isChartNear] = useNearViewport();

  // Выбранная группировка сохраняется и для нового отчёта: график этого блока запрашивается отдельно.
  useEffect(() => {
    if (granularity === GRANULARITY_AUTO) return undefined;

    let actual = true;
    requestBlock("get_sales_report", { ...query, granularity, block: block.key })
      .then((data) => {
        if (actual) setRegrouped({ query, granularity, chart: data.blocks?.[0]?.chart ?? null });
      })
      .catch((error) => {
        if (!actual) return;
        setGranularity(GRANULARITY_AUTO);
        openAlert?.(false, error.message);
      });

    return () => {
      actual = false;
    };
  }, [granularity, query, block.key, openAlert]);

  const isAuto = granularity === GRANULARITY_AUTO;
  const isRegrouped =
    !isAuto && regrouped?.query === query && regrouped?.granularity === granularity;
  const chart = (isRegrouped && regrouped.chart) || block.chart;
  const card = block.cards.find((item) => item.key === metric) ?? block.cards[0];
  const rating = block.rating;
  const currentLabel = rangeLabel(period);
  const prevLabel = rangeLabel(period?.yoy);
  const getTooltip = useCallback(
    (point) => salesTooltip({ point, card, granularity: chart.granularity, period }),
    [card, chart.granularity, period],
  );

  return (
    <Box
      component="section"
      aria-label={block.title}
      sx={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      <Typography
        component="h2"
        sx={{ fontSize: 20, lineHeight: 1.25, fontWeight: 700, color: uiColors.textStrong }}
      >
        {block.title}
      </Typography>

      <DashboardKpiCards
        cards={block.cards}
        selected={card.key}
        onSelect={setMetric}
        loading={loading}
        count={CARDS_COUNT}
        columns={CARDS_COLUMNS}
        firstCardSx={EFFICIENCY_CARD_SX}
      />

      <Grid
        container
        spacing={2}
      >
        <Grid size={{ xs: 12, lg: rating ? 8 : 12 }}>
          <DashboardBlock
            title={card.key === "efficiency" ? "Динамика · Эффективность, %" : `Динамика · ${card.title}`}
            subtitle={`${GRANULARITY_LABELS[chart.granularity] ?? ""} · выбранный период и тот же период прошлого года`}
            actions={
              <JacoSelect
                label="Группировка"
                allowNone={false}
                options={GRANULARITY_OPTIONS}
                value={granularity}
                onChange={(event) => setGranularity(event.target.value)}
                sx={{ width: { xs: "100%", sm: 200 } }}
              />
            }
            loading={loading || (!isAuto && !isRegrouped)}
            hasData={chart.points.length > 0}
            minHeight={CHART_HEIGHT}
          >
            <Box
              ref={chartRef}
              sx={{ minHeight: CHART_HEIGHT }}
            >
              {isChartNear ? (
                <DashboardTrendChart
                  points={chart.points}
                  metric={card.key}
                  currentName={currentLabel}
                  prevName={prevLabel}
                  height={CHART_HEIGHT}
                  getTooltip={getTooltip}
                />
              ) : null}
            </Box>
            <Box sx={{ mt: 1.5 }}>
              <TrendLegend
                currentLabel={currentLabel}
                prevLabel={prevLabel}
              />
            </Box>
          </DashboardBlock>
        </Grid>

        {rating ? (
          <Grid size={{ xs: 12, lg: 4 }}>
            <DashboardBlock
              title={RATINGS[rating.type]?.title}
              loading={loading}
              hasData={rating.rows.length > 0}
              minHeight={0}
            >
              <DashboardCafeRating
                rows={rating.rows}
                nameLabel={RATINGS[rating.type]?.nameLabel}
                metric={card.key}
                ratingBy={card.rating_by}
              />
            </DashboardBlock>
          </Grid>
        ) : null}
      </Grid>
    </Box>
  );
}
