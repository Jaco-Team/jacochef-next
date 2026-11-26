"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Box,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

const labels = {
  incomplete: "Сбор с ошибками",
  ambiguous: "Неоднозначный товар",
  unverified: "Идентификатор не подтверждён",
  not_observed: "Товар не найден",
  unavailable: "Цена недоступна",
};

function observation(run) {
  if (run.observation_status !== "available")
    return { ...run, reason: labels[run.observation_status] || "Нет данных" };
  const item = run.item || {};
  const finalPrice = Number(item.final_price);
  const regularPrice = Number(item.price);
  const price = finalPrice > 0 ? finalPrice : regularPrice;
  if (item.currency !== "RUB" || !Number.isFinite(price) || price <= 0)
    return { ...run, reason: labels.unavailable };
  return { ...run, value: price };
}

function HistoryChart({ runs }) {
  const container = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let root;
    setFailed(false);
    async function draw() {
      try {
        const [am5, xy, locale] = await Promise.all([
          import("@amcharts/amcharts5"),
          import("@amcharts/amcharts5/xy"),
          import("@amcharts/amcharts5/locales/ru_RU"),
        ]);
        if (cancelled || !container.current) return;
        root = am5.Root.new(container.current);
        root.locale = locale.default;
        const chart = root.container.children.push(
          xy.XYChart.new(root, {
            panX: true,
            panY: false,
            wheelX: "panX",
            wheelY: "zoomX",
            pinchZoomX: true,
            paddingLeft: 0,
          }),
        );
        const xAxis = chart.xAxes.push(
          xy.DateAxis.new(root, {
            baseInterval: { timeUnit: "second", count: 1 },
            renderer: xy.AxisRendererX.new(root, { minGridDistance: 70 }),
          }),
        );
        const yAxis = chart.yAxes.push(
          xy.ValueAxis.new(root, {
            renderer: xy.AxisRendererY.new(root, {}),
            extraTooltipPrecision: 2,
          }),
        );
        const series = chart.series.push(
          xy.LineSeries.new(root, {
            xAxis,
            yAxis,
            valueXField: "date",
            valueYField: "value",
            connect: false,
            tooltip: am5.Tooltip.new(root, {
              labelText: "{valueX.formatDate('dd.MM.yyyy HH:mm')}\n{valueY.formatNumber('#.##')} ₽",
            }),
          }),
        );
        series.bullets.push(() =>
          am5.Bullet.new(root, {
            sprite: am5.Circle.new(root, { radius: 4, fill: series.get("stroke") }),
          }),
        );
        series.data.setAll(
          runs
            .map((run) => ({ date: dayjs(run.finished_at).valueOf(), value: run.value }))
            .filter((run) => Number.isFinite(run.date)),
        );
        chart.set("cursor", xy.XYCursor.new(root, {}));
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    draw();
    return () => {
      cancelled = true;
      root?.dispose();
    };
  }, [runs]);
  return failed ? (
    <Typography color="error">
      Не удалось загрузить график. Значения доступны в таблице ниже.
    </Typography>
  ) : (
    <Box
      ref={container}
      role="img"
      aria-label="График истории цен"
      sx={{ width: "100%", height: 250 }}
    />
  );
}

export default function CompetitorPriceHistory({ api, offer, preloadedHistory = null }) {
  const [state, setState] = useState({
    loading: !preloadedHistory,
    data: preloadedHistory,
    error: null,
  });
  useEffect(() => {
    let active = true;
    if (preloadedHistory) {
      setState({ loading: false, data: preloadedHistory, error: null });
      return () => {
        active = false;
      };
    }
    setState({ loading: true, data: null, error: null });
    api("get_parse_history", {
      source_code: offer.source_code,
      source_item_id: offer.source_item_id,
    })
      .then((res) => {
        if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось загрузить историю");
        if (active) setState({ loading: false, data: res, error: null });
      })
      .catch((error) => {
        if (active) setState({ loading: false, data: null, error: error.message });
      });
    return () => {
      active = false;
    };
  }, [api, offer.source_code, offer.source_item_id, preloadedHistory]);
  const runs = useMemo(() => (state.data?.runs || []).map(observation).reverse(), [state.data]);
  const points = runs.filter((run) => run.value != null);
  return (
    <Box sx={{ mt: 3 }}>
      <Typography variant="subtitle1">
        История цен: {offer.source} — {offer.name}
      </Typography>
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mb: 1 }}
      >
        Показана вся доступная история независимо от фильтра даты. Архив может содержать пропуски и
        не включает старые запуски до его включения. Показаны только проверенные данные полных
        сборов в рублях.{state.data?.truncated ? " Показаны последние 100 запусков." : ""}
      </Typography>
      {state.loading ? (
        <CircularProgress
          size={24}
          aria-label="Загрузка истории"
        />
      ) : state.error ? (
        <Typography color="error">{state.error}</Typography>
      ) : runs.length === 0 ? (
        <Typography>Для этого источника ещё нет сохранённых запусков.</Typography>
      ) : (
        <>
          {points.length > 0 ? (
            <HistoryChart runs={runs} />
          ) : (
            <Typography>Нет проверенных цен для графика.</Typography>
          )}
          <TableContainer sx={{ maxHeight: 240, mt: 1 }}>
            <Table
              size="small"
              stickyHeader
              aria-label="История цены товара"
            >
              <TableHead>
                <TableRow>
                  <TableCell>Время сбора</TableCell>
                  <TableCell align="right">Цена, ₽</TableCell>
                  <TableCell>Состояние</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {[...runs].reverse().map((run) => (
                  <TableRow key={run.id}>
                    <TableCell>
                      {dayjs(run.finished_at).isValid()
                        ? dayjs(run.finished_at).format("DD.MM.YYYY HH:mm")
                        : run.finished_at}
                    </TableCell>
                    <TableCell align="right">{run.value ?? "—"}</TableCell>
                    <TableCell>{run.reason || "Доступно"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}
    </Box>
  );
}
