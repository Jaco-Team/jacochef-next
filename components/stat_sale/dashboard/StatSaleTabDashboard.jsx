"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import dayjs from "dayjs";

import { api_laravel } from "@/src/api_new";
import {
  JacoButton,
  JacoCityCafe,
  JacoDatePicker,
  JacoSegmentedTabs,
  JacoSelect,
  JacoSurface,
  uiColors,
} from "@/design-system/shared/ui";

import DashboardBlock from "./DashboardBlock";
import DashboardCafeRating from "./DashboardCafeRating";
import DashboardClientsBlock from "./DashboardClientsBlock";
import DashboardDonut from "./DashboardDonut";
import DashboardHoursHeatmap from "./DashboardHoursHeatmap";
import DashboardKpiCards from "./DashboardKpiCards";
import DashboardOrderCompositionBlock from "./DashboardOrderCompositionBlock";
import DashboardSalesTable from "./DashboardSalesTable";
import DashboardTrafficFunnelBlock from "./DashboardTrafficFunnelBlock";
import DashboardTrendChart, { TrendLegend } from "./DashboardTrendChart";
import {
  formatAccountNumber,
  formatInt,
  formatPercent,
  OTHER_COLOR,
  pluralRu,
  roundShares,
  splitPointName,
} from "./dashboardFormat";

const MODULE = "stat_sale";
const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

const SOURCE_FILTER_OPTIONS = [
  { id: "site", name: "Сайт" },
  { id: "cafe", name: "Кафе" },
  { id: "kc", name: "КЦ" },
];
const ALL_SOURCE_KEYS = ["site", "cafe", "kc"];

const CHART_MODE_TABS = [
  { id: "yoy", label: "г/г" },
  { id: "ytd", label: "п/ф за год" },
];

const LOCATION_TABS = [
  { id: "cities", label: "Города" },
  { id: "cafes", label: "Кафе" },
];

const SALES_TABS = [
  { id: "categories", label: "Категории", header: "Категория" },
  { id: "subcategories", label: "Подкатегории", header: "Подкатегория" },
  { id: "items", label: "Товары", header: "Товар" },
];

const SALES_NOTES = {
  categories:
    "Доля в количестве. Роллы и Пицца — те же цифры, что в карточках. Блюда — без соусов и напитков.",
  subcategories: "Доля в количестве. Позиции меню как на сайте, сет считается одной позицией.",
  items: "Топ-10 по количеству, без соусов. Доля — от всех проданных позиций.",
};

const HOURS_TABS = [
  { id: "orders", label: "Заказы" },
  { id: "rolls", label: "Роллы" },
  { id: "pizza", label: "Пицца" },
];

// Метрики, по которым считается доля направления (у среднего чека share = null).
const ADDITIVE_METRICS = ["efficiency", "orders", "rolls", "pizza", "dishes", "revenue"];

const COUNT_COLUMN = { header: "Кол-во, шт", format: formatInt };
const SOURCE_VALUE_COLUMNS = {
  efficiency: { header: "Эффективность, %", format: formatPercent },
  revenue: { header: "Выручка, ₽", format: formatInt },
  avg_check: { header: "Ср. чек, ₽", format: formatInt },
  orders_per_client: {
    header: "Ср. заказ на акт. акк.",
    format: formatAccountNumber,
  },
};

const DAYPART_COLORS = {
  morning: "#F7B8C0",
  day: "#DD1A32",
  evening: "#8E1020",
  night: "#B9BEC6",
};

const GRANULARITY_LABELS = {
  day: "По дням",
  week: "По неделям",
  month: "По месяцам",
};

const GRANULARITY_AUTO = "auto";
const GRANULARITY_OPTIONS = [
  { id: GRANULARITY_AUTO, name: "Авто" },
  { id: "day", name: GRANULARITY_LABELS.day },
  { id: "week", name: GRANULARITY_LABELS.week },
  { id: "month", name: GRANULARITY_LABELS.month },
];

const emptyBlock = { data: null, loading: false, error: "" };

function resolveClientTab(itemOrKey) {
  if (!itemOrKey) return null;
  const rawKey = typeof itemOrKey === "string" ? itemOrKey : itemOrKey.key;
  const key = String(rawKey ?? "")
    .trim()
    .toLowerCase();
  if (key === "accounts" || key === "all") return "accounts";
  if (key === "active" || key === "active_clients") return "active";
  if (key === "new" || key === "new_clients") return "new";
  if (key === "churned" || key === "lost" || key === "gone") return "churned";

  const rawTitle = typeof itemOrKey === "string" ? itemOrKey : itemOrKey.title;
  const title = String(rawTitle ?? "")
    .trim()
    .toLowerCase();
  if (title === "аккаунты") return "accounts";
  if (title === "активные") return "active";
  if (title === "новые") return "new";
  if (title === "ушедшие") return "churned";
  return null;
}

function defaultPeriod() {
  const end = dayjs().subtract(1, "day");
  return { start: end.startOf("month").format("YYYY-MM-DD"), end: end.format("YYYY-MM-DD") };
}

function dateLabel(value) {
  const date = dayjs(value);
  return `${date.date()} ${MONTHS[date.month()]} ${date.year()}`;
}

function rangeLabel(period) {
  if (!period?.date_start) return "";
  const start = dayjs(period.date_start);
  const end = dayjs(period.date_end);
  if (start.isSame(end, "month")) {
    return `${start.date()}–${end.date()} ${MONTHS[start.month()]} ${start.year()}`;
  }
  return `${dateLabel(period.date_start)} – ${dateLabel(period.date_end)}`;
}

async function requestBlock(method, payload) {
  const response = await api_laravel(MODULE, method, payload);
  const data = response?.data;
  if (!data?.st) {
    throw new Error(data?.text || "Не удалось загрузить данные");
  }
  return data;
}

const fieldBoxSx = { flex: "1 1 180px", minWidth: 160, maxWidth: { sm: 220 } };

// Без CssBaseline у Tabs content-box: лишний отступ снизу и обрезанная тень выбранного таба.
const segmentedSx = (width) => ({
  width: { xs: "100%", sm: width },
  boxSizing: "border-box",
  overflow: "visible",
  "& .MuiTabs-scroller": { overflow: "visible !important" },
});

export default function StatSaleTabDashboard({ points, openAlert }) {
  const initial = useMemo(defaultPeriod, []);
  const [selectedPoints, setSelectedPoints] = useState(points ?? []);
  const [appliedPoints, setAppliedPoints] = useState(points ?? []);
  const [dateStart, setDateStart] = useState(initial.start);
  const [dateEnd, setDateEnd] = useState(initial.end);
  const [selectedSources, setSelectedSources] = useState(ALL_SOURCE_KEYS);
  const [metric, setMetric] = useState("efficiency");
  const [chartMode, setChartMode] = useState("yoy");
  const [locationTab, setLocationTab] = useState("cities");
  const [salesTab, setSalesTab] = useState("categories");
  const [hoursMetric, setHoursMetric] = useState("orders");
  const [granularity, setGranularity] = useState(GRANULARITY_AUTO);
  const [overview, setOverview] = useState(emptyBlock);
  const [clients, setClients] = useState(emptyBlock);
  const [selectedClientTab, setSelectedClientTab] = useState(null);
  const [clientDetails, setClientDetails] = useState({});
  const [sales, setSales] = useState(emptyBlock);
  const [hours, setHours] = useState(emptyBlock);
  const [traffic, setTraffic] = useState(emptyBlock);
  const requestId = useRef(0);
  const overviewRequestId = useRef(0);
  const clientDetailRequestIds = useRef({});
  const selectedClientTabRef = useRef(null);
  const granularityRef = useRef(GRANULARITY_AUTO);
  const lastQuery = useRef(null);
  const loadedOnce = useRef(false);

  const buildOverviewPayload = useCallback(
    (payload) =>
      granularityRef.current === GRANULARITY_AUTO
        ? payload
        : { ...payload, granularity: granularityRef.current },
    [],
  );

  const loadClientDetail = useCallback((tab, payloadOverride) => {
    const query = payloadOverride ?? lastQuery.current;
    if (!query || !tab) return;

    const reqId = (clientDetailRequestIds.current[tab] ?? 0) + 1;
    clientDetailRequestIds.current[tab] = reqId;

    setClientDetails((prev) => ({
      ...prev,
      [tab]: { ...(prev[tab] ?? emptyBlock), loading: true, error: "" },
    }));

    requestBlock("get_dashboard_clients_detail", { ...query, tab })
      .then((data) => {
        if (clientDetailRequestIds.current[tab] !== reqId) return;
        setClientDetails((prev) => ({
          ...prev,
          [tab]: { data, loading: false, error: "" },
        }));
      })
      .catch((error) => {
        if (clientDetailRequestIds.current[tab] !== reqId) return;
        setClientDetails((prev) => ({
          ...prev,
          [tab]: { data: null, loading: false, error: error.message },
        }));
      });
  }, []);

  const handleSelectClientTab = useCallback(
    (tabOrItem) => {
      const tab = resolveClientTab(tabOrItem);
      if (!tab) return;

      if (selectedClientTab === tab) {
        selectedClientTabRef.current = null;
        setSelectedClientTab(null);
        return;
      }

      selectedClientTabRef.current = tab;
      setSelectedClientTab(tab);

      if (!clientDetails[tab]?.data && !clientDetails[tab]?.loading) {
        loadClientDetail(tab);
      }
    },
    [selectedClientTab, clientDetails, loadClientDetail],
  );

  const load = useCallback(
    (pointList, start, end, sourceList) => {
      if (!pointList?.length) {
        openAlert?.(false, "Выберите кафе");
        return;
      }
      if (!start || !end || dayjs(end).isBefore(dayjs(start))) {
        openAlert?.(false, "Проверьте период: дата «до» раньше даты «от»");
        return;
      }

      const activeSources = sourceList?.length ? sourceList : ALL_SOURCE_KEYS;
      if (!sourceList?.length) {
        setSelectedSources(ALL_SOURCE_KEYS);
      }
      setAppliedPoints(pointList);

      const id = ++requestId.current;
      const payload = {
        points: pointList.map((point) => ({ id: point.id })),
        date_start: start,
        date_end: end,
        ...(activeSources.length < ALL_SOURCE_KEYS.length ? { sources: activeSources } : {}),
      };
      let alerted = false;
      lastQuery.current = payload;
      const overviewId = ++overviewRequestId.current;

      Object.keys(clientDetailRequestIds.current).forEach((key) => {
        clientDetailRequestIds.current[key] += 1;
      });
      setClientDetails({});

      const run = (method, setBlock, body, isActual) => {
        setBlock((prev) => ({ ...prev, loading: true, error: "" }));
        requestBlock(method, body)
          .then((data) => {
            if (isActual()) setBlock({ data, loading: false, error: "" });
          })
          .catch((error) => {
            if (!isActual()) return;
            setBlock({ data: null, loading: false, error: error.message });
            if (!alerted) {
              alerted = true;
              openAlert?.(false, error.message);
            }
          });
      };

      const isCurrent = () => id === requestId.current;
      run(
        "get_dashboard",
        setOverview,
        buildOverviewPayload(payload),
        () => overviewId === overviewRequestId.current,
      );
      run("get_dashboard_clients", setClients, payload, isCurrent);
      run("get_dashboard_sales", setSales, payload, isCurrent);
      run("get_dashboard_hours", setHours, payload, isCurrent);
      run("get_dashboard_traffic", setTraffic, payload, isCurrent);

      if (selectedClientTabRef.current) {
        loadClientDetail(selectedClientTabRef.current, payload);
      }
    },
    [openAlert, buildOverviewPayload, loadClientDetail],
  );

  // Группировка графика меняет только блок «Динамика», остальные блоки не перезагружаются.
  const changeGranularity = useCallback(
    (value) => {
      granularityRef.current = value;
      setGranularity(value);
      if (!lastQuery.current) return;

      const overviewId = ++overviewRequestId.current;
      setOverview((prev) => ({ ...prev, loading: true, error: "" }));
      requestBlock("get_dashboard", buildOverviewPayload(lastQuery.current))
        .then((data) => {
          if (overviewId === overviewRequestId.current) {
            setOverview({ data, loading: false, error: "" });
          }
        })
        .catch((error) => {
          if (overviewId !== overviewRequestId.current) return;
          setOverview({ data: null, loading: false, error: error.message });
          openAlert?.(false, error.message);
        });
    },
    [openAlert, buildOverviewPayload],
  );

  useEffect(() => {
    if (loadedOnce.current || !points?.length) return;
    loadedOnce.current = true;
    setSelectedPoints(points);
    setAppliedPoints(points);
    load(points, initial.start, initial.end, ALL_SOURCE_KEYS);
  }, [points, load, initial]);

  const sliceTitle = useMemo(() => {
    const allPoints = points ?? [];
    const current = appliedPoints?.length ? appliedPoints : allPoints;
    if (!allPoints.length || !current.length) return "Вся сеть";

    const selectedIds = new Set(current.map((point) => String(point.id)));
    if (allPoints.every((point) => selectedIds.has(String(point.id)))) {
      return "Вся сеть";
    }
    if (current.length === 1) {
      return current[0].name || "Кафе";
    }

    const firstCityId = current[0]?.city_id;
    if (
      firstCityId !== undefined &&
      firstCityId !== null &&
      current.every((point) => String(point.city_id) === String(firstCityId))
    ) {
      const cityPoints = allPoints.filter((point) => String(point.city_id) === String(firstCityId));
      if (cityPoints.length > 0 && cityPoints.every((point) => selectedIds.has(String(point.id)))) {
        return splitPointName(current[0].name).city || "Город";
      }
    }

    return `Выбрано кафе: ${current.length}`;
  }, [points, appliedPoints]);

  const overviewData = overview.data;
  const cards = overviewData?.cards ?? [];
  const selectedCard = cards.find((card) => card.key === metric) ?? cards[0];
  const metricKey = selectedCard?.key ?? metric;
  const periodLabel = rangeLabel(overviewData?.period);
  const prevYearLabel = rangeLabel(overviewData?.period?.yoy);
  const ratingByEfficiency = selectedCard?.rating_by === "efficiency";
  const anyLoading =
    overview.loading || clients.loading || sales.loading || hours.loading || traffic.loading;

  const ytdMetrics = overviewData?.chart?.ytd?.metrics ?? ["orders", "rolls", "pizza"];
  const canShowYtd = ytdMetrics.includes(metricKey);
  const effectiveChartMode = canShowYtd ? chartMode : "yoy";

  useEffect(() => {
    if (!canShowYtd && chartMode !== "yoy") {
      setChartMode("yoy");
    }
  }, [canShowYtd, chartMode]);

  const chartTitle =
    metricKey === "efficiency"
      ? "Динамика · Эффективность, %"
      : `Динамика · ${selectedCard?.title ?? "Эффективность"}`;
  const chartSubtitle =
    effectiveChartMode === "ytd"
      ? "По месяцам · план и факт нарастающим итогом с начала года"
      : overviewData
        ? `${GRANULARITY_LABELS[overviewData.chart?.granularity] ?? ""} · выбранный период и тот же период прошлого года`
        : undefined;
  const chartCurrentLabel = effectiveChartMode === "ytd" ? "Факт с начала года" : periodLabel;
  const chartPrevLabel = effectiveChartMode === "ytd" ? "План с начала года" : prevYearLabel;
  const hasChartData = Boolean(
    effectiveChartMode === "ytd"
      ? overviewData?.chart?.ytd?.points?.length
      : overviewData?.chart?.points?.length,
  );

  // Блок «Продажи по направлениям» следует за выбранной карточкой.
  const sourceView = useMemo(() => {
    const list = overviewData?.sources ?? [];
    const additive = ADDITIVE_METRICS.includes(metricKey);
    const tableShares = additive
      ? roundShares(list.map((source) => source.metrics?.[metricKey]?.share))
      : [];

    return {
      additive,
      column: SOURCE_VALUE_COLUMNS[metricKey] ?? COUNT_COLUMN,
      rows: list.map((source, index) => {
        const values = source.metrics?.[metricKey] ?? {};
        return {
          key: `source-${source.key}`,
          name: source.name,
          count: values.fact,
          coverage: values.coverage,
          share: additive ? values.share : null,
          shareRounded: additive ? tableShares[index] : null,
          mom: values.mom,
          yoy: values.yoy,
        };
      }),
    };
  }, [overviewData, metricKey]);

  const salesTabConfig = SALES_TABS.find((tab) => tab.id === salesTab) ?? SALES_TABS[0];
  const salesRows = useMemo(() => {
    const list = sales.data?.[salesTabConfig.id] ?? [];
    const other = salesTabConfig.id === "items" ? (sales.data?.items_other ?? null) : null;
    const shares = roundShares([...list.map((row) => row.share), ...(other ? [other.share] : [])]);

    return list.map((row, index) => {
      let hint;
      if (salesTabConfig.id === "items") hint = row.category_name;
      if (salesTabConfig.id === "subcategories" && row.parent_name !== row.name)
        hint = row.parent_name;
      return {
        key: `${salesTabConfig.id}-${row.key ?? row.id}`,
        name: row.name,
        hint,
        count: row.count,
        share: row.share,
        shareRounded: shares[index],
        mom: row.mom,
        yoy: row.yoy,
      };
    });
  }, [sales.data, salesTabConfig.id]);

  const hoursData = hours.data?.metrics?.[hoursMetric];
  const dayparts = hoursData?.dayparts ?? [];
  const daypartShares = roundShares(dayparts.map((part) => part.share));
  const daypartItems = dayparts.map((part, index) => ({
    key: part.key,
    name: part.name,
    hint: part.hours,
    share: part.share,
    shareRounded: daypartShares[index],
    count: part.count,
    unit: hoursMetric === "orders" ? pluralRu(part.count, ["заказ", "заказа", "заказов"]) : "шт",
    color: DAYPART_COLORS[part.key] ?? OTHER_COLOR,
  }));
  const hoursMetricLabel = HOURS_TABS.find((tab) => tab.id === hoursMetric)?.label ?? "";

  return (
    <Grid
      size={{ xs: 12 }}
      sx={{ pt: 0 }}
    >
      <Box
        className="v2-module"
        sx={{ display: "flex", flexDirection: "column", gap: 2.5, fontSize: 14 }}
      >
        <JacoSurface
          component="section"
          aria-label="Фильтры дашборда"
          sx={{
            p: 2,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            gap: 2,
          }}
        >
          <Box sx={{ flex: "1 1 280px", maxWidth: 440, minWidth: 0 }}>
            <JacoCityCafe
              label="Кафе"
              placeholder="Выберите кафе"
              withAll
              withOrganizationMode={false}
              points={points ?? []}
              value={selectedPoints}
              onChange={(value) => setSelectedPoints(value || [])}
            />
          </Box>
          <Box sx={fieldBoxSx}>
            <JacoDatePicker
              label="Период от"
              value={dateStart}
              maxDate={dateEnd || undefined}
              onChange={(value) => setDateStart(value?.format?.("YYYY-MM-DD") || "")}
            />
          </Box>
          <Box sx={fieldBoxSx}>
            <JacoDatePicker
              label="до"
              value={dateEnd}
              minDate={dateStart || undefined}
              onChange={(value) => setDateEnd(value?.format?.("YYYY-MM-DD") || "")}
            />
          </Box>
          <Box sx={fieldBoxSx}>
            <JacoSelect
              label="По направлениям"
              multiple
              withCheckboxes
              allowNone={false}
              selectAllLabel="Все"
              noneLabel="Все"
              options={SOURCE_FILTER_OPTIONS}
              value={selectedSources}
              onChange={(event) =>
                setSelectedSources(Array.isArray(event.target.value) ? event.target.value : [])
              }
              onClose={() => {
                if (!selectedSources.length) setSelectedSources(ALL_SOURCE_KEYS);
              }}
            />
          </Box>
          <JacoButton
            loading={anyLoading}
            onClick={() => load(selectedPoints, dateStart, dateEnd, selectedSources)}
            sx={{ minWidth: 140, width: { xs: "100%", sm: "auto" } }}
          >
            Показать
          </JacoButton>
        </JacoSurface>

        <Typography
          component="h2"
          sx={{ fontSize: 20, lineHeight: 1.25, fontWeight: 700, color: uiColors.textStrong }}
        >
          {sliceTitle}
        </Typography>

        <DashboardKpiCards
          cards={cards}
          selected={metricKey}
          onSelect={setMetric}
          loading={overview.loading}
        />

        <Grid
          container
          spacing={2.5}
        >
          <Grid
            size={{ xs: 12, lg: 8 }}
            sx={{ height: "max-content" }}
          >
            <DashboardBlock
              title={chartTitle}
              subtitle={chartSubtitle}
              actions={
                canShowYtd ? (
                  <JacoSegmentedTabs
                    size="compact"
                    items={CHART_MODE_TABS}
                    value={effectiveChartMode}
                    onChange={(_, value) => setChartMode(value)}
                    sx={segmentedSx(220)}
                  />
                ) : null
              }
              toolbar={
                effectiveChartMode === "yoy" ? (
                  <JacoSelect
                    label="Группировка"
                    allowNone={false}
                    options={GRANULARITY_OPTIONS}
                    value={granularity}
                    onChange={(event) => changeGranularity(event.target.value)}
                    sx={{ width: { xs: "100%", sm: 200 } }}
                  />
                ) : null
              }
              loading={overview.loading}
              error={overview.error}
              hasData={hasChartData}
              minHeight={300}
              sx={{ height: "auto" }}
            >
              <DashboardTrendChart
                mode={effectiveChartMode}
                points={overviewData?.chart?.points}
                ytdPoints={overviewData?.chart?.ytd?.points}
                metric={metricKey}
                currentName={chartCurrentLabel}
                prevName={chartPrevLabel}
              />
              {chartCurrentLabel || chartPrevLabel ? (
                <Box sx={{ mt: 1.5 }}>
                  <TrendLegend
                    currentLabel={chartCurrentLabel}
                    prevLabel={chartPrevLabel}
                  />
                </Box>
              ) : null}
            </DashboardBlock>
          </Grid>

          <Grid
            size={{ xs: 12, lg: 4 }}
            sx={{ height: "max-content" }}
          >
            <DashboardBlock
              toolbar={
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25, width: "100%" }}>
                  <JacoSegmentedTabs
                    size="compact"
                    items={LOCATION_TABS}
                    value={locationTab}
                    onChange={(_, value) => setLocationTab(value)}
                    sx={{
                      ...segmentedSx("100%"),
                      "& .MuiTab-root.Mui-selected": {
                        backgroundColor: uiColors.primarySoft,
                        border: `1px solid ${uiColors.primary}`,
                        color: `${uiColors.textStrong} !important`,
                        boxShadow: "none",
                      },
                    }}
                  />
                  <Typography
                    component="div"
                    sx={{ fontSize: 13, lineHeight: 1.4, color: uiColors.text }}
                  >
                    {metricKey === "efficiency"
                      ? "Эффективность, %"
                      : `${selectedCard?.title ?? ""} · ${ratingByEfficiency ? "выполнение плана, %" : "г/г, %"}`}
                  </Typography>
                </Box>
              }
              loading={overview.loading}
              error={overview.error}
              hasData={Boolean(
                locationTab === "cities"
                  ? overviewData?.cities?.length
                  : overviewData?.cafes?.length,
              )}
              minHeight={300}
              sx={{ height: "auto" }}
            >
              <DashboardCafeRating
                mode={locationTab}
                cities={overviewData?.cities}
                cafes={overviewData?.cafes}
                metric={metricKey}
                ratingBy={selectedCard?.rating_by}
              />
            </DashboardBlock>
          </Grid>
        </Grid>

        <DashboardClientsBlock
          data={clients.data}
          loading={clients.loading}
          error={clients.error}
          selectedTab={selectedClientTab}
          onSelectTab={handleSelectClientTab}
          detail={selectedClientTab ? (clientDetails[selectedClientTab] ?? null) : null}
        />

        <DashboardOrderCompositionBlock
          data={clients.data}
          loading={clients.loading}
          error={clients.error}
        />

        <Grid
          container
          spacing={2.5}
        >
          <Grid
            size={{ xs: 12, lg: 6 }}
            sx={{ height: "max-content" }}
          >
            <DashboardBlock
              title="Продажи по направлениям"
              subtitle={
                metricKey === "orders_per_client"
                  ? "Охват — доля заказов с найденным аккаунтом. При охвате ниже 5% среднее скрыто."
                  : selectedCard
                    ? `${selectedCard.title} · ${sourceView.additive ? "сайт, кафе и колл-центр" : "доля для средних показателей не считается"}`
                    : undefined
              }
              loading={overview.loading}
              error={overview.error}
              hasData={sourceView.rows.length > 0}
              minHeight={160}
              sx={{ height: "auto" }}
            >
              <DashboardSalesTable
                key={`sources-${metricKey}`}
                rows={sourceView.rows}
                nameHeader="Направление"
                valueHeader={sourceView.column.header}
                formatValue={sourceView.column.format}
                showCoverage={metricKey === "orders_per_client"}
                defaultSort={null}
              />
            </DashboardBlock>
          </Grid>

          <Grid
            size={{ xs: 12, lg: 6 }}
            sx={{ height: "max-content" }}
          >
            <DashboardBlock
              title="Продажи по категориям и блюдам"
              subtitle={SALES_NOTES[salesTabConfig.id]}
              toolbar={
                <JacoSegmentedTabs
                  size="compact"
                  items={SALES_TABS}
                  value={salesTabConfig.id}
                  onChange={(_, value) => setSalesTab(value)}
                  sx={segmentedSx(420)}
                />
              }
              loading={sales.loading}
              error={sales.error}
              hasData={salesRows.length > 0}
              minHeight={220}
              sx={{ height: "auto" }}
            >
              <DashboardSalesTable
                key={salesTabConfig.id}
                rows={salesRows}
                nameHeader={salesTabConfig.header}
              />
            </DashboardBlock>
          </Grid>
        </Grid>

        <DashboardTrafficFunnelBlock
          data={traffic.data}
          loading={traffic.loading}
          error={traffic.error}
        />

        <Grid
          container
          spacing={2.5}
        >
          <Grid
            size={{ xs: 12, lg: 8 }}
            sx={{ height: "max-content" }}
          >
            <DashboardBlock
              title="Продажи по дням недели и часам, г/г"
              subtitle={
                hours.data
                  ? `Изменение к тем же дням недели прошлого года, % · ${rangeLabel(hours.data.period)} к ${rangeLabel(hours.data.prev_period)}`
                  : undefined
              }
              toolbar={
                <JacoSegmentedTabs
                  size="compact"
                  items={HOURS_TABS}
                  value={hoursMetric}
                  onChange={(_, value) => setHoursMetric(value)}
                  sx={segmentedSx(320)}
                />
              }
              loading={hours.loading}
              error={hours.error}
              hasData={Boolean(hoursData?.grid?.length)}
              minHeight={340}
              sx={{ height: "auto" }}
            >
              <DashboardHoursHeatmap
                grid={hoursData?.grid ?? []}
                slots={hours.data?.slots ?? []}
                colors={hours.data?.colors ?? []}
              />
            </DashboardBlock>
          </Grid>

          <Grid
            size={{ xs: 12, lg: 4 }}
            sx={{ height: "max-content" }}
          >
            <DashboardBlock
              title="Доля по времени суток"
              subtitle={`${hoursMetricLabel} · доля объёма выбранного периода`}
              loading={hours.loading}
              error={hours.error}
              hasData={daypartItems.length > 0}
              minHeight={220}
              sx={{ height: "auto" }}
            >
              <DashboardDonut
                items={daypartItems}
                ariaLabel={`Доля по времени суток: ${hoursMetricLabel}`}
              />
            </DashboardBlock>
          </Grid>
        </Grid>
      </Box>
    </Grid>
  );
}
