"use client";

import { useEffect, useRef, useState } from "react";
import {
  Box,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableFooter,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  JacoAlert,
  JacoButton,
  JacoModal,
  JacoSelect,
  JacoSurface,
} from "@/design-system/shared/ui";
import { uiColors } from "@/design-system/shared/tokens";
import { CP_SPACE } from "../layout";
import SectionCard from "./SectionCard";
import ManagerOrderEvidence from "./ManagerOrderEvidence";
import MetricLabel from "./MetricLabel";
import {
  contestCalculatedPeriod,
  contestEmployeeName,
  formatContestDate,
  formatContestDuration,
  formatContestNumber,
  formatContestWorkload,
  getContestMetrics,
} from "../contest/model";
import {
  ContestStatus,
  ContestReasonList,
  ContestEmployeeIssues,
  contestWarningItems,
  contestIndividualReason,
  contestResultStatus,
  contestUpdatedAt,
  contestDateTime,
  contestPeriodLabel,
} from "../contest/ContestMeta";
import {
  contestEventSourceName,
  hasQualityCoverageWarning,
  qualityAdmissionLabel,
  qualityCommonWarnings,
  qualityPersonalIssues,
  qualityReason,
} from "../contest/qualityPresentation";
import {
  MANAGER_METRIC_HELP,
  managerMeasurementStatus,
  NO_KITCHEN_HELP,
  managerReason,
} from "../contest/managerPresentation";
import {
  courierPendingReason,
  courierPersonalIssues,
  courierReason,
  courierScopedWarnings,
} from "../contest/courierPresentation";

const COOK_FIELDS = [
  ["stage1_sec", "Этап 1"],
  ["stage2_sec", "Этап 2"],
  ["pizza3_sec", "Пицца, этап 3"],
  ["mentor1_sec", "Наставник, этап 1"],
  ["mentor2_sec", "Наставник, этап 2"],
  ["mentor_pizza3_sec", "Наставник, пицца"],
];
const sourceName = contestEventSourceName;
const metricValue = (value, format, key) =>
  key === "workload_min_per_hour"
    ? formatContestWorkload(value)
    : format === "duration"
      ? formatContestDuration(value)
      : formatContestNumber(value, format === "integer" ? 0 : 2);
const rowsOf = (value) => (Array.isArray(value) ? value : []);
const matchesDate = (row, date) => !date || (row.event_date ?? row.date) === date;
const hourLabel = (hour) => `${String(hour).padStart(2, "0")}:00`;

function KitchenDays({ days, summary, applied, selectedDay, calculatedPeriod }) {
  const hours = [
    ...new Set(
      days.flatMap((day) =>
        rowsOf(day.hours)
          .filter(
            (row) =>
              row.work_hour != null &&
              Number.isInteger(Number(row.work_hour)) &&
              Number(row.work_hour) >= 0 &&
              Number(row.work_hour) < 24,
          )
          .map((row) => Number(row.work_hour)),
      ),
    ),
  ].sort((a, b) => a - b);
  const totals = summary.metrics || {};
  const hourLoad = (row) => {
    if (!row) return null;
    const values = COOK_FIELDS.map(([key]) => row[key]);
    return values.some(
      (value) =>
        !(typeof value === "number" || (typeof value === "string" && value.trim() !== "")) ||
        !Number.isFinite(Number(value)) ||
        Number(value) < 0,
    )
      ? null
      : values.reduce((sum, value) => sum + Number(value), 0);
  };
  return (
    <Stack spacing={CP_SPACE.related}>
      <Typography
        variant="subtitle1"
        component="h3"
      >
        Нагрузка по дням и часам
      </Typography>
      <TableContainer>
        <Table
          size="small"
          aria-label="Нагрузка по дням и часам"
          sx={{ minWidth: Math.max(650, hours.length * 90 + 420) }}
        >
          <TableHead>
            <TableRow>
              <TableCell>Дата</TableCell>
              {hours.map((hour) => (
                <TableCell
                  key={hour}
                  align="right"
                >
                  {hourLabel(hour)}
                </TableCell>
              ))}
              <TableCell align="right">Нагрузка за день</TableCell>
              <TableCell align="right">Отработано поваром</TableCell>
              <TableCell align="right">Нагрузка, мин/ч</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {days.map((day) => (
              <TableRow key={day.date}>
                <TableCell>{formatContestDate(day.date)}</TableCell>
                {hours.map((hour) => (
                  <TableCell
                    key={hour}
                    align="right"
                  >
                    <CookDuration
                      value={hourLoad(
                        rowsOf(day.hours).find((row) => Number(row.work_hour) === hour),
                      )}
                    />
                  </TableCell>
                ))}
                <TableCell align="right">
                  <CookDuration value={day.cook_seconds} />
                </TableCell>
                <TableCell align="right">
                  <CookDuration value={day.worked_seconds} />
                </TableCell>
                <TableCell align="right">
                  {formatContestWorkload(day.workload_min_per_hour)}
                </TableCell>
              </TableRow>
            ))}
            {!days.length ? (
              <TableRow>
                <TableCell colSpan={hours.length + 4}>
                  {selectedDay
                    ? "Нет данных за выбранный день."
                    : "Нет данных за выбранный период."}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell
                component="th"
                scope="row"
                colSpan={hours.length + 1}
              >
                {calculatedPeriod ? "ВСЕГО за рассчитанный период" : "ВСЕГО за весь период"}
              </TableCell>
              <TableCell align="right">
                <CookDuration value={totals.cook_seconds} />
              </TableCell>
              <TableCell align="right">
                <CookDuration value={totals.worked_seconds} />
              </TableCell>
              <TableCell align="right">
                {formatContestWorkload(totals.workload_min_per_hour)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </TableContainer>
      {selectedDay && applied.date_start !== applied.date_end ? (
        <Typography
          variant="caption"
          color="text.secondary"
        >
          Итог периода: {contestPeriodLabel(calculatedPeriod || applied)}.
        </Typography>
      ) : null}
    </Stack>
  );
}

function managerAverageHelp(summary, meta) {
  const metrics = summary.metrics || {};
  if (metrics.handoff_measured_orders === 0)
    return "В выбранном периоде нет валидных измерений отдачи. Среднее время не рассчитано.";
  const days = formatContestNumber(metrics.handoff_measured_days, 0);
  const orders = formatContestNumber(metrics.handoff_measured_orders, 0);
  const note = "В расчёт входят и предзаказы, выданные вовремя. Показатель справочный.";
  if (meta?.manager_average === "daily_mean")
    return `Средняя отдача рассчитана как среднее дневных средних: дней с измерениями — ${days}, заказов — ${orders}. ${note}`;
  if (meta?.manager_average === "order_weighted")
    return `Средняя отдача рассчитана по всем валидным заказам: сумма длительностей, делённая на ${orders} заказов. ${note}`;
  return "Методика средней отдачи требует уточнения.";
}

function dayOptions(applied, meta) {
  const start = applied?.date_start;
  const end =
    meta?.data_checked_through && meta.data_checked_through < applied?.date_end
      ? meta.data_checked_through
      : applied?.date_end;
  if (!start || !end) return [];
  const first = new Date(`${start}T00:00:00Z`).getTime();
  const last = new Date(`${end}T00:00:00Z`).getTime();
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) return [];
  const options = [];
  for (let time = first; time <= last && options.length < 366; time += 86400000) {
    const date = new Date(time).toISOString().slice(0, 10);
    options.push({ id: date, name: formatContestDate(date) });
  }
  return options;
}

function OrderButton({ row, pointId, onOrderOpen, qualityEvents, managerOrder, courierEvidence }) {
  if (!row?.order_id) return "—";
  const number = row.order_number ?? String(row.order_id);
  return (
    <JacoButton
      compact
      tone="secondary"
      disabled={!onOrderOpen}
      aria-label={`Открыть заказ ${number}`}
      onClick={() =>
        onOrderOpen?.({
          point_id: pointId,
          order_id: row.order_id,
          ...(Array.isArray(qualityEvents) ? { qualityEvents } : {}),
          ...(managerOrder ? { managerOrder } : {}),
          ...(courierEvidence ? { courierEvidence } : {}),
        })
      }
    >
      {number}
    </JacoButton>
  );
}

function EventList({
  events,
  title,
  pointId,
  onOrderOpen,
  confirmedQuality = false,
  showTitle = true,
  courierEvidence = false,
}) {
  if (!Array.isArray(events) || !events.length) return null;
  return (
    <Stack spacing={CP_SPACE.related}>
      {showTitle ? (
        <Typography
          variant="subtitle1"
          component="h3"
        >
          {title}
        </Typography>
      ) : null}
      <TableContainer>
        <Table
          size="small"
          aria-label={title}
          sx={{ minWidth: 700 }}
        >
          <TableHead>
            <TableRow>
              <TableCell>Событие</TableCell>
              <TableCell>Заказ</TableCell>
              <TableCell>Дата события</TableCell>
              <TableCell>Подтверждено</TableCell>
              <TableCell align="right">Количество</TableCell>
              <TableCell>Источник</TableCell>
              <TableCell>Основание</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {events.map((event, index) => (
              <TableRow key={`${event.source}-${event.event_id}-${index}`}>
                <TableCell>{event.name || "—"}</TableCell>
                <TableCell>
                  <OrderButton
                    row={event}
                    pointId={pointId}
                    onOrderOpen={onOrderOpen}
                    qualityEvents={confirmedQuality ? [event] : undefined}
                    courierEvidence={courierEvidence ? event : undefined}
                  />
                </TableCell>
                <TableCell>{formatContestDate(event.event_date)}</TableCell>
                <TableCell>{contestDateTime(event.confirmed_at)}</TableCell>
                <TableCell align="right">{formatContestNumber(event.quantity, 0)}</TableCell>
                <TableCell>
                  <Typography
                    component="div"
                    variant="body2"
                  >
                    {sourceName(event.source)}
                  </Typography>{" "}
                  <Typography
                    component="div"
                    variant="caption"
                    color="text.secondary"
                    sx={{ mt: CP_SPACE.micro }}
                  >
                    Запись: {event.event_id ?? "—"}
                  </Typography>
                </TableCell>
                <TableCell>
                  {event.reason ||
                    (event.waiting
                      ? courierEvidence && event.kind === "error"
                        ? "Подтверждённая ошибка"
                        : "Подтверждённое замечание об ожидании"
                      : "—")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}

function DaySummary({
  days,
  nomination,
  onDay,
  summary,
  applied,
  selectedDay,
  qualityRemarksIncluded = true,
  calculatedPeriod,
}) {
  if (!Array.isArray(days) || (!days.length && nomination !== "manager_speed")) return null;
  const columns =
    nomination === "kitchen_load"
      ? [
          { key: "cook_seconds", label: "Нагрузка", format: "duration" },
          { key: "worked_seconds", label: "Подтверждённое время", format: "duration" },
          { key: "workload_min_per_hour", label: "Нагрузка, мин/ч", format: "number" },
        ]
      : nomination === "courier"
        ? [{ key: "delivered_orders", label: "Доставки", format: "integer" }]
        : nomination === "quality"
          ? [
              { key: "confirmed_errors", label: "Ошибки", format: "integer" },
              ...(qualityRemarksIncluded
                ? [{ key: "confirmed_remarks", label: "Замечания", format: "integer" }]
                : []),
            ]
          : [
              { key: "orders_over_40", label: "Заказы > 40 минут", format: "integer" },
              { key: "measured_orders", label: "Измерений", format: "integer" },
              { key: "handoff_avg_seconds", label: "Среднее время отдачи", format: "duration" },
            ];
  return (
    <Stack spacing={CP_SPACE.related}>
      <Typography
        variant="subtitle1"
        component="h3"
      >
        По дням
      </Typography>
      <TableContainer
        sx={
          nomination === "quality"
            ? { width: "100%", maxWidth: 480 }
            : nomination === "courier"
              ? { width: "100%" }
              : undefined
        }
      >
        <Table
          size="small"
          aria-label="Результаты по дням"
          sx={
            nomination === "quality" || nomination === "courier"
              ? {
                  width: "100%",
                  tableLayout: "fixed",
                  "& th, & td": { px: { xs: 1, sm: 2 }, overflowWrap: "anywhere" },
                  "& th:first-of-type, & td:first-of-type": {
                    width:
                      nomination === "courier" ? "46%" : !qualityRemarksIncluded ? "60%" : "44%",
                    whiteSpace: "nowrap",
                  },
                }
              : nomination === "manager_speed"
                ? {
                    width: "100%",
                    minWidth: { xs: 0, sm: 500 },
                    tableLayout: { xs: "fixed", sm: "auto" },
                    "& th, & td": { px: { xs: 0.5, sm: 2 }, overflowWrap: "anywhere" },
                    "& th": {
                      whiteSpace: "normal",
                      fontSize: { xs: "14px !important", sm: "inherit" },
                    },
                    "& th:nth-of-type(3), & td:nth-of-type(3)": {
                      width: { xs: "26%", sm: "auto" },
                    },
                    "& th:first-of-type, & td:first-of-type": {
                      width: { xs: "30%", sm: "auto" },
                      whiteSpace: "nowrap",
                    },
                  }
                : { minWidth: 500 }
          }
        >
          <TableHead>
            <TableRow>
              <TableCell>Дата</TableCell>
              {columns.map((column) => (
                <TableCell
                  key={column.key}
                  align={nomination === "courier" ? "left" : "right"}
                  aria-label={
                    nomination === "manager_speed" && column.key === "handoff_avg_seconds"
                      ? column.label
                      : undefined
                  }
                >
                  {nomination === "manager_speed" && column.key === "handoff_avg_seconds" ? (
                    <>
                      <Box
                        component="span"
                        sx={{
                          display: { xs: "inline", sm: "none" },
                          fontSize: "inherit !important",
                        }}
                      >
                        Отдача
                      </Box>
                      <Box
                        component="span"
                        sx={{
                          display: { xs: "none", sm: "inline" },
                          fontSize: "inherit !important",
                        }}
                      >
                        {column.label}
                      </Box>
                    </>
                  ) : (
                    column.label
                  )}
                </TableCell>
              ))}
              {nomination === "kitchen_load" ? <TableCell>Полнота источников</TableCell> : null}
            </TableRow>
          </TableHead>
          <TableBody>
            {days.map((day) => (
              <TableRow
                key={day.date}
                hover={nomination === "courier"}
                {...(nomination === "courier"
                  ? {
                      onClick: () => onDay(day.date),
                      sx: {
                        cursor: "pointer",
                        "&:has(button:focus-visible)": {
                          outline: "2px solid",
                          outlineColor: "primary.main",
                          outlineOffset: -2,
                        },
                      },
                    }
                  : {})}
              >
                <TableCell>
                  {nomination === "courier" ? (
                    <JacoButton
                      compact
                      disableRipple
                      tone="secondary"
                      variant="text"
                      aria-label={`Доставки за ${formatContestDate(day.date)}`}
                      sx={{
                        p: 0,
                        minWidth: 0,
                        bgcolor: "transparent",
                        color: "text.primary",
                        font: "inherit",
                        letterSpacing: "inherit",
                        "&:hover, &:focus, &:active": { bgcolor: "transparent" },
                        "&:focus-visible": {
                          outline: "2px solid",
                          outlineColor: "primary.main",
                          outlineOffset: 2,
                        },
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        onDay(day.date);
                      }}
                    >
                      {formatContestDate(day.date)}
                    </JacoButton>
                  ) : nomination === "quality" || nomination === "manager_speed" ? (
                    formatContestDate(day.date)
                  ) : (
                    <JacoButton
                      compact
                      tone="secondary"
                      aria-label={`Показать день ${formatContestDate(day.date)}`}
                      onClick={() => onDay(day.date)}
                    >
                      {formatContestDate(day.date)}
                    </JacoButton>
                  )}
                </TableCell>
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    align={nomination === "courier" ? "left" : "right"}
                  >
                    {metricValue(day[column.key], column.format)}
                    {column.key === "measured_orders" && day.no_kitchen_orders > 0 && (
                      <Typography component="div" variant="caption" color="text.secondary">
                        Без приготовления — {formatContestNumber(day.no_kitchen_orders, 0)}
                      </Typography>
                    )}
                  </TableCell>
                ))}
                {nomination === "kitchen_load" ? (
                  <TableCell>
                    <Stack spacing={0.5}>
                      <Typography variant="caption">Нагрузка</Typography>
                      <ContestStatus value={day.load_status} />
                      <Typography variant="caption">Отработанное время</Typography>
                      <ContestStatus value={day.hours_status} />
                    </Stack>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
            {!days.length ? (
              <TableRow>
                <TableCell colSpan={columns.length + 1}>
                  {selectedDay
                    ? "Нет данных за выбранный день."
                    : "Нет данных за выбранный период."}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
          {nomination === "manager_speed" ? (
            <TableFooter>
              <TableRow>
                <TableCell
                  component="th"
                  scope="row"
                  aria-label={
                    calculatedPeriod ? "Итого за рассчитанный период" : "Итого за весь период"
                  }
                >
                  <Box
                    component="span"
                    sx={{ display: { xs: "inline", sm: "none" }, fontSize: "inherit !important" }}
                  >
                    Итого
                  </Box>
                  <Box
                    component="span"
                    sx={{ display: { xs: "none", sm: "inline" }, fontSize: "inherit !important" }}
                  >
                    {calculatedPeriod ? "Итого за рассчитанный период" : "Итого за весь период"}
                  </Box>
                </TableCell>
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    align="right"
                  >
                    {metricValue(summary.metrics?.[column.key], column.format, column.key)}
                  </TableCell>
                ))}
              </TableRow>
            </TableFooter>
          ) : null}
        </Table>
      </TableContainer>
      {nomination === "manager_speed" && selectedDay && applied.date_start !== applied.date_end ? (
        <Typography
          variant="caption"
          color="text.secondary"
        >
          Итог периода: {contestPeriodLabel(calculatedPeriod || applied)}.
        </Typography>
      ) : null}
    </Stack>
  );
}

function CookHeading({ title }) {
  const lines = title.split(", ");
  return (
    <>
      {lines.map((line, index) => (
        <Box
          component="span"
          key={line}
          sx={{ display: "block", whiteSpace: "nowrap" }}
        >
          {index ? " " : ""}
          {line}
          {index < lines.length - 1 ? "," : ""}
        </Box>
      ))}
    </>
  );
}

function CookDuration({ value, responsive = false }) {
  const text = formatContestDuration(value);
  const parts = text.match(/^(.+) (\d+ сек)$/);
  return (
    <Box
      component="span"
      sx={{ display: "inline-block", whiteSpace: "nowrap" }}
    >
      {parts ? (
        <>
          <Box
            component="span"
            sx={{ display: responsive ? { xs: "block", sm: "inline" } : "block" }}
          >
            {parts[1]}
          </Box>{" "}
          <Box
            component="span"
            sx={{ display: responsive ? { xs: "block", sm: "inline" } : "block" }}
          >
            {parts[2]}
          </Box>
        </>
      ) : (
        text
      )}
    </Box>
  );
}

function BasisRows({ rows, nomination, pointId, onOrderOpen, selectedDay }) {
  if (!rows.length)
    return (
      <Typography color="text.secondary">
        {selectedDay ? "Нет записей за выбранный день." : "Нет записей за выбранный период."}
      </Typography>
    );
  if (nomination === "kitchen_load")
    return (
      <TableContainer>
        <Table
          size="small"
          aria-label="Состав нагрузки по часам"
          sx={{ minWidth: 1050 }}
        >
          <TableHead sx={{ "& th": { verticalAlign: "bottom" } }}>
            <TableRow>
              <TableCell>Дата</TableCell>
              <TableCell>Час</TableCell>
              {COOK_FIELDS.map(([key, title]) => (
                <TableCell
                  key={key}
                  align="right"
                  aria-label={title}
                >
                  <CookHeading title={title} />
                </TableCell>
              ))}
              <TableCell align="right">Подтверждённое время</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={`${row.date}-${row.work_hour}`}>
                <TableCell>{formatContestDate(row.date)}</TableCell>
                <TableCell>
                  {row.work_hour == null ? "—" : `${String(row.work_hour).padStart(2, "0")}:00`}
                </TableCell>
                {COOK_FIELDS.map(([key]) => (
                  <TableCell
                    key={key}
                    align="right"
                  >
                    <CookDuration value={row[key]} />
                  </TableCell>
                ))}
                <TableCell align="right">
                  <CookDuration value={row.worked_sec} />
                  {row.preorder_shift_confirmed === true ? (
                    <Typography
                      component="div"
                      variant="caption"
                      color="text.secondary"
                    >
                      Предзаказ. Смена подтверждена при готовке. В этот час учтена только нагрузка.
                    </Typography>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  if (nomination === "quality")
    return (
      <TableContainer>
        <Table
          size="small"
          aria-label="Ошибки и замечания по заказам"
          sx={{ minWidth: 750 }}
        >
          <TableHead>
            <TableRow>
              <TableCell>Заказ</TableCell>
              <TableCell>Дата события</TableCell>
              <TableCell>Подтверждено</TableCell>
              <TableCell>Наименование</TableCell>
              <TableCell align="right">Количество</TableCell>
              <TableCell>Источник</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={`${row.source}-${row.event_id}-${index}`}>
                <TableCell>
                  <OrderButton
                    row={row}
                    pointId={pointId}
                    onOrderOpen={onOrderOpen}
                    qualityEvents={Array.isArray(row.events) ? row.events : [row]}
                  />
                </TableCell>
                <TableCell>{formatContestDate(row.event_date ?? row.date)}</TableCell>
                <TableCell>{contestDateTime(row.confirmed_at)}</TableCell>
                <TableCell>
                  {row.name || "—"}
                  {rowsOf(row.events).length > 1 ? (
                    <Box component="details">
                      <Typography
                        component="summary"
                        variant="caption"
                        sx={{ cursor: "pointer" }}
                      >
                        Состав ошибок заказа
                      </Typography>
                      <EventList
                        events={row.events}
                        title="События заказа"
                        pointId={pointId}
                        onOrderOpen={onOrderOpen}
                        confirmedQuality
                      />
                    </Box>
                  ) : null}
                </TableCell>
                <TableCell align="right">{formatContestNumber(row.quantity, 0)}</TableCell>
                <TableCell>{sourceName(row.source)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  if (nomination === "manager_speed")
    return (
      <TableContainer>
        <Table
          size="small"
          aria-label="Заказы менеджера"
          sx={{
            width: "100%",
            minWidth: { xs: 0, sm: 520 },
            tableLayout: { xs: "fixed", sm: "auto" },
            "& th, & td": { px: { xs: 0.5, sm: 2 } },
            "& th:first-of-type, & td:first-of-type": { width: { xs: "30%", sm: "auto" } },
            "& th:nth-of-type(3), & td:nth-of-type(3)": { width: { xs: "40%", sm: "auto" } },
          }}
        >
          <TableHead>
            <TableRow>
              <TableCell>Заказ</TableCell>
              <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>Дата</TableCell>
              <TableCell>Замер</TableCell>
              <TableCell aria-label="Время отдачи">
                <Box
                  component="span"
                  sx={{ display: { xs: "inline", sm: "none" }, fontSize: "inherit !important" }}
                >
                  Отдача
                </Box>
                <Box
                  component="span"
                  sx={{ display: { xs: "none", sm: "inline" }, fontSize: "inherit !important" }}
                >
                  Время отдачи
                </Box>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={`${row.date}-${row.order_id}`}>
                <TableCell>
                  <OrderButton
                    row={row}
                    pointId={pointId}
                    onOrderOpen={onOrderOpen}
                    managerOrder={row}
                  />
                  <Typography
                    component="div"
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: { xs: "block", sm: "none" }, whiteSpace: "nowrap" }}
                  >
                    {formatContestDate(row.date)}
                  </Typography>
                </TableCell>
                <TableCell sx={{ display: { xs: "none", sm: "table-cell" }, whiteSpace: "nowrap" }}>
                  {formatContestDate(row.date)}
                </TableCell>
                <TableCell>
                  {row.measurement_source !== "no_kitchen" && row.long_candidate !== false && typeof row.over_40 === "boolean" ? (
                    <Stack spacing={CP_SPACE.micro}>
                      <Typography
                        component="div"
                        variant="body2"
                      >
                        <CookDuration
                          value={row.over_40_duration_seconds}
                          responsive
                        />
                      </Typography>
                      <Typography
                        component="div"
                        variant="caption"
                        color="text.secondary"
                      >
                        {managerMeasurementStatus(row)}
                      </Typography>
                    </Stack>
                  ) : (
                    <Typography
                      component="div"
                      variant="body2"
                    >
                      {managerMeasurementStatus(row)}
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  <CookDuration
                    value={row.measurement_source === "no_kitchen" ? null : row.handoff_seconds}
                    responsive
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  return (
    <TableContainer>
      <Table
        size="small"
        aria-label="Доставленные заказы"
        sx={{
          width: "100%",
          minWidth: { xs: 0, sm: 450 },
          tableLayout: { xs: "fixed", sm: "auto" },
          "& th, & td": { px: { xs: 0.5, sm: 2 }, overflowWrap: "anywhere" },
          "& th:first-of-type, & td:first-of-type": { width: "50%" },
        }}
      >
        <TableHead>
          <TableRow>
            <TableCell>Заказ</TableCell>
            <TableCell>Метка выдачи</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={`${row.date}-${row.order_id}`}>
              <TableCell>
                <OrderButton
                  row={row}
                  pointId={pointId}
                  onOrderOpen={onOrderOpen}
                  courierEvidence={row}
                />
              </TableCell>
              <TableCell>
                {row.given_time_present === true
                  ? "Есть"
                  : row.given_time_present === false
                    ? "Нет"
                    : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function roleChangeLabel(change) {
  const title = typeof change.role_name === "string" ? change.role_name.trim() : "";
  const isBaseRole = change.new_app === 0 || change.new_app === "0";
  return isBaseRole ? `Основная должность${title ? ` — ${title}` : ""}` : title || "—";
}

function ShiftList({ shifts, showDisclaimer = true, showRoleHistory = true }) {
  if (!shifts.length) return null;
  return (
    <Box component="details">
      <Typography
        component="summary"
        variant="body2"
        sx={{ cursor: "pointer" }}
      >
        Смены и записанные интервалы
      </Typography>
      <Stack
        spacing={CP_SPACE.related}
        sx={{ pt: 1 }}
      >
        {showDisclaimer ? (
          <Typography
            variant="body2"
            color="text.secondary"
          >
            Записи графика приведены для сверки и сами по себе не подтверждают фактически
            отработанное время.
          </Typography>
        ) : null}
        {!shifts.length ? (
          <Typography color="text.secondary">Записей о сменах в выбранном срезе нет.</Typography>
        ) : (
          <TableContainer>
            <Table
              size="small"
              aria-label="Смены сотрудника"
              sx={{ minWidth: 600 }}
            >
              <TableHead>
                <TableRow>
                  <TableCell>Дата</TableCell>
                  <TableCell>Учтено графиком, мин</TableCell>
                  <TableCell>Записанные интервалы</TableCell>
                  {showRoleHistory ? <TableCell>История назначений</TableCell> : null}
                </TableRow>
              </TableHead>
              <TableBody>
                {shifts.map((shift, index) => (
                  <TableRow key={shift.day_id ?? `${shift.date}-${index}`}>
                    <TableCell>{formatContestDate(shift.date)}</TableCell>
                    <TableCell>{formatContestNumber(shift.min, 0)}</TableCell>
                    <TableCell>
                      {Array.isArray(shift.recorded_intervals) && shift.recorded_intervals.length
                        ? shift.recorded_intervals.map((interval, i) => (
                            <Typography
                              key={i}
                              variant="body2"
                            >
                              {interval.time_start || "—"} — {interval.time_end || "—"}
                            </Typography>
                          ))
                        : "—"}
                    </TableCell>
                    {showRoleHistory ? (
                      <TableCell>
                        {Array.isArray(shift.role_history) && shift.role_history.length
                          ? shift.role_history.map((change) => (
                              <Typography
                                key={change.id}
                                variant="body2"
                              >
                                {contestDateTime(change.date_time_update)}:{" "}
                                {roleChangeLabel(change)}
                              </Typography>
                            ))
                          : "Изменения не зафиксированы"}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Stack>
    </Box>
  );
}

function employeePersonalDetails(summary, warnings, pointId, preserveOutsideShift = false) {
  const issues = [];
  warnings.forEach((warning) => {
    if (
      pointId == null ||
      warning?.point_id == null ||
      String(warning.point_id) !== String(pointId) ||
      summary?.employee_id == null
    )
      return;
    rowsOf(warning.issues).forEach((issue) => {
      if (
        issue?.employee_id == null ||
        String(issue.employee_id) !== String(summary.employee_id) ||
        typeof issue.message !== "string" ||
        !issue.message.trim()
      )
        return;
      const date = warning.date || null;
      if (!issues.some((known) => known.date === date && known.message === issue.message))
        issues.push({ date, message: issue.message });
    });
  });
  let reason = typeof summary?.reason === "string" ? summary.reason : "";
  warnings.forEach((warning) => {
    const message = typeof warning === "string" ? warning : warning?.message;
    if (
      message &&
      message !== "Нет полного подтверждённого отработанного времени." &&
      !(
        preserveOutsideShift &&
        typeof message === "string" &&
        message.includes("Есть поварские операции вне учтённых часов смены.")
      )
    )
      reason = reason.replaceAll(message, "");
  });
  reason = reason.replaceAll("Данные кафе неполны; подробности приведены в предупреждениях.", "");
  issues.forEach((issue) => {
    reason = reason.replaceAll(issue.message, "");
  });
  return { issues, reason: reason.trim() };
}

function kitchenWarningText(value) {
  return value.replaceAll(
    "Есть поварские операции вне учтённых часов смены.",
    "Есть операции вне подтверждённых часов работы поваром.",
  );
}

function SummaryMetrics({ items, fourColumns = false }) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: fourColumns
          ? {
              xs: "repeat(2, minmax(0, max-content))",
              md: `max-content repeat(${items.length - 1}, minmax(0, max-content))`,
            }
          : "repeat(2, minmax(0, max-content))",
        alignItems: "end",
        width: "100%",
        maxWidth: fourColumns ? "100%" : 400,
        gap: CP_SPACE.group,
        ...(fourColumns
          ? { "@supports (grid-template-rows: subgrid)": { rowGap: 0, alignItems: "stretch" } }
          : {}),
      }}
    >
      {items.map(([label, value, format, help], index) => (
        <Box
          key={label}
          role="group"
          aria-label={label}
          sx={
            fourColumns
              ? {
                  "@supports (grid-template-rows: subgrid)": {
                    display: "grid",
                    gridTemplateRows: "subgrid",
                    gridRow: "span 2",
                    alignItems: "start",
                    mb: { xs: index < 2 ? CP_SPACE.group : 0, md: 0 },
                  },
                }
              : undefined
          }
        >
          {help ? (
            <MetricLabel
              text={label}
              tooltipText={help}
              color="text.primary"
              sx={{ fontSize: "14px !important" }}
            />
          ) : (
            <Typography
              component="div"
              variant="body2"
              color="text.primary"
            >
              {label}
            </Typography>
          )}
          <Typography
            component="div"
            variant="h5"
            sx={{ fontWeight: 700 }}
          >
            {format === "duration" ? formatContestDuration(value) : formatContestNumber(value, 0)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

function KitchenSummary({ summary, details, calculatedPeriod }) {
  const missingPlace = summary.rank == null && summary.eligibility !== "ineligible";
  return (
    <>
      <SummaryMetrics
        items={[
          [
            calculatedPeriod ? "Место за рассчитанный период" : "Место за весь период",
            summary.rank,
          ],
          ["Отработано дней", summary.metrics?.worked_days],
        ]}
      />
      {details.reason || details.issues.length || missingPlace ? (
        <JacoAlert severity="warning">
          <Stack spacing={CP_SPACE.related}>
            {details.reason ? (
              <Typography
                component="div"
                variant="body2"
              >
                {kitchenWarningText(details.reason)}
              </Typography>
            ) : missingPlace && !details.issues.length ? (
              <Typography
                component="div"
                variant="body2"
              >
                Место не рассчитано
              </Typography>
            ) : null}
            <ContestEmployeeIssues
              issues={details.issues.map((issue) => ({
                ...issue,
                message: kitchenWarningText(issue.message),
              }))}
            />
          </Stack>
        </JacoAlert>
      ) : null}
    </>
  );
}

function QualitySummary({ summary, details, warnings, remarksIncluded = true, calculatedPeriod }) {
  const reason = qualityReason(details.reason, { ...summary, warnings, remarksIncluded });
  const issues = qualityPersonalIssues(details.issues, warnings);
  return (
    <>
      <SummaryMetrics
        fourColumns
        items={[
          [
            calculatedPeriod ? "Место за рассчитанный период" : "Место за весь период",
            summary.rank,
          ],
          ["Отработано дней", summary.metrics?.worked_days],
          ["Подтверждённые ошибки", summary.metrics?.confirmed_errors],
          ...(remarksIncluded
            ? [["Подтверждённые замечания", summary.metrics?.confirmed_remarks]]
            : []),
        ]}
      />
      {!reason && !issues.length ? (
        <Typography
          component="div"
          variant="body2"
          sx={{ fontSize: 16, fontWeight: 600 }}
        >
          Допуск: {qualityAdmissionLabel(summary.eligibility)}
        </Typography>
      ) : null}
      {reason || issues.length ? (
        <JacoAlert severity="warning">
          <Stack spacing={CP_SPACE.related}>
            {reason ? (
              <Typography
                component="div"
                variant="body2"
              >
                {reason}
              </Typography>
            ) : null}
            <ContestEmployeeIssues issues={issues} />
          </Stack>
        </JacoAlert>
      ) : summary.rank == null &&
        summary.eligibility !== "ineligible" &&
        !hasQualityCoverageWarning(warnings) ? (
        <Typography variant="body2">Место не рассчитано</Typography>
      ) : null}
    </>
  );
}

function ManagerSummary({ summary, warnings, calculatedPeriod, meta }) {
  const reason = managerReason(
    contestIndividualReason(summary.reason, warnings, summary.data_status !== "complete"),
  );
  return (
    <>
      <SummaryMetrics
        fourColumns
        items={[
          [
            calculatedPeriod ? "Место за рассчитанный период" : "Место за весь период",
            summary.rank,
          ],
          ["Дней ответственным", summary.metrics?.responsible_days],
          [
            "Заказы дольше 40 минут",
            summary.metrics?.orders_over_40,
            "integer",
            MANAGER_METRIC_HELP.orders_over_40,
          ],
          [
            "Среднее время отдачи",
            summary.metrics?.handoff_avg_seconds,
            "duration",
            managerAverageHelp(summary, meta),
          ],
        ]}
      />
      {summary.metrics?.no_kitchen_orders != null && (
        <Typography variant="body2" color="text.secondary">
          Без приготовления — {formatContestNumber(summary.metrics.no_kitchen_orders, 0)}. {NO_KITCHEN_HELP}
        </Typography>
      )}
      {reason || summary.rank == null ? (
        <JacoAlert severity="warning">
          <Typography
            component="div"
            variant="body2"
          >
            {reason || "Место не рассчитано"}
          </Typography>
        </JacoAlert>
      ) : null}
    </>
  );
}

function CourierSummary({ summary, warnings, calculatedPeriod }) {
  const personal = employeePersonalDetails(summary, warnings, summary.point_id);
  const reason =
    summary.eligibility === "pending"
      ? courierPendingReason(summary, warnings, personal.issues)
      : courierReason(personal.reason, summary);
  const issues = courierPersonalIssues(personal.issues, summary, reason);
  return (
    <>
      <SummaryMetrics
        fourColumns
        items={[
          [
            calculatedPeriod ? "Место за рассчитанный период" : "Место за весь период",
            summary.rank,
          ],
          ["Выполненные доставки", summary.metrics?.delivered_orders],
          ["Подтверждённые ошибки", summary.metrics?.confirmed_errors],
          ["Замечания об ожидании", summary.metrics?.waiting_remarks],
        ]}
      />
      <Stack
        role="group"
        aria-label="Допуск курьера"
        spacing={CP_SPACE.related}
      >
        {!reason && !issues.length ? (
          <Typography
            component="div"
            variant="body2"
            sx={{ fontSize: 16 }}
          >
            {qualityAdmissionLabel(summary.eligibility)}
          </Typography>
        ) : null}
        {reason || issues.length ? (
          <JacoAlert severity="warning">
            <Stack spacing={CP_SPACE.related}>
              {reason ? (
                <Typography
                  component="div"
                  variant="body2"
                  sx={{ fontSize: 16 }}
                >
                  {reason}
                </Typography>
              ) : null}
              <ContestEmployeeIssues issues={issues} />
            </Stack>
          </JacoAlert>
        ) : summary.rank == null && summary.eligibility === "eligible" ? (
          <Typography
            component="div"
            variant="body2"
            sx={{ fontSize: 16 }}
          >
            Место не рассчитано
          </Typography>
        ) : null}
      </Stack>
    </>
  );
}

export default function ContestDetailsModal({ contest, onOrderOpen: openLiveOrder }) {
  const [archivedOrder, setArchivedOrder] = useState(null);
  const isMobile = useMediaQuery((theme) => theme.breakpoints.down("sm"));
  const periodDetail = contest?.detail;
  const periodApplied = contest?.applied;
  const periodPointId = periodDetail?.data?.summary?.point_id ?? periodDetail?.employee?.point_id;
  const periodContext = JSON.stringify([
    periodApplied?.version_id,
    periodApplied?.nomination,
    periodApplied?.date_start,
    periodApplied?.date_end,
    periodPointId,
    periodDetail?.employee?.employee_id,
  ]);
  const retainedPeriod = useRef({ context: null, value: null });
  if (retainedPeriod.current.context !== periodContext || !contest?.canView || !periodDetail?.open)
    retainedPeriod.current = { context: periodContext, value: null };
  const supportsCalculatedPeriod = ["kitchen_load", "quality", "manager_speed", "courier"].includes(
    periodApplied?.nomination,
  );
  if (contest?.canView && periodDetail?.open && supportsCalculatedPeriod && periodDetail?.data) {
    const point = rowsOf(periodDetail.data.meta?.points).find(
      (item) => String(item.point_id) === String(periodPointId),
    );
    retainedPeriod.current.value = contestCalculatedPeriod(point, periodApplied);
  }
  if (
    contest?.canView &&
    periodDetail?.open &&
    ["manager_speed", "courier"].includes(periodApplied?.nomination) &&
    !periodDetail?.data &&
    !retainedPeriod.current.value
  ) {
    const point = rowsOf(contest.data?.meta?.points).find(
      (item) => String(item.point_id) === String(periodPointId),
    );
    retainedPeriod.current.value = contestCalculatedPeriod(point, periodApplied);
  }
  const calculatedPeriod = supportsCalculatedPeriod ? retainedPeriod.current.value : null;
  const selectedDayOutsidePeriod = Boolean(
    calculatedPeriod &&
    periodDetail?.date &&
    (periodDetail.date < calculatedPeriod.date_start ||
      periodDetail.date > calculatedPeriod.date_end),
  );
  const changeDetailDate = contest?.changeDetailDate;
  useEffect(() => {
    if (
      selectedDayOutsidePeriod &&
      contest?.canView &&
      contest?.active &&
      !contest?.dirty &&
      periodDetail?.open &&
      periodDetail?.data &&
      !periodDetail.loading &&
      !periodDetail.error &&
      !periodDetail.validationError
    )
      changeDetailDate?.(null);
  }, [
    selectedDayOutsidePeriod,
    periodContext,
    calculatedPeriod?.date_start,
    calculatedPeriod?.date_end,
    periodDetail?.date,
    Boolean(periodDetail?.data),
    periodDetail?.loading,
    periodDetail?.error,
    periodDetail?.validationError,
    periodDetail?.open,
    contest?.canView,
    contest?.active,
    contest?.dirty,
    changeDetailDate,
  ]);
  if (!contest?.canView || !contest.active || !contest.detail?.open) return null;
  const { detail, applied } = contest;
  const data = detail.data;
  const nomination = applied.nomination;
  const archived = applied.version_id != null;
  const version = data?.meta?.version ?? contest.data?.meta?.version;
  const onOrderOpen = !archived
    ? openLiveOrder
    : nomination === "manager_speed"
      ? ({ managerOrder }) => setArchivedOrder(managerOrder)
      : undefined;
  const hasPeriodSummary = nomination === "manager_speed" || nomination === "courier";
  const summary = data?.summary ?? (hasPeriodSummary ? detail.employee : null);
  const pointId = summary?.point_id ?? detail.employee?.point_id;
  const detailMeta = data?.meta ?? (hasPeriodSummary ? contest.data?.meta : null);
  const summaryPoint = hasPeriodSummary
    ? rowsOf(detailMeta?.points).find((point) => String(point.point_id) === String(pointId))
    : null;
  const qualityRemarksIncluded = data?.meta?.quality_remarks_included !== false;
  const useCompactDetails =
    nomination === "kitchen_load" ||
    nomination === "quality" ||
    nomination === "manager_speed" ||
    nomination === "courier";
  const isMobileCompactDetails = isMobile && useCompactDetails;
  const showMobileTextClose = isMobile && !useCompactDetails;
  const metrics = getContestMetrics(nomination);
  const employeeName =
    contestEmployeeName(summary?.employee_name, "") ||
    contestEmployeeName(detail.employee?.employee_name);
  const days = rowsOf(data?.days).filter((day) => matchesDate(day, detail.date));
  const courierPeriodDays = rowsOf(detail.periodDays ?? data?.days).filter(
    (day) =>
      !calculatedPeriod ||
      (day.date >= calculatedPeriod.date_start && day.date <= calculatedPeriod.date_end),
  );
  const rows = rowsOf(data?.rows).filter((row) => matchesDate(row, detail.date));
  const shifts = rowsOf(data?.shifts).filter((row) => matchesDate(row, detail.date));
  if (nomination === "quality")
    shifts.sort((first, second) =>
      String(first.date ?? "").localeCompare(String(second.date ?? "")),
    );
  const events = rowsOf(data?.events).filter((row) => matchesDate(row, detail.date));
  const unclassified = rowsOf(data?.unclassified_events).filter((row) =>
    matchesDate(row, detail.date),
  );
  const cookRows = days.flatMap((day) =>
    rowsOf(day.hours)
      .filter((hour) => !hour.work_date || hour.work_date === day.date)
      .map((hour) => ({ ...hour, date: day.date })),
  );
  const pagination = data?.pagination;
  const dateMismatch =
    Boolean(
      nomination !== "kitchen_load" &&
      detail.date &&
      [data?.days, data?.rows, data?.shifts, data?.events, data?.unclassified_events].some(
        (items) => rowsOf(items).some((row) => !matchesDate(row, detail.date)),
      ),
    ) ||
    days.some((day) =>
      rowsOf(day.hours).some((hour) => hour.work_date && hour.work_date !== day.date),
    );
  const warnings =
    nomination === "courier"
      ? courierScopedWarnings(detailMeta, pointId)
      : rowsOf(detailMeta?.warnings).filter(
          (warning) => !warning.point_id || String(warning.point_id) === String(pointId),
        );
  const managerWarnings =
    nomination === "manager_speed"
      ? warnings.filter((warning) => warning?.code !== "manager_orders_without_measurement")
      : warnings;
  const personalDetails =
    nomination === "kitchen_load" || nomination === "quality"
      ? employeePersonalDetails(summary, warnings, pointId, nomination === "kitchen_load")
      : null;
  const commonQualityWarnings =
    nomination === "quality" ? qualityCommonWarnings(warnings, summary) : [];
  const qualityCalculationItems =
    nomination === "quality" ? contestWarningItems(commonQualityWarnings) : [];
  const kitchenDetails = nomination === "kitchen_load" ? personalDetails : null;
  const individualReason = kitchenDetails
    ? kitchenDetails.reason
    : contestIndividualReason(summary?.reason, warnings, summary?.data_status !== "complete");
  const confirmedEmpty =
    nomination === "quality" &&
    summary?.metrics?.confirmed_errors === 0 &&
    (!qualityRemarksIncluded || summary?.metrics?.confirmed_remarks === 0);
  const summaryDataError =
    hasPeriodSummary && (summary?.data_status === "error" || summaryPoint?.data_status === "error");
  const hasPreliminarySummaryRank =
    hasPeriodSummary && summary?.rank != null && summaryPoint?.is_preliminary && !summaryDataError;
  const status = hasPreliminarySummaryRank
    ? { value: "pending", label: "Предварительный результат" }
    : contestResultStatus(
        summaryDataError ? "error" : summary?.data_status,
        detailMeta?.is_preliminary ||
          detailMeta?.rules_confirmed === false ||
          (hasPeriodSummary && (!detailMeta || summaryPoint?.is_preliminary)) ||
          warnings.some((warning) => warning?.code === "rules_provisional"),
      );
  const managerPageLoading = nomination === "manager_speed" && Boolean(detail.pageLoading);
  const paginationControl =
    nomination !== "kitchen_load" && pagination && pagination.total > detail.perPage ? (
      <TablePagination
        component="div"
        count={pagination.total}
        page={detail.page}
        rowsPerPage={detail.perPage}
        rowsPerPageOptions={[25, 50, 100, 200]}
        disabled={managerPageLoading}
        labelRowsPerPage="Строк на странице"
        labelDisplayedRows={({ from, to, count }) => `${from}–${to} из ${count}`}
        getItemAriaLabel={(type) =>
          type === "next" ? "Следующая страница детализации" : "Предыдущая страница детализации"
        }
        onPageChange={(_, page) => contest.changeDetailPage(page, detail.perPage)}
        onRowsPerPageChange={(event) => contest.changeDetailPage(0, Number(event.target.value))}
        sx={{
          overflowX: "auto",
          ...(nomination === "manager_speed"
            ? {
                flex: 1,
                minWidth: 0,
                "& .MuiTablePagination-toolbar": { px: 0 },
                "& .MuiTablePagination-selectLabel": { display: { xs: "none", sm: "block" } },
                "& .MuiTablePagination-input": { ml: { xs: 0, sm: 1 }, mr: { xs: 0.5, sm: 4 } },
                "& .MuiTablePagination-actions": { ml: { xs: 0.5, sm: 2 } },
              }
            : {}),
        }}
      />
    ) : null;
  return (
    <JacoModal
      open
      onClose={contest.closeDetails}
      title={`Детализация: ${employeeName}`}
      maxWidth="xl"
      containedDesktopScroll
      mobileCloseLabel={useCompactDetails ? "Закрыть детализацию" : null}
      actions={
        isMobile ? null : (
          <JacoButton
            tone="secondary"
            onClick={contest.closeDetails}
          >
            Закрыть детализацию
          </JacoButton>
        )
      }
    >
      <Stack
        spacing={CP_SPACE.group}
        role={showMobileTextClose ? "dialog" : undefined}
        aria-modal={showMobileTextClose ? true : undefined}
        aria-label={showMobileTextClose ? `Детализация: ${employeeName}` : undefined}
      >
        {archived && (
          <Typography variant="body2" color="text.secondary">
            Версия №{version?.version ?? "—"}{version?.status === "draft" ? " · черновик" : ""} · данные на {contestDateTime(version?.cutoff_at)} по Самаре.
            {" "}Текущие карточки заказов в сохранённой версии недоступны.
          </Typography>
        )}
        {showMobileTextClose ? (
          <JacoButton
            tone="secondary"
            onClick={contest.closeDetails}
            sx={{ alignSelf: "flex-end", position: "sticky", top: 0, zIndex: 1 }}
          >
            Закрыть детализацию
          </JacoButton>
        ) : null}
        {calculatedPeriod ? (
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={CP_SPACE.component}
            sx={{
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", md: "center" },
              minWidth: 0,
            }}
          >
            <Stack
              spacing={CP_SPACE.micro}
              sx={{ minWidth: 0, maxWidth: "100%" }}
            >
              <Typography
                component="div"
                variant="body1"
                sx={{
                  fontSize: 16,
                  fontWeight: 400,
                  overflowWrap: "anywhere",
                  textWrap: { xs: "balance", md: "wrap" },
                }}
              >
                Выбранный период: {contestPeriodLabel(applied)}
              </Typography>
              <Typography
                component="div"
                variant="body1"
                sx={{
                  fontSize: 16,
                  fontWeight: 500,
                  overflowWrap: "anywhere",
                  textWrap: { xs: "balance", md: "wrap" },
                }}
              >
                Рассчитанный период: {contestPeriodLabel(calculatedPeriod)}
              </Typography>
            </Stack>
            {detailMeta?.calculated_at ? (
              <Typography
                component="div"
                variant="body2"
                color="text.secondary"
                sx={{ fontSize: 14, maxWidth: "100%", flexShrink: 0, overflowWrap: "anywhere" }}
              >
                Рассчитано: {contestUpdatedAt(detailMeta.calculated_at)}
              </Typography>
            ) : null}
          </Stack>
        ) : isMobileCompactDetails ? (
          <Stack spacing={CP_SPACE.micro}>
            <Typography
              component="div"
              variant="body2"
              sx={
                nomination === "manager_speed" ? { fontSize: 16, textWrap: "balance" } : undefined
              }
            >
              Период результата: {contestPeriodLabel(applied)}
            </Typography>
            {detailMeta?.calculated_at ? (
              <Typography
                component="div"
                variant="caption"
                color="text.secondary"
                sx={nomination === "manager_speed" ? { fontSize: 14 } : undefined}
              >
                Рассчитано: {contestUpdatedAt(detailMeta.calculated_at)}
              </Typography>
            ) : null}
          </Stack>
        ) : (
          <Typography
            variant="body2"
            color="text.secondary"
          >
            Период результата: {contestPeriodLabel(applied)}
            {detailMeta?.calculated_at
              ? ` · Рассчитано: ${contestUpdatedAt(detailMeta.calculated_at, applied)}`
              : ""}
          </Typography>
        )}
        {nomination !== "courier" &&
        applied.date_start &&
        applied.date_end &&
        applied.date_start < applied.date_end ? (
          <Box sx={{ maxWidth: 280 }}>
            <JacoSelect
              label="День детализации"
              noneLabel="Весь период"
              value={selectedDayOutsidePeriod ? null : detail.date}
              sx={{
                "& .MuiOutlinedInput-root.Mui-disabled": { backgroundColor: uiColors.surface },
              }}
              options={dayOptions(
                calculatedPeriod || applied,
                (nomination === "manager_speed" ||
                  nomination === "courier" ||
                  nomination === "kitchen_load") &&
                  calculatedPeriod
                  ? undefined
                  : detailMeta,
              )}
              disabled={
                (nomination === "kitchen_load" &&
                  Boolean(
                    !data ||
                    detail.loading ||
                    detail.error ||
                    detail.validationError ||
                    contest.dirty,
                  )) ||
                ((nomination === "manager_speed" || nomination === "courier") &&
                  Boolean(detail.loading && !data))
              }
              MenuProps={useCompactDetails ? { disableScrollLock: true } : undefined}
              menuSx={{
                overflowY: "auto",
                overflowX: "hidden",
                maxHeight: "min(360px, calc(100dvh - 64px))",
                overscrollBehavior: "contain",
              }}
              onChange={(event) =>
                contest.changeDetailDate(event.target.value === "none" ? null : event.target.value)
              }
            />
          </Box>
        ) : null}
        {hasPeriodSummary && summary ? (
          <SectionCard
            title={employeeName}
            subtitle={`${summary.point_name} · ${summary.role || "Роль не подтверждена"}`}
            action={<ContestStatus {...status} />}
          >
            <Stack spacing={CP_SPACE.related}>
              {nomination === "manager_speed" ? (
                <ManagerSummary
                  summary={summary}
                  warnings={managerWarnings}
                  calculatedPeriod={calculatedPeriod}
                  meta={detailMeta}
                />
              ) : (
                <CourierSummary
                  summary={summary}
                  warnings={warnings}
                  calculatedPeriod={calculatedPeriod}
                />
              )}
            </Stack>
          </SectionCard>
        ) : null}
        {detail.loading && !(nomination === "courier" && detail.date) ? (
          <Stack
            role="status"
            direction="row"
            spacing={1.5}
            sx={{ alignItems: "center" }}
          >
            <CircularProgress size={22} />
            <Typography>Загрузка детализации…</Typography>
          </Stack>
        ) : null}
        {detail.validationError && !(nomination === "courier" && detail.date) ? (
          <JacoAlert severity="error">{detail.validationError}</JacoAlert>
        ) : null}
        {detail.error && !(nomination === "courier" && detail.date) ? (
          <Stack spacing={1}>
            <JacoAlert severity="error">{detail.error}</JacoAlert>
            <JacoButton
              tone="secondary"
              onClick={contest.retryDetails}
              sx={{ alignSelf: "flex-start" }}
            >
              Повторить детализацию
            </JacoButton>
          </Stack>
        ) : null}
        {nomination === "courier" &&
        !detail.loading &&
        !detail.error &&
        data &&
        summary &&
        !selectedDayOutsidePeriod &&
        contestWarningItems(warnings).length ? (
          <JacoSurface
            component="section"
            aria-label="Сведения о расчёте"
            sx={{ p: { xs: CP_SPACE.compact, sm: CP_SPACE.component }, minWidth: 0 }}
          >
            <ContestReasonList warnings={warnings} />
          </JacoSurface>
        ) : null}
        {nomination === "courier" && courierPeriodDays.length ? (
          <JacoSurface
            component="section"
            aria-label="Результаты по дням"
            sx={{
              p: { xs: CP_SPACE.compact, sm: CP_SPACE.component },
              width: "100%",
              boxSizing: "border-box",
              minWidth: 0,
            }}
          >
            <DaySummary
              days={courierPeriodDays}
              nomination={nomination}
              onDay={contest.changeDetailDate}
              summary={summary}
              applied={applied}
            />
          </JacoSurface>
        ) : null}
        {!detail.loading && !detail.error && data && summary && !selectedDayOutsidePeriod ? (
          <>
            {!hasPeriodSummary ? (
              <SectionCard
                title={employeeName}
                subtitle={`${summary.point_name} · ${summary.role || "Роль не подтверждена"}`}
                action={nomination === "kitchen_load" ? null : <ContestStatus {...status} />}
              >
                <Stack spacing={CP_SPACE.related}>
                  {nomination === "kitchen_load" ? (
                    <KitchenSummary
                      summary={summary}
                      details={kitchenDetails}
                      calculatedPeriod={calculatedPeriod}
                    />
                  ) : nomination === "quality" ? (
                    <QualitySummary
                      summary={summary}
                      details={personalDetails}
                      warnings={commonQualityWarnings}
                      remarksIncluded={qualityRemarksIncluded}
                      calculatedPeriod={calculatedPeriod}
                    />
                  ) : (
                    <>
                      <Typography variant="body2">
                        Место за весь период: {formatContestNumber(summary.rank, 0)}
                      </Typography>
                      {individualReason ? (
                        <Typography variant="body2">{individualReason}</Typography>
                      ) : summary.rank == null &&
                        summary.eligibility !== "ineligible" &&
                        !kitchenDetails?.issues.length ? (
                        <Typography variant="body2">Место не рассчитано</Typography>
                      ) : null}
                      {metrics.map((metric) => (
                        <Typography
                          key={metric.key}
                          variant="body2"
                        >
                          {metric.label}:{" "}
                          {metricValue(summary.metrics?.[metric.key], metric.format, metric.key)}
                        </Typography>
                      ))}
                    </>
                  )}
                </Stack>
              </SectionCard>
            ) : null}
            {dateMismatch && nomination !== "courier" ? (
              <JacoAlert severity="warning">
                В ответе есть строки другой даты; они не показаны в выбранном дне.
              </JacoAlert>
            ) : null}
            {nomination === "quality" ? (
              qualityCalculationItems.length ? (
                <JacoSurface
                  component="section"
                  aria-label="Сведения о расчёте"
                  sx={{ p: { xs: CP_SPACE.compact, sm: CP_SPACE.component }, minWidth: 0 }}
                >
                  <ContestReasonList items={qualityCalculationItems} />
                </JacoSurface>
              ) : null
            ) : nomination !== "kitchen_load" && nomination !== "courier" ? (
              <ContestReasonList warnings={managerWarnings} />
            ) : null}
            {nomination === "quality" &&
            (summary.metrics?.confirmed_errors === 0 ||
              (qualityRemarksIncluded && summary.metrics?.confirmed_remarks === 0)) ? (
              <JacoAlert severity="info">
                <Stack spacing={CP_SPACE.micro}>
                  {summary.metrics?.confirmed_errors === 0 ? (
                    <Typography
                      component="div"
                      variant="body2"
                    >
                      Подтверждённых ошибок за период нет.
                    </Typography>
                  ) : null}
                  {qualityRemarksIncluded && summary.metrics?.confirmed_remarks === 0 ? (
                    <Typography
                      component="div"
                      variant="body2"
                    >
                      Подтверждённых замечаний за период нет.
                    </Typography>
                  ) : null}
                </Stack>
              </JacoAlert>
            ) : null}
            {nomination === "kitchen_load" ? (
              <>
                <KitchenDays
                  days={days.map((day) => ({
                    ...day,
                    hours: rowsOf(day.hours).filter(
                      (hour) => !hour.work_date || hour.work_date === day.date,
                    ),
                  }))}
                  summary={summary}
                  applied={applied}
                  selectedDay={detail.date}
                  calculatedPeriod={calculatedPeriod}
                />
                {cookRows.length ? (
                  <Box component="details">
                    <Typography
                      component="summary"
                      variant="body2"
                      sx={{ cursor: "pointer" }}
                    >
                      Состав нагрузки по этапам
                    </Typography>
                    <BasisRows
                      rows={cookRows}
                      nomination={nomination}
                      pointId={pointId}
                      selectedDay={detail.date}
                    />
                  </Box>
                ) : null}
              </>
            ) : nomination === "quality" ? (
              <>
                {!confirmedEmpty || rows.length ? (
                  <JacoSurface
                    component="section"
                    aria-label="Основание результата"
                    sx={{ p: { xs: CP_SPACE.compact, sm: CP_SPACE.component }, minWidth: 0 }}
                  >
                    <Stack spacing={CP_SPACE.component}>
                      <Typography
                        variant="subtitle1"
                        component="h3"
                        sx={{ fontWeight: 600 }}
                      >
                        Основание результата
                      </Typography>
                      <BasisRows
                        rows={rows}
                        nomination={nomination}
                        pointId={pointId}
                        onOrderOpen={onOrderOpen}
                        selectedDay={detail.date}
                      />
                      {paginationControl}
                    </Stack>
                  </JacoSurface>
                ) : null}
              </>
            ) : nomination === "manager_speed" ? (
              <>
                <JacoSurface
                  component="section"
                  aria-label="Результаты по дням"
                  sx={{ p: { xs: CP_SPACE.compact, sm: CP_SPACE.component }, minWidth: 0 }}
                >
                  <Stack spacing={CP_SPACE.component}>
                    <DaySummary
                      days={days}
                      nomination={nomination}
                      onDay={contest.changeDetailDate}
                      summary={summary}
                      applied={applied}
                      selectedDay={detail.date}
                      calculatedPeriod={calculatedPeriod}
                    />
                  </Stack>
                </JacoSurface>
                <JacoSurface
                  component="section"
                  aria-label="Заказы"
                  aria-busy={managerPageLoading || undefined}
                  sx={{ p: { xs: CP_SPACE.compact, sm: CP_SPACE.component }, minWidth: 0 }}
                >
                  <Stack spacing={CP_SPACE.component}>
                    <Stack
                      direction="row"
                      spacing={CP_SPACE.component}
                      sx={{ justifyContent: "space-between", alignItems: "center", minHeight: 32 }}
                    >
                      <Typography
                        variant="subtitle1"
                        component="h3"
                        sx={{ fontWeight: 600 }}
                      >
                        Заказы
                      </Typography>
                    </Stack>
                    <BasisRows
                      rows={rows}
                      nomination={nomination}
                      pointId={pointId}
                      onOrderOpen={managerPageLoading ? undefined : onOrderOpen}
                      selectedDay={detail.date}
                    />
                    {paginationControl ? (
                      <Stack
                        role="group"
                        aria-label="Страницы заказов"
                        direction="row"
                        spacing={CP_SPACE.related}
                        sx={{ alignItems: "center", minWidth: 0 }}
                      >
                        <Box
                          sx={{
                            width: { xs: 24, sm: 180 },
                            height: 24,
                            flexShrink: 0,
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
                          {managerPageLoading ? (
                            <Stack
                              role="status"
                              aria-label="Загрузка заказов"
                              direction="row"
                              spacing={CP_SPACE.related}
                              sx={{ alignItems: "center", whiteSpace: "nowrap" }}
                            >
                              <CircularProgress size={18} />
                              <Typography
                                component="div"
                                variant="body2"
                                sx={{ display: { xs: "none", sm: "block" } }}
                              >
                                Загрузка заказов…
                              </Typography>
                            </Stack>
                          ) : null}
                        </Box>
                        {paginationControl}
                      </Stack>
                    ) : null}
                    {detail.pageError ? (
                      <Stack
                        direction="row"
                        spacing={CP_SPACE.related}
                        useFlexGap
                        sx={{ alignItems: "center", flexWrap: "wrap" }}
                      >
                        <Typography
                          component="div"
                          variant="body2"
                          role="alert"
                          color="error.main"
                        >
                          {detail.pageError}
                        </Typography>
                        <JacoButton
                          compact
                          tone="secondary"
                          onClick={contest.retryDetails}
                          disabled={managerPageLoading}
                        >
                          Повторить детализацию
                        </JacoButton>
                      </Stack>
                    ) : null}
                  </Stack>
                </JacoSurface>
              </>
            ) : nomination === "courier" ? null : (
              <>
                <DaySummary
                  days={days}
                  nomination={nomination}
                  onDay={contest.changeDetailDate}
                  summary={summary}
                  applied={applied}
                  selectedDay={detail.date}
                  qualityRemarksIncluded={qualityRemarksIncluded}
                />
                {rows.length ? (
                  <Typography
                    variant="subtitle1"
                    component="h3"
                  >
                    Основание результата
                  </Typography>
                ) : null}
                {!confirmedEmpty || rows.length ? (
                  <BasisRows
                    rows={rows}
                    nomination={nomination}
                    pointId={pointId}
                    onOrderOpen={onOrderOpen}
                    selectedDay={detail.date}
                  />
                ) : null}
              </>
            )}
            {nomination !== "quality" && nomination !== "manager_speed" && nomination !== "courier"
              ? paginationControl
              : null}
            {nomination === "quality" && days.length ? (
              <JacoSurface
                component="section"
                aria-label="Результаты по дням"
                sx={{
                  p: { xs: CP_SPACE.compact, sm: CP_SPACE.component },
                  width: "100%",
                  maxWidth: 480,
                  boxSizing: "border-box",
                  minWidth: 0,
                }}
              >
                <DaySummary
                  days={days}
                  nomination={nomination}
                  onDay={contest.changeDetailDate}
                  summary={summary}
                  applied={applied}
                  selectedDay={detail.date}
                  qualityRemarksIncluded={qualityRemarksIncluded}
                />
              </JacoSurface>
            ) : null}
            {nomination === "courier" && events.length ? (
              <JacoSurface
                component="section"
                aria-label="События допуска"
                sx={{ p: { xs: CP_SPACE.compact, sm: CP_SPACE.component }, minWidth: 0 }}
              >
                <EventList
                  events={events}
                  title="События допуска"
                  pointId={pointId}
                  onOrderOpen={onOrderOpen}
                  courierEvidence
                />
              </JacoSurface>
            ) : null}
            {unclassified.length ? (
              <Box component="details">
                <Typography
                  component="summary"
                  variant="body2"
                  sx={{ cursor: "pointer" }}
                >
                  {nomination === "quality"
                    ? "Замечания вне расчёта"
                    : "Неклассифицированные замечания"}{" "}
                  ({unclassified.length})
                </Typography>
                <EventList
                  events={unclassified}
                  title={
                    nomination === "quality"
                      ? "Замечания вне расчёта"
                      : "Замечания, требующие проверки"
                  }
                  showTitle={nomination !== "quality"}
                  pointId={pointId}
                  onOrderOpen={onOrderOpen}
                  courierEvidence={nomination === "courier"}
                />
              </Box>
            ) : null}
            {nomination === "quality" ? (
              shifts.length ? (
                <Box
                  component="section"
                  aria-label="Смены и записанные интервалы"
                  sx={{ pt: CP_SPACE.component, borderTop: 1, borderColor: "divider", minWidth: 0 }}
                >
                  <ShiftList
                    shifts={shifts}
                    showDisclaimer={false}
                    showRoleHistory={false}
                  />
                </Box>
              ) : null
            ) : nomination !== "manager_speed" && nomination !== "courier" ? (
              <ShiftList
                shifts={shifts}
                showDisclaimer={!useCompactDetails}
                showRoleHistory={!useCompactDetails}
              />
            ) : null}
          </>
        ) : null}
      </Stack>
      {archived && archivedOrder && rows.includes(archivedOrder) && (
        <JacoModal
          open
          title={`Заказ №${archivedOrder.order_number} · версия №${version?.version}`}
          onClose={() => setArchivedOrder(null)}
          mobileCloseLabel="Закрыть замер"
        >
          <ManagerOrderEvidence order={archivedOrder} />
        </JacoModal>
      )}
      {nomination === "courier" && detail.date && !selectedDayOutsidePeriod ? (
        <JacoModal
          open
          title={`Доставки за ${formatContestDate(detail.date)}`}
          maxWidth="md"
          containedDesktopScroll
          onClose={() => contest.changeDetailDate(null)}
          mobileCloseLabel="Закрыть доставки"
          actions={
            isMobile ? null : (
              <JacoButton
                tone="secondary"
                onClick={() => contest.changeDetailDate(null)}
              >
                Закрыть доставки
              </JacoButton>
            )
          }
        >
          <Stack spacing={CP_SPACE.component}>
            {detail.loading ? (
              <Stack
                role="status"
                aria-label="Загрузка доставок"
                direction="row"
                spacing={CP_SPACE.related}
                sx={{ alignItems: "center" }}
              >
                <CircularProgress size={22} />
                <Typography>Загрузка детализации…</Typography>
              </Stack>
            ) : null}
            {detail.validationError ? (
              <JacoAlert severity="error">{detail.validationError}</JacoAlert>
            ) : null}
            {detail.error ? (
              <Stack spacing={CP_SPACE.related}>
                <JacoAlert severity="error">{detail.error}</JacoAlert>
                <JacoButton
                  tone="secondary"
                  onClick={contest.retryDetails}
                >
                  Повторить детализацию
                </JacoButton>
              </Stack>
            ) : null}
            {!detail.loading && !detail.error && !detail.validationError && data ? (
              <>
                {dateMismatch ? (
                  <JacoAlert severity="warning">
                    В ответе есть строки другой даты; они не показаны в выбранном дне.
                  </JacoAlert>
                ) : null}
                <BasisRows
                  rows={rows}
                  nomination={nomination}
                  pointId={pointId}
                  onOrderOpen={onOrderOpen}
                  selectedDay={detail.date}
                />
                {paginationControl}
              </>
            ) : null}
          </Stack>
        </JacoModal>
      ) : null}
    </JacoModal>
  );
}
