import { Fragment, useState } from "react";

import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Collapse from "@mui/material/Collapse";
import Grid from "@mui/material/Grid";
import LinearProgress from "@mui/material/LinearProgress";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import dayjs from "dayjs";

import { JacoSurface, uiColors, uiRadii } from "@/design-system/shared/ui";

import {
  changeColor,
  formatChange,
  formatDecimalTrimmed,
  formatInt,
  formatPercent,
  roundPercent,
} from "./dashboardFormat";

const EMPTY_TEXT = "Нет данных за выбранный период";

const cardsGridSx = {
  display: "grid",
  gridTemplateColumns: {
    xs: "1fr",
    sm: "repeat(2, 1fr)",
    lg: "repeat(4, 1fr)",
  },
  gap: 2,
};

const tableContainerSx = {
  border: `1px solid ${uiColors.border}`,
  borderRadius: uiRadii.md,
  overflow: "hidden",
  backgroundColor: uiColors.surface,
};

const tableCardSx = {
  ...tableContainerSx,
  height: "100%",
  display: "flex",
  flexDirection: "column",
};

const tableHeaderSx = {
  px: 2,
  py: 1.25,
  borderBottom: `1px solid ${uiColors.border}`,
  backgroundColor: uiColors.surfaceMuted,
};

const headCellSx = {
  backgroundColor: uiColors.surfaceMuted,
  fontSize: 13,
  fontWeight: 600,
  color: uiColors.textStrong,
  whiteSpace: "nowrap",
  py: 1.25,
};

const bodyCellSx = {
  fontSize: 13,
  color: uiColors.textStrong,
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
  py: 1,
};

function resolveClientTab(item) {
  if (!item) return null;
  const key = String(item.key ?? "")
    .trim()
    .toLowerCase();
  if (key === "accounts" || key === "all") return "accounts";
  if (key === "active" || key === "active_clients") return "active";
  if (key === "new" || key === "new_clients") return "new";
  if (key === "churned" || key === "lost" || key === "gone") return "churned";

  const title = String(item.title ?? "")
    .trim()
    .toLowerCase();
  if (title === "аккаунты") return "accounts";
  if (title === "активные") return "active";
  if (title === "новые") return "new";
  if (title === "ушедшие") return "churned";
  return null;
}

function formatIntOrDash(value) {
  return value === null || value === undefined ? "—" : formatInt(value);
}

function formatPercentOrDash(value) {
  return value === null || value === undefined ? "—" : formatPercent(value);
}

function formatUnitValue(value, unit, share) {
  if (value === null || value === undefined) return "—";
  if (unit === "currency") return `${formatInt(value)} ₽`;
  if (unit === "percent") return `${formatPercent(value)}%`;
  if (unit === "count_share") {
    return share === null || share === undefined
      ? formatInt(value)
      : `${formatInt(value)} (${formatPercent(share)}%)`;
  }
  return formatInt(value);
}

function formatLastOrderValue(key, value) {
  if (value === null || value === undefined) return "—";
  if (key === "avg_check" || key === "delivery_time") {
    return formatInt(value);
  }
  return formatPercent(value);
}

function formatAsOfDate(value) {
  if (!value) return "";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("DD.MM.YYYY") : String(value);
}

function getAccountShare(row) {
  if (row?.share !== null && row?.share !== undefined) {
    return row.share;
  }
  const population = Number(row?.population);
  if (Number.isFinite(population) && population > 0 && row?.accounts != null) {
    return (Number(row.accounts) / population) * 100;
  }
  return null;
}

function computeNiceScale(values, targetTickCount = 5) {
  const nums = values
    .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)))
    .map(Number);
  if (!nums.length) {
    return { min: 0, max: 100, ticks: [0, 50, 100] };
  }

  const rawMin = Math.min(...nums);
  const rawMax = Math.max(...nums);
  let paddedMin;
  let paddedMax;

  if (rawMin === rawMax) {
    const pad = Math.max(Math.abs(rawMax) * 0.15, 10);
    paddedMin = rawMin >= 0 ? Math.max(0, rawMin - pad) : rawMin - pad;
    paddedMax = rawMax + pad;
  } else {
    const span = rawMax - rawMin;
    const pad = span * 0.12;
    paddedMin = rawMin >= 0 ? Math.max(0, rawMin - pad) : rawMin - pad;
    paddedMax = rawMax + pad;
  }

  const range = paddedMax - paddedMin || 1;
  const roughStep = range / Math.max(targetTickCount - 1, 2);
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;
  let niceFactor = 1;
  if (residual > 5) niceFactor = 10;
  else if (residual > 2.5) niceFactor = 5;
  else if (residual > 2) niceFactor = 2.5;
  else if (residual > 1) niceFactor = 2;

  const step = niceFactor * magnitude;
  const min = Math.floor(paddedMin / step) * step;
  const max = Math.ceil(paddedMax / step) * step;

  const ticks = [];
  const safeMax = max === min ? min + step : max;
  for (let val = min; val <= safeMax + step * 0.001; val += step) {
    ticks.push(Math.round(val * 1000) / 1000);
    if (ticks.length >= 10) break;
  }

  return { min, max: safeMax, ticks };
}

function buildSvgPath(points) {
  let d = "";
  let started = false;
  points.forEach((point) => {
    if (point.y === null || point.y === undefined) {
      started = false;
      return;
    }
    d += `${started ? " L" : d ? " M" : "M"}${point.x} ${point.y}`;
    started = true;
  });
  return d;
}

function EmptyTableRow({ colSpan, message = EMPTY_TEXT }) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        align="center"
        sx={{ ...bodyCellSx, py: 3, color: uiColors.text, whiteSpace: "normal" }}
      >
        {message}
      </TableCell>
    </TableRow>
  );
}

function ChangeItem({ label, value, inverted }) {
  const isEmpty = value === null || value === undefined;
  const color = inverted ? invertedChangeColor(value) : changeColor(value);

  return (
    <Box
      component="span"
      sx={{ whiteSpace: "nowrap" }}
    >
      {label}{" "}
      <Box
        component="span"
        sx={{ color, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
      >
        {formatChange(value)}
        {isEmpty ? "" : "%"}
      </Box>
    </Box>
  );
}

function ChangeCell({ value, fontWeight = 600 }) {
  return (
    <TableCell
      align="right"
      sx={{
        ...bodyCellSx,
        color: changeColor(value),
        fontWeight,
      }}
    >
      {formatChange(value)}
    </TableCell>
  );
}

function invertedChangeColor(value) {
  return changeColor(-roundPercent(value));
}

function InvertedChangeCell({ value, fontWeight = 600 }) {
  return (
    <TableCell
      align="right"
      sx={{
        ...bodyCellSx,
        color: invertedChangeColor(value),
        fontWeight,
      }}
    >
      {formatChange(value)}
    </TableCell>
  );
}

function NewClientsDetailPanel({ detailData }) {
  const sources = detailData?.sources ?? [];
  const metrics = detailData?.metrics ?? [];
  const cities = detailData?.cities ?? [];
  const [expandedCities, setExpandedCities] = useState({});

  const toggleCity = (cityKey) => {
    setExpandedCities((prev) => ({
      ...prev,
      [cityKey]: !(prev[cityKey] ?? true),
    }));
  };

  return (
    <Grid
      container
      spacing={2}
    >
      <Grid
        size={{ xs: 12, lg: 5 }}
        sx={{ height: "max-content", display: "flex", flexDirection: "column", gap: 2 }}
      >
        <TableContainer sx={tableContainerSx}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={headCellSx}>Источник</TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  Заказы сайта
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  Доля, %
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  м/м, %
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  г/г, %
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sources.length ? (
                sources.map((row) => (
                  <TableRow
                    key={row.key ?? row.name}
                    hover
                  >
                    <TableCell sx={bodyCellSx}>{row.name}</TableCell>
                    <TableCell
                      align="right"
                      sx={bodyCellSx}
                    >
                      {formatIntOrDash(row.orders)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={bodyCellSx}
                    >
                      {formatPercentOrDash(row.share)}
                    </TableCell>
                    <ChangeCell value={row.mom} />
                    <ChangeCell value={row.yoy} />
                  </TableRow>
                ))
              ) : (
                <EmptyTableRow colSpan={5} />
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <TableContainer sx={tableContainerSx}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={headCellSx}>Показатель</TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  Значение
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  м/м, %
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  г/г, %
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {metrics.length ? (
                metrics.map((row) => (
                  <TableRow
                    key={row.key ?? row.title}
                    hover
                  >
                    <TableCell sx={bodyCellSx}>{row.title}</TableCell>
                    <TableCell
                      align="right"
                      sx={{ ...bodyCellSx, fontWeight: 600 }}
                    >
                      {formatUnitValue(row.value, row.unit, row.share)}
                    </TableCell>
                    <ChangeCell value={row.mom} />
                    <ChangeCell value={row.yoy} />
                  </TableRow>
                ))
              ) : (
                <EmptyTableRow colSpan={4} />
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Grid>

      <Grid
        size={{ xs: 12, lg: 7 }}
        sx={{ height: "max-content" }}
      >
        <TableContainer sx={tableContainerSx}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={headCellSx}>Город / кафе</TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  Заказы
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  Доля, %
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  м/м, %
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  г/г, %
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {cities.length ? (
                cities.map((city) => {
                  const cityKey = city.key ?? city.name;
                  const isExpanded = expandedCities[cityKey] ?? true;
                  const cafes = city.cafes ?? [];

                  return (
                    <Fragment key={cityKey}>
                      <TableRow
                        onClick={() => toggleCity(cityKey)}
                        sx={{
                          backgroundColor: uiColors.primarySoft,
                          cursor: "pointer",
                          "& td": { fontWeight: 700 },
                        }}
                      >
                        <TableCell sx={bodyCellSx}>
                          <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                            {isExpanded ? (
                              <KeyboardArrowDownIcon
                                fontSize="small"
                                sx={{ color: uiColors.textStrong }}
                              />
                            ) : (
                              <KeyboardArrowRightIcon
                                fontSize="small"
                                sx={{ color: uiColors.textStrong }}
                              />
                            )}
                            <span>{city.name}</span>
                          </Box>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={bodyCellSx}
                        >
                          {formatIntOrDash(city.orders)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={bodyCellSx}
                        >
                          {formatPercentOrDash(city.share)}
                        </TableCell>
                        <ChangeCell
                          value={city.mom}
                          fontWeight={700}
                        />
                        <ChangeCell
                          value={city.yoy}
                          fontWeight={700}
                        />
                      </TableRow>

                      {isExpanded
                        ? cafes.map((cafe) => (
                            <TableRow
                              key={cafe.id ?? cafe.key ?? cafe.name}
                              hover
                            >
                              <TableCell sx={{ ...bodyCellSx, pl: 4.5, fontWeight: 400 }}>
                                {cafe.name}
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={bodyCellSx}
                              >
                                {formatIntOrDash(cafe.orders)}
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={bodyCellSx}
                              >
                                {formatPercentOrDash(cafe.share)}
                              </TableCell>
                              <ChangeCell value={cafe.mom} />
                              <ChangeCell value={cafe.yoy} />
                            </TableRow>
                          ))
                        : null}
                    </Fragment>
                  );
                })
              ) : (
                <EmptyTableRow colSpan={5} />
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Grid>
    </Grid>
  );
}

function ActiveClientsDetailPanel({ detailData }) {
  const repeatFunnel = detailData?.repeat_funnel ?? [];
  const repeatTiming = detailData?.repeat_timing ?? [];

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Box sx={tableContainerSx}>
        <Box sx={tableHeaderSx}>
          <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
            Воронка повторных заказов
          </Typography>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={headCellSx}>Заказ</TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  Клиенты
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  От предыдущего, %
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  От активных, %
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  Остановились на предыдущем
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  Медиана между заказами, дней
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  м/м, %
                </TableCell>
                <TableCell
                  align="right"
                  sx={headCellSx}
                >
                  г/г, %
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {repeatFunnel.length ? (
                repeatFunnel.map((row, index) => (
                  <TableRow
                    key={row.order_num ?? row.label ?? index}
                    hover
                  >
                    <TableCell sx={bodyCellSx}>{row.label}</TableCell>
                    <TableCell
                      align="right"
                      sx={bodyCellSx}
                    >
                      {formatIntOrDash(row.clients)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={bodyCellSx}
                    >
                      {formatPercentOrDash(row.from_prev_pct)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={bodyCellSx}
                    >
                      {formatPercentOrDash(row.from_new_pct)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={bodyCellSx}
                    >
                      {formatIntOrDash(row.lost_clients)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={bodyCellSx}
                    >
                      {formatIntOrDash(row.median_days)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ ...bodyCellSx, color: changeColor(row.mom), fontWeight: 600 }}
                    >
                      {formatChange(row.mom)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ ...bodyCellSx, color: changeColor(row.yoy), fontWeight: 600 }}
                    >
                      {formatChange(row.yoy)}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <EmptyTableRow colSpan={8} />
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        <Box sx={tableContainerSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Сроки повторных покупок
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={headCellSx}>Заказ</TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    30 дней
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    60 дней
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    90 дней
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    180 дней
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {repeatTiming.length ? (
                  repeatTiming.map((row, index) => (
                    <TableRow
                      key={row.order_num ?? row.label ?? index}
                      hover
                    >
                      <TableCell sx={bodyCellSx}>{row.label}</TableCell>
                      {[row.d30, row.d60, row.d90, row.d180].map((cell, cellIndex) => (
                        <TableCell
                          key={cellIndex}
                          align="right"
                          sx={bodyCellSx}
                        >
                          {cell && cell.count !== null && cell.count !== undefined ? (
                            <>
                              <Box
                                component="span"
                                sx={{ fontWeight: 700 }}
                              >
                                {formatInt(cell.count)}
                              </Box>
                              {cell.share !== null && cell.share !== undefined ? (
                                <Box
                                  component="span"
                                  sx={{ fontWeight: 400, color: uiColors.text }}
                                >
                                  {` (${formatPercent(cell.share)}%)`}
                                </Box>
                              ) : null}
                            </>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : (
                  <EmptyTableRow colSpan={5} />
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>

        <Typography sx={{ fontSize: 12, color: uiColors.text }}>
          Сроки считаются с даты первого заказа. Процент показывает долю от предыдущего шага за тот же срок.
        </Typography>
      </Box>
    </Box>
  );
}

function AccountsLineChart({ chart }) {
  const points = chart?.points ?? [];
  const currentYear = chart?.current_year ?? "Текущий год";
  const prevYear = chart?.prev_year ?? "Прошлый год";

  if (!points.length) {
    return (
      <Box
        sx={{
          minHeight: 160,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: uiColors.text,
          fontSize: 13,
          px: 2,
          py: 3,
        }}
      >
        {EMPTY_TEXT}
      </Box>
    );
  }

  const width = 460;
  const height = 185;
  const padLeft = 58;
  const padRight = 32;
  const padTop = 24;
  const padBottom = 26;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const allValues = [];
  points.forEach((p) => {
    if (p.current !== null && p.current !== undefined) allValues.push(p.current);
    if (p.prev !== null && p.prev !== undefined) allValues.push(p.prev);
  });
  const { min: minVal, max: maxVal, ticks } = computeNiceScale(allValues, 5);
  const range = maxVal - minVal || 1;

  const getX = (index) =>
    points.length === 1
      ? padLeft + plotWidth / 2
      : padLeft + (index / (points.length - 1)) * plotWidth;
  const getY = (value) =>
    value === null || value === undefined
      ? null
      : padTop + plotHeight - ((Number(value) - minVal) / range) * plotHeight;

  const currentPoints = points.map((p, index) => ({
    x: getX(index),
    y: getY(p.current),
    value: p.current,
  }));
  const prevPoints = points.map((p, index) => ({
    x: getX(index),
    y: getY(p.prev),
    value: p.prev,
  }));

  const currentPath = buildSvgPath(currentPoints);
  const prevPath = buildSvgPath(prevPoints);

  return (
    <Box sx={{ px: 1.5, pt: 1.25, pb: 1.5 }}>
      <Box
        component="svg"
        viewBox={`0 0 ${width} ${height}`}
        sx={{ display: "block", width: "100%", height: "auto", overflow: "visible" }}
        role="img"
        aria-label={`Динамика аккаунтов ${currentYear} и ${prevYear}`}
      >
        {ticks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={uiColors.borderLight}
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                fill={uiColors.text}
                fontSize="10"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatInt(tick)}
              </text>
            </g>
          );
        })}

        {points.map((p, index) => (
          <text
            key={`${p.label}-${index}`}
            x={getX(index)}
            y={height - 6}
            textAnchor="middle"
            fill={uiColors.text}
            fontSize="10.5"
          >
            {p.label}
          </text>
        ))}

        {prevPath ? (
          <path
            d={prevPath}
            fill="none"
            stroke="#666666"
            strokeWidth="1.75"
            strokeDasharray="4 3"
          />
        ) : null}

        {currentPath ? (
          <path
            d={currentPath}
            fill="none"
            stroke={uiColors.primary}
            strokeWidth="2.25"
          />
        ) : null}

        {prevPoints.map((point, index) =>
          point.y !== null ? (
            <g key={`prev-${index}`}>
              <circle
                cx={point.x}
                cy={point.y}
                r="3.25"
                fill={uiColors.surface}
                stroke="#666666"
                strokeWidth="1.5"
              />
              <text
                x={point.x}
                y={point.y - 8}
                textAnchor="middle"
                fill="#666666"
                fontSize="9.5"
                fontWeight="400"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatInt(point.value)}
              </text>
            </g>
          ) : null,
        )}

        {currentPoints.map((point, index) =>
          point.y !== null ? (
            <g key={`current-${index}`}>
              <circle
                cx={point.x}
                cy={point.y}
                r="3.5"
                fill={uiColors.surface}
                stroke={uiColors.primary}
                strokeWidth="2"
              />
              <text
                x={point.x}
                y={point.y - 9}
                textAnchor="middle"
                fill={uiColors.textStrong}
                fontSize="10"
                fontWeight="700"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatInt(point.value)}
              </text>
            </g>
          ) : null,
        )}
      </Box>

      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: 3,
          mt: 0.75,
        }}
      >
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
          <Box
            component="span"
            sx={{
              display: "inline-block",
              width: 20,
              height: 0,
              borderTop: `2.5px solid ${uiColors.primary}`,
            }}
          />
          <Typography sx={{ fontSize: 12, fontWeight: 600, color: uiColors.textStrong }}>
            {currentYear}
          </Typography>
        </Box>
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
          <Box
            component="span"
            sx={{
              display: "inline-block",
              width: 20,
              height: 0,
              borderTop: "2px dashed #666666",
            }}
          />
          <Typography sx={{ fontSize: 12, fontWeight: 500, color: "#666666" }}>
            {prevYear}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}

function AccountsDetailPanel({ detailData }) {
  const newVsActive = detailData?.new_vs_active ?? [];
  const cities = detailData?.cities ?? [];
  const [expandedCities, setExpandedCities] = useState({});

  const toggleCity = (cityKey) => {
    setExpandedCities((prev) => ({
      ...prev,
      [cityKey]: !(prev[cityKey] ?? true),
    }));
  };

  return (
    <Grid
      container
      spacing={2}
    >
      <Grid
        size={{ xs: 12, lg: 5 }}
        sx={{ height: "max-content", display: "flex", flexDirection: "column", gap: 2 }}
      >
        <Box sx={tableContainerSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Аккаунты
            </Typography>
          </Box>
          <AccountsLineChart chart={detailData?.chart} />
        </Box>

        <Box sx={tableContainerSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Новые и активные аккаунты
            </Typography>
            <Typography sx={{ fontSize: 12, color: uiColors.text }}>
              Учитываются заказы, связанные с аккаунтами. «Новые» — первые заказы, «Активные» — все остальные.
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={headCellSx}>Показатель</TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Новые
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Активные
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {newVsActive.length ? (
                  newVsActive.map((row) => (
                    <TableRow
                      key={row.key ?? row.title}
                      hover
                    >
                      <TableCell sx={bodyCellSx}>{row.title}</TableCell>
                      <TableCell
                        align="right"
                        sx={bodyCellSx}
                      >
                        {formatUnitValue(row.new, row.unit)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ ...bodyCellSx, fontWeight: 600 }}
                      >
                        {formatUnitValue(row.active, row.unit)}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <EmptyTableRow colSpan={3} />
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      </Grid>

      <Grid
        size={{ xs: 12, lg: 7 }}
        sx={{ height: "max-content" }}
      >
        <Box sx={tableContainerSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Города и кафе
            </Typography>
            <Typography sx={{ fontSize: 12, color: uiColors.text }}>
              По месту первого заказа
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={headCellSx}>Город / кафе</TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Аккаунты
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Доля, %
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Изменение
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    м/м, %
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    г/г, %
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {cities.length ? (
                  cities.map((city) => {
                    const cityKey = city.key ?? city.name;
                    const isExpanded = expandedCities[cityKey] ?? true;
                    const cityShare = getAccountShare(city);
                    const cafes = city.cafes ?? [];

                    return (
                      <Fragment key={cityKey}>
                        <TableRow
                          onClick={() => toggleCity(cityKey)}
                          sx={{
                            backgroundColor: uiColors.primarySoft,
                            cursor: "pointer",
                            "& td": { fontWeight: 700 },
                          }}
                        >
                          <TableCell sx={bodyCellSx}>
                            <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                              {isExpanded ? (
                                <KeyboardArrowDownIcon
                                  fontSize="small"
                                  sx={{ color: uiColors.textStrong }}
                                />
                              ) : (
                                <KeyboardArrowRightIcon
                                  fontSize="small"
                                  sx={{ color: uiColors.textStrong }}
                                />
                              )}
                              <span>{city.name}</span>
                            </Box>
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={bodyCellSx}
                          >
                            {formatIntOrDash(city.accounts)}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={bodyCellSx}
                          >
                            {cityShare === null ? "—" : formatPercent(cityShare)}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={bodyCellSx}
                          >
                            {formatChange(city.change)}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={bodyCellSx}
                          >
                            {formatDecimalTrimmed(city.mom, 1)}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ ...bodyCellSx, color: changeColor(city.yoy), fontWeight: 700 }}
                          >
                            {formatChange(city.yoy)}
                          </TableCell>
                        </TableRow>

                        {isExpanded
                          ? cafes.map((cafe) => {
                              const cafeShare = getAccountShare(cafe);

                              return (
                                <TableRow
                                  key={cafe.id ?? cafe.key ?? cafe.name}
                                  hover
                                >
                                  <TableCell sx={{ ...bodyCellSx, pl: 4.5, fontWeight: 400 }}>
                                    {cafe.name}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    sx={bodyCellSx}
                                  >
                                    {formatIntOrDash(cafe.accounts)}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    sx={bodyCellSx}
                                  >
                                    {cafeShare === null ? "—" : formatPercent(cafeShare)}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    sx={bodyCellSx}
                                  >
                                    {formatChange(cafe.change)}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    sx={bodyCellSx}
                                  >
                                    {formatDecimalTrimmed(cafe.mom, 1)}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    sx={{
                                      ...bodyCellSx,
                                      color: changeColor(cafe.yoy),
                                      fontWeight: 600,
                                    }}
                                  >
                                    {formatChange(cafe.yoy)}
                                  </TableCell>
                                </TableRow>
                              );
                            })
                          : null}
                      </Fragment>
                    );
                  })
                ) : (
                  <EmptyTableRow colSpan={6} />
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Box sx={{ px: 2, py: 1.25, borderTop: `1px solid ${uiColors.borderLight}` }}>
            <Typography sx={{ fontSize: 12, color: uiColors.text }}>
              Для города — доля от населения города, для кафе — от населения района
            </Typography>
          </Box>
        </Box>
      </Grid>
    </Grid>
  );
}

function ChurnedDynamicsChart({ dynamics }) {
  const points = dynamics ?? [];

  if (!points.length) {
    return (
      <Box
        sx={{
          minHeight: 160,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: uiColors.text,
          fontSize: 13,
          px: 2,
          py: 3,
        }}
      >
        {EMPTY_TEXT}
      </Box>
    );
  }

  const width = 460;
  const height = 185;
  const padLeft = 46;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 26;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const allValues = [];
  points.forEach((p) => {
    if (p.churned !== null && p.churned !== undefined) allValues.push(p.churned);
    if (p.reactivated !== null && p.reactivated !== undefined) allValues.push(p.reactivated);
  });
  const { min: minVal, max: maxVal, ticks } = computeNiceScale(allValues, 4);
  const range = maxVal - minVal || 1;

  const getX = (index) =>
    points.length === 1
      ? padLeft + plotWidth / 2
      : padLeft + (index / (points.length - 1)) * plotWidth;
  const getY = (value) =>
    value === null || value === undefined
      ? null
      : padTop + plotHeight - ((Number(value) - minVal) / range) * plotHeight;

  const gonePoints = points.map((p, index) => ({
    x: getX(index),
    y: getY(p.churned),
    value: p.churned,
  }));
  const reactivatedPoints = points.map((p, index) => ({
    x: getX(index),
    y: getY(p.reactivated),
    value: p.reactivated,
  }));

  const gonePath = buildSvgPath(gonePoints);
  const reactivatedPath = buildSvgPath(reactivatedPoints);

  return (
    <Box sx={{ px: 2, pt: 1.5, pb: 1.5 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 2.5,
          mb: 1,
        }}
      >
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
          <Box
            component="span"
            sx={{
              display: "inline-block",
              width: 8,
              height: 8,
              borderRadius: "50%",
              backgroundColor: uiColors.primary,
            }}
          />
          <Typography sx={{ fontSize: 12, fontWeight: 600, color: uiColors.textStrong }}>
            Ушли
          </Typography>
        </Box>
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
          <Box
            component="span"
            sx={{
              display: "inline-block",
              width: 18,
              height: 0,
              borderTop: "2px dashed #666666",
            }}
          />
          <Typography sx={{ fontSize: 12, fontWeight: 500, color: "#666666" }}>
            Реактивированы
          </Typography>
        </Box>
      </Box>

      <Box
        component="svg"
        viewBox={`0 0 ${width} ${height}`}
        sx={{ display: "block", width: "100%", height: "auto", overflow: "visible" }}
        role="img"
        aria-label="Динамика оттока и реактиваций"
      >
        {ticks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={uiColors.borderLight}
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                fill={uiColors.text}
                fontSize="10"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatInt(tick)}
              </text>
            </g>
          );
        })}

        {points.map((p, index) => (
          <text
            key={`${p.label}-${index}`}
            x={getX(index)}
            y={height - 6}
            textAnchor="middle"
            fill={uiColors.text}
            fontSize="10.5"
          >
            {p.label}
          </text>
        ))}

        {reactivatedPath ? (
          <path
            d={reactivatedPath}
            fill="none"
            stroke="#666666"
            strokeWidth="1.75"
            strokeDasharray="4 3"
          />
        ) : null}

        {gonePath ? (
          <path
            d={gonePath}
            fill="none"
            stroke={uiColors.primary}
            strokeWidth="2.25"
          />
        ) : null}

        {reactivatedPoints.map((point, index) =>
          point.y !== null ? (
            <g key={`reactivated-${index}`}>
              <circle
                cx={point.x}
                cy={point.y}
                r="3.25"
                fill="#666666"
              />
              <text
                x={point.x}
                y={point.y + 14}
                textAnchor="middle"
                fill="#666666"
                fontSize="9.5"
                fontWeight="400"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatInt(point.value)}
              </text>
            </g>
          ) : null,
        )}

        {gonePoints.map((point, index) =>
          point.y !== null ? (
            <g key={`gone-${index}`}>
              <circle
                cx={point.x}
                cy={point.y}
                r="3.5"
                fill={uiColors.primary}
              />
              <text
                x={point.x}
                y={point.y - 8}
                textAnchor="middle"
                fill={uiColors.textStrong}
                fontSize="10"
                fontWeight="700"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatInt(point.value)}
              </text>
            </g>
          ) : null,
        )}
      </Box>
    </Box>
  );
}

function getMaxChurnPct(rows) {
  let max = -Infinity;
  rows.forEach((row) => {
    const val = Number(row?.churn_pct);
    if (Number.isFinite(val) && val > max) {
      max = val;
    }
  });
  return max > 0 ? max : null;
}

function expandChurnRows(rows) {
  return (rows ?? []).flatMap((row) =>
    Array.isArray(row.breakdown) && row.breakdown.length ? row.breakdown : [row],
  );
}

function ChurnedClientsDetailPanel({ detailData }) {
  const asOfDateLabel = formatAsOfDate(detailData?.as_of_date);
  const inactiveAccounts = detailData?.inactive_accounts ?? [];
  const dynamics = detailData?.dynamics ?? [];
  const byOrderNumber = expandChurnRows(detailData?.by_order_number);
  const byOrderSummary = detailData?.by_order_summary ?? null;
  const cities = detailData?.cities ?? [];
  const lastOrderProfile = detailData?.last_order_profile ?? [];
  const byDiscount = expandChurnRows(detailData?.by_discount);

  const maxOrderChurnPct = getMaxChurnPct(byOrderNumber);
  const maxDiscountChurnPct = getMaxChurnPct(byDiscount);

  const [expandedCities, setExpandedCities] = useState({});

  const toggleCity = (cityKey, defaultExpanded) => {
    setExpandedCities((prev) => ({
      ...prev,
      [cityKey]: !(prev[cityKey] ?? defaultExpanded),
    }));
  };

  return (
    <Grid
      container
      spacing={2}
    >
      <Grid size={{ xs: 12, lg: 6 }}>
        <Box sx={tableCardSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Аккаунты без заказов
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={headCellSx}>Период</TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Аккаунты
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Доля, %
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    м/м, %
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    г/г, %
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {inactiveAccounts.length ? (
                  inactiveAccounts.map((row) => (
                    <TableRow
                      key={row.key ?? row.label}
                      hover
                    >
                      <TableCell sx={bodyCellSx}>{row.label}</TableCell>
                      <TableCell
                        align="right"
                        sx={bodyCellSx}
                      >
                        {formatIntOrDash(row.accounts)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={bodyCellSx}
                      >
                        {formatPercentOrDash(row.share)}
                      </TableCell>
                      <InvertedChangeCell value={row.mom} />
                      <InvertedChangeCell value={row.yoy} />
                    </TableRow>
                  ))
                ) : (
                  <EmptyTableRow colSpan={5} />
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Box sx={{ px: 2, py: 1.25, borderTop: `1px solid ${uiColors.borderLight}`, mt: "auto" }}>
            <Typography sx={{ fontSize: 12, color: uiColors.text }}>
              {asOfDateLabel
                ? `Доля от всех аккаунтов на ${asOfDateLabel}. Группа риска в число ушедших не входит.`
                : "Доля от всех аккаунтов. Группа риска в число ушедших не входит."}
            </Typography>
          </Box>
        </Box>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <Box sx={tableCardSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Динамика оттока и реактиваций
            </Typography>
          </Box>
          <ChurnedDynamicsChart dynamics={dynamics} />
          <Box sx={{ px: 2, py: 1.25, borderTop: `1px solid ${uiColors.borderLight}`, mt: "auto" }}>
            <Typography sx={{ fontSize: 12, color: uiColors.text }}>
              Уход фиксируется на 90-й день без заказа, возврат — при следующей покупке.
            </Typography>
          </Box>
        </Box>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <Box sx={tableCardSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              После какого заказа уходят
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={headCellSx}>Заказ по счёту</TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Клиенты
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Ушли
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Отток, %
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {byOrderNumber.length ? (
                  byOrderNumber.map((row) => {
                    const isMax =
                      maxOrderChurnPct !== null && Number(row.churn_pct) === maxOrderChurnPct;

                    return (
                      <TableRow
                        key={row.key ?? row.label}
                        hover
                      >
                        <TableCell sx={bodyCellSx}>{row.label}</TableCell>
                        <TableCell
                          align="right"
                          sx={bodyCellSx}
                        >
                          {formatIntOrDash(row.clients)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={bodyCellSx}
                        >
                          {formatIntOrDash(row.churned)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            ...bodyCellSx,
                            ...(isMax ? { color: uiColors.danger, fontWeight: 700 } : null),
                          }}
                        >
                          {formatPercentOrDash(row.churn_pct)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <EmptyTableRow colSpan={4} />
                )}
              </TableBody>
            </Table>
          </TableContainer>
          {byOrderSummary &&
          byOrderSummary.churned !== null &&
          byOrderSummary.churned !== undefined &&
          byOrderSummary.total !== null &&
          byOrderSummary.total !== undefined ? (
            <Box
              sx={{ px: 2, py: 1.25, borderTop: `1px solid ${uiColors.borderLight}`, mt: "auto" }}
            >
              <Typography sx={{ fontSize: 12, color: uiColors.text }}>
                {`${formatInt(byOrderSummary.churned)} из ${formatInt(byOrderSummary.total)} клиентов не вернулись за ${formatInt(byOrderSummary.days ?? 90)} дней.`}
              </Typography>
            </Box>
          ) : null}
        </Box>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <Box sx={tableCardSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Города и кафе
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={headCellSx}>Город / кафе</TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Ушедшие
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Доля, %
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    м/м, %
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    г/г, %
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {cities.length ? (
                  cities.map((city, index) => {
                    const cityKey = city.key ?? city.name;
                    const defaultExpanded = index === 0;
                    const isExpanded = expandedCities[cityKey] ?? defaultExpanded;
                    const cafes = city.cafes ?? [];

                    return (
                      <Fragment key={cityKey}>
                        <TableRow
                          onClick={() => toggleCity(cityKey, defaultExpanded)}
                          sx={{
                            backgroundColor: uiColors.primarySoft,
                            cursor: "pointer",
                            "& td": { fontWeight: 700 },
                          }}
                        >
                          <TableCell sx={bodyCellSx}>
                            <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                              {isExpanded ? (
                                <KeyboardArrowDownIcon
                                  fontSize="small"
                                  sx={{ color: uiColors.textStrong }}
                                />
                              ) : (
                                <KeyboardArrowRightIcon
                                  fontSize="small"
                                  sx={{ color: uiColors.textStrong }}
                                />
                              )}
                              <span>{city.name}</span>
                            </Box>
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={bodyCellSx}
                          >
                            {formatIntOrDash(city.churned)}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={bodyCellSx}
                          >
                            {formatPercentOrDash(city.share)}
                          </TableCell>
                          <InvertedChangeCell
                            value={city.mom}
                            fontWeight={700}
                          />
                          <InvertedChangeCell
                            value={city.yoy}
                            fontWeight={700}
                          />
                        </TableRow>

                        {isExpanded
                          ? cafes.map((cafe) => (
                              <TableRow
                                key={cafe.id ?? cafe.key ?? cafe.name}
                                hover
                              >
                                <TableCell sx={{ ...bodyCellSx, pl: 4.5, fontWeight: 400 }}>
                                  {cafe.name}
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={bodyCellSx}
                                >
                                  {formatIntOrDash(cafe.churned)}
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={bodyCellSx}
                                >
                                  {formatPercentOrDash(cafe.share)}
                                </TableCell>
                                <InvertedChangeCell value={cafe.mom} />
                                <InvertedChangeCell value={cafe.yoy} />
                              </TableRow>
                            ))
                          : null}
                      </Fragment>
                    );
                  })
                ) : (
                  <EmptyTableRow colSpan={5} />
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Box sx={{ px: 2, py: 1.25, borderTop: `1px solid ${uiColors.borderLight}`, mt: "auto" }}>
            <Typography sx={{ fontSize: 12, color: uiColors.text }}>
              {asOfDateLabel ? `На ${asOfDateLabel} · ` : ""}
              {detailData?.geography_basis === "last_order"
                ? "Доля ушедших среди клиентов точки последнего заказа."
                : "Доля ушедших среди клиентов кафе первого заказа."}
            </Typography>
          </Box>
        </Box>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <Box sx={tableCardSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Характеристики последнего заказа
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={headCellSx}>Показатель</TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Ушли
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Вернулись
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {lastOrderProfile.length ? (
                  lastOrderProfile.map((row) => (
                    <TableRow
                      key={row.key ?? row.title}
                      hover
                    >
                      <TableCell sx={bodyCellSx}>{row.title}</TableCell>
                      <TableCell
                        align="right"
                        sx={bodyCellSx}
                      >
                        {formatLastOrderValue(row.key, row.churned)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ ...bodyCellSx, fontWeight: 600 }}
                      >
                        {formatLastOrderValue(row.key, row.returned)}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <EmptyTableRow colSpan={3} />
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Box sx={{ px: 2, py: 1.25, borderTop: `1px solid ${uiColors.borderLight}`, mt: "auto" }}>
            <Typography sx={{ fontSize: 12, color: uiColors.text }}>
              Сравниваем заказы за последние 180 дней перед перерывом от 90 дней у клиентов,
              которые вернулись, и тех, кто пока не вернулся.
            </Typography>
          </Box>
        </Box>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <Box sx={tableCardSx}>
          <Box sx={tableHeaderSx}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: uiColors.textStrong }}>
              Зависимость от скидок
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={headCellSx}>Скидка в заказе</TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Клиенты
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Ушли
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={headCellSx}
                  >
                    Отток, %
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {byDiscount.length ? (
                  byDiscount.map((row) => {
                    const isMax =
                      maxDiscountChurnPct !== null && Number(row.churn_pct) === maxDiscountChurnPct;

                    return (
                      <TableRow
                        key={row.key ?? row.label}
                        hover
                      >
                        <TableCell sx={bodyCellSx}>{row.label}</TableCell>
                        <TableCell
                          align="right"
                          sx={bodyCellSx}
                        >
                          {formatIntOrDash(row.clients)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={bodyCellSx}
                        >
                          {formatIntOrDash(row.churned)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            ...bodyCellSx,
                            ...(isMax ? { color: uiColors.danger, fontWeight: 700 } : null),
                          }}
                        >
                          {formatPercentOrDash(row.churn_pct)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <EmptyTableRow colSpan={4} />
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Box sx={{ px: 2, py: 1.25, borderTop: `1px solid ${uiColors.borderLight}`, mt: "auto" }}>
            <Typography sx={{ fontSize: 12, color: uiColors.text }}>
              Скидка с учётом акций и промокодов.
            </Typography>
          </Box>
        </Box>
      </Grid>
    </Grid>
  );
}

/** Блок «Клиенты»: 4 карточки (Аккаунты, Активные, Новые, Ушедшие). */
export default function DashboardClientsBlock({
  data,
  loading = false,
  error = "",
  selectedTab = null,
  onSelectTab,
  detail = null,
}) {
  const items = data?.clients ?? [];
  const hasData = items.length > 0;
  const selectedItem = selectedTab
    ? (items.find((item) => resolveClientTab(item) === selectedTab) ?? null)
    : null;

  const renderDetailContent = () => {
    if (!selectedTab) return null;

    if (detail?.loading && !detail?.data) {
      return (
        <Skeleton
          variant="rounded"
          height={240}
        />
      );
    }

    if (detail?.error && !detail?.data) {
      return (
        <Box
          sx={{
            border: `1px solid ${uiColors.border}`,
            borderRadius: uiRadii.md,
            p: 3,
            textAlign: "center",
            color: uiColors.text,
            fontSize: 14,
          }}
        >
          {detail.error}
        </Box>
      );
    }

    if (!detail?.data) {
      return (
        <Box
          sx={{
            border: `1px solid ${uiColors.border}`,
            borderRadius: uiRadii.md,
            p: 3,
            textAlign: "center",
            color: uiColors.text,
            fontSize: 14,
          }}
        >
          {EMPTY_TEXT}
        </Box>
      );
    }

    let panel = null;
    if (selectedTab === "accounts") {
      panel = <AccountsDetailPanel detailData={detail.data} />;
    } else if (selectedTab === "new") {
      panel = <NewClientsDetailPanel detailData={detail.data} />;
    } else if (selectedTab === "active") {
      panel = <ActiveClientsDetailPanel detailData={detail.data} />;
    } else if (selectedTab === "churned") {
      panel = <ChurnedClientsDetailPanel detailData={detail.data} />;
    } else {
      panel = (
        <Box
          sx={{
            border: `1px solid ${uiColors.border}`,
            borderRadius: uiRadii.md,
            p: 3,
            textAlign: "center",
            color: uiColors.text,
            fontSize: 14,
          }}
        >
          {selectedItem
            ? `Детализация для вкладки «${selectedItem.title}» в разработке`
            : EMPTY_TEXT}
        </Box>
      );
    }

    return (
      <Box
        sx={{
          opacity: detail.loading ? 0.55 : 1,
          transition: "opacity 0.2s",
        }}
      >
        {panel}
      </Box>
    );
  };

  return (
    <JacoSurface
      sx={{
        position: "relative",
        overflow: "hidden",
        boxSizing: "border-box",
        p: { xs: 2, md: 2.5 },
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      {loading && hasData ? (
        <LinearProgress
          sx={{ position: "absolute", top: 0, left: 0, right: 0, height: 3 }}
          color="error"
        />
      ) : null}

      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
        <Box
          sx={{
            width: 4,
            height: 20,
            borderRadius: 2,
            backgroundColor: uiColors.primary,
            flexShrink: 0,
          }}
        />
        <Typography
          component="h2"
          sx={{ fontSize: 18, lineHeight: 1.3, fontWeight: 700, color: uiColors.textStrong }}
        >
          Клиенты
        </Typography>
      </Box>

      {!hasData && loading ? (
        <Box sx={cardsGridSx}>
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton
              key={index}
              variant="rounded"
              height={148}
            />
          ))}
        </Box>
      ) : null}

      {!hasData && !loading ? (
        <Box
          sx={{
            minHeight: 120,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: uiColors.text,
            fontSize: 14,
            textAlign: "center",
          }}
        >
          {error || EMPTY_TEXT}
        </Box>
      ) : null}

      {hasData ? (
        <>
          <Box
            sx={{
              ...cardsGridSx,
              opacity: loading ? 0.55 : 1,
              transition: "opacity 0.2s",
            }}
            role="group"
            aria-label="Клиенты"
          >
            {items.map((item) => {
              const tabKey = resolveClientTab(item);
              const isSelected = Boolean(tabKey && tabKey === selectedTab);
              const shareWidth = Math.min(Math.max(Number(item.share) || 0, 0), 100);

              return (
                <ButtonBase
                  key={item.key}
                  onClick={() => tabKey && onSelectTab?.(tabKey)}
                  aria-pressed={isSelected}
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "stretch",
                    justifyContent: "flex-start",
                    gap: 1.25,
                    p: 2,
                    textAlign: "left",
                    borderRadius: uiRadii.lg,
                    border: `2px solid ${isSelected ? uiColors.primary : uiColors.border}`,
                    backgroundColor: isSelected ? uiColors.primarySoft : uiColors.surface,
                    transition: "border-color 0.15s, background-color 0.15s",
                    "&:hover": {
                      borderColor: isSelected ? uiColors.primary : uiColors.textSubtle,
                    },
                    "&.Mui-focusVisible": {
                      outline: `3px solid ${uiColors.primarySoft}`,
                      outlineOffset: 2,
                    },
                  }}
                >
                  <Typography
                    component="div"
                    sx={{ fontSize: 15, fontWeight: 600, color: uiColors.textStrong }}
                  >
                    {item.title}
                  </Typography>

                  <Typography
                    component="div"
                    sx={{
                      fontSize: 28,
                      lineHeight: 1.1,
                      fontWeight: 700,
                      color: uiColors.primary,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {item.fact === null || item.fact === undefined ? "—" : formatInt(item.fact)}
                  </Typography>

                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Box
                      sx={{
                        flex: 1,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: uiColors.surfaceMuted,
                        overflow: "hidden",
                      }}
                    >
                      <Box
                        sx={{
                          height: "100%",
                          width: `${shareWidth}%`,
                          borderRadius: 4,
                          backgroundColor: uiColors.primary,
                        }}
                      />
                    </Box>
                    <Typography
                      component="div"
                      sx={{
                        minWidth: 40,
                        textAlign: "right",
                        fontSize: 13,
                        fontWeight: 600,
                        color: uiColors.primary,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {item.share === null || item.share === undefined
                        ? "—"
                        : `${formatPercent(item.share)}%`}
                    </Typography>
                  </Box>

                  <Box
                    sx={{
                      mt: "auto",
                      pt: 1,
                      borderTop: `1px solid ${uiColors.borderLight}`,
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 1.5,
                      fontSize: 13,
                      color: uiColors.text,
                    }}
                  >
                    <ChangeItem
                      label="м/м"
                      value={item.mom}
                      inverted={tabKey === "churned"}
                    />
                    <ChangeItem
                      label="г/г"
                      value={item.yoy}
                      inverted={tabKey === "churned"}
                    />
                  </Box>
                </ButtonBase>
              );
            })}
          </Box>

          <Collapse
            in={Boolean(selectedTab)}
            unmountOnExit
            sx={{ mt: 0.5 }}
          >
            {renderDetailContent()}
          </Collapse>
        </>
      ) : null}
    </JacoSurface>
  );
}
