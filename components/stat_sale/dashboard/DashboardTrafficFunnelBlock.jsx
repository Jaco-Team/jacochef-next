import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import Typography from "@mui/material/Typography";
import dayjs from "dayjs";

import { JacoAlert, uiColors } from "@/design-system/shared/ui";

import DashboardBlock from "./DashboardBlock";
import { changeColor, formatChange, formatInt, formatPercent } from "./dashboardFormat";

const headCellSx = {
  py: 1.25,
  fontSize: 13,
  fontWeight: 600,
  color: uiColors.text,
  borderBottomColor: uiColors.border,
  whiteSpace: "nowrap",
};

const sortLabelSx = {
  color: "inherit",
  fontWeight: "inherit",
  "&:hover, &.Mui-active": { color: uiColors.textStrong },
  "&.Mui-active .MuiTableSortLabel-icon": { color: uiColors.primary },
};

const cellSx = {
  py: 1.25,
  fontSize: 14,
  color: uiColors.textStrong,
  borderBottomColor: uiColors.borderLight,
  fontVariantNumeric: "tabular-nums",
};

const totalCellSx = {
  ...cellSx,
  fontWeight: 700,
  backgroundColor: uiColors.surfaceMuted,
  borderBottom: "none",
};

const CHECKOUT_DEFAULT_HINT = "Карта, погода и варианты оплаты";

const DEFAULT_SORT = { key: "visits", direction: "desc" };

const isEmpty = (value) => value === null || value === undefined;

function withVisitAvailability(row, available) {
  if (!row || available !== false) return row;
  return { ...row, visits: null, conversion: null, mom: null, yoy: null };
}

function visitStart(row, periodStart) {
  return periodStart && row?.available_from > periodStart ? row.available_from : periodStart;
}

function stepNotes(row, startDate) {
  const notes = [];
  if (row.hint) notes.push(row.hint);
  else if (row.key === "checkout") notes.push(CHECKOUT_DEFAULT_HINT);
  if (row.key === "paid" && !isEmpty(row.orders)) {
    notes.push(`Заказов сайта — ${formatInt(row.orders)}`);
  }
  const since = visitStart(row, startDate);
  if (since !== startDate) {
    notes.push(`Визиты с ${dayjs(since).format("DD.MM.YYYY")}`);
  }
  return notes;
}

function formatConversion(conversion, numerator, denominator) {
  if (!isEmpty(conversion)) {
    return formatPercent(conversion);
  }
  return !isEmpty(numerator) && denominator > 0
    ? formatPercent((numerator / denominator) * 100)
    : "—";
}

function sortTrafficRows(rows, sort) {
  if (!sort) return rows;

  const { key, direction } = sort;
  const factor = direction === "asc" ? 1 : -1;
  const byVisits = (a, b) => (Number(b.visits) || 0) - (Number(a.visits) || 0);

  return [...rows].sort((a, b) => {
    const left = a[key];
    const right = b[key];
    if (isEmpty(left) || isEmpty(right)) {
      return Number(isEmpty(left)) - Number(isEmpty(right)) || byVisits(a, b);
    }
    const diff =
      key === "name"
        ? String(left).localeCompare(String(right), "ru")
        : Number(left) - Number(right);
    return diff * factor || byVisits(a, b);
  });
}

export default function DashboardTrafficFunnelBlock({ data, loading = false, error = "" }) {
  const [sort, setSort] = useState(DEFAULT_SORT);

  const traffic = data?.traffic;
  const trafficTotal = withVisitAvailability(traffic?.total, traffic?.visits_available);
  const sortedTrafficRows = useMemo(() => {
    const rows = (traffic?.rows ?? []).map((row) =>
      withVisitAvailability(row, traffic.visits_available),
    );
    return sortTrafficRows(rows, sort);
  }, [traffic, sort]);

  const funnelRows = (data?.funnel ?? []).map((row) => withVisitAvailability(row, row.available));
  const warning = typeof data?.analytics_warning === "string" ? data.analytics_warning.trim() : "";
  const hasRows = sortedTrafficRows.length > 0 || funnelRows.length > 0;
  const periodStart = data?.date_start;
  const visitsFrom = visitStart(funnelRows[0], periodStart);
  const partialVisits = visitsFrom !== periodStart;
  const trafficConversion = (row) =>
    partialVisits ? "—" : formatConversion(row.conversion, row.orders, row.visits);

  const toggleSort = (key) =>
    setSort((prev) =>
      prev?.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: key === "name" ? "asc" : "desc" },
    );

  const renderSortableHeadCell = (key, label, align) => {
    const active = sort?.key === key;

    return (
      <TableCell
        key={key}
        align={align}
        sortDirection={active ? sort.direction : false}
        sx={headCellSx}
      >
        <TableSortLabel
          active={active}
          direction={active ? sort.direction : key === "name" ? "asc" : "desc"}
          onClick={() => toggleSort(key)}
          sx={sortLabelSx}
        >
          {label}
        </TableSortLabel>
      </TableCell>
    );
  };

  return (
    <Box>
      {!loading && !error && hasRows && warning ? (
        <JacoAlert
          severity="warning"
          role="status"
          sx={{ mb: 1.5, overflowWrap: "anywhere" }}
        >
          {warning}
        </JacoAlert>
      ) : null}
      <Grid
        container
        spacing={2.5}
      >
        <Grid
          size={{ xs: 12, lg: 6 }}
          sx={{ height: "max-content" }}
        >
          <DashboardBlock
            title="Источники трафика"
            subtitle={
              partialVisits
                ? `Заказы за весь период, визиты с ${dayjs(visitsFrom).format("DD.MM.YYYY")}. Конверсия не рассчитана из-за разницы периодов. м/м и г/г — по визитам.`
                : "Динамика м/м и г/г — по визитам"
            }
            loading={loading}
            error={error}
            hasData={sortedTrafficRows.length > 0}
            minHeight={220}
            sx={{ height: "auto" }}
          >
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table
                size="small"
                sx={{ minWidth: 420, fontSize: 14 }}
              >
                <TableHead sx={{ fontSize: 13 }}>
                  <TableRow>
                    {renderSortableHeadCell("name", "Источник", "left")}
                    {renderSortableHeadCell("visits", "Визиты", "right")}
                    {renderSortableHeadCell("orders", "Заказы", "right")}
                    <TableCell
                      align="right"
                      sx={headCellSx}
                    >
                      Конверсия, %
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
                  {sortedTrafficRows.map((row) => (
                    <TableRow
                      key={row.key}
                      hover
                    >
                      <TableCell sx={cellSx}>
                        <Typography
                          component="div"
                          sx={{
                            fontSize: 14,
                            color: uiColors.textStrong,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                          title={row.name}
                        >
                          {row.name}
                        </Typography>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ ...cellSx, fontWeight: 600 }}
                      >
                        {isEmpty(row.visits) ? "—" : formatInt(row.visits)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={cellSx}
                      >
                        {isEmpty(row.orders) ? "—" : formatInt(row.orders)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={cellSx}
                      >
                        {trafficConversion(row)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ ...cellSx, fontWeight: 600, color: changeColor(row.mom) }}
                      >
                        {formatChange(row.mom)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ ...cellSx, fontWeight: 600, color: changeColor(row.yoy) }}
                      >
                        {formatChange(row.yoy)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {trafficTotal ? (
                    <TableRow>
                      <TableCell sx={totalCellSx}>Итого</TableCell>
                      <TableCell
                        align="right"
                        sx={totalCellSx}
                      >
                        {isEmpty(trafficTotal.visits) ? "—" : formatInt(trafficTotal.visits)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={totalCellSx}
                      >
                        {isEmpty(trafficTotal.orders) ? "—" : formatInt(trafficTotal.orders)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={totalCellSx}
                      >
                        {trafficConversion(trafficTotal)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ ...totalCellSx, color: changeColor(trafficTotal.mom) }}
                      >
                        {formatChange(trafficTotal.mom)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ ...totalCellSx, color: changeColor(trafficTotal.yoy) }}
                      >
                        {formatChange(trafficTotal.yoy)}
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          </DashboardBlock>
        </Grid>

        <Grid
          size={{ xs: 12, lg: 6 }}
          sx={{ height: "max-content" }}
        >
          <DashboardBlock
            title="Воронка сайта"
            subtitle="Конверсия каждого шага от предыдущего · м/м и г/г — по визитам"
            loading={loading}
            error={error}
            hasData={funnelRows.length > 0}
            minHeight={220}
            sx={{ height: "auto" }}
          >
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table
                size="small"
                sx={{ minWidth: 420, fontSize: 14 }}
              >
                <TableHead sx={{ fontSize: 13 }}>
                  <TableRow>
                    <TableCell
                      align="left"
                      sx={headCellSx}
                    >
                      Этап
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={headCellSx}
                    >
                      Визиты
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={headCellSx}
                    >
                      Конверсия, %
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
                  {funnelRows.map((row, index) => {
                    const prev = index > 0 ? funnelRows[index - 1] : null;
                    const stepConversion =
                      !prev ||
                      prev.available === false ||
                      visitStart(row, periodStart) !== visitStart(prev, periodStart)
                        ? "—"
                        : formatConversion(row.conversion, row.visits, prev.visits);
                    const notes = stepNotes(row, periodStart);

                    return (
                      <TableRow
                        key={row.key}
                        hover
                      >
                        <TableCell sx={{ ...cellSx, maxWidth: 260 }}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              component="div"
                              sx={{
                                fontSize: 14,
                                color: uiColors.textStrong,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                              title={row.name}
                            >
                              {row.name}
                            </Typography>
                            {notes.map((note) => (
                              <Typography
                                key={note}
                                component="div"
                                sx={{ fontSize: 12, color: uiColors.text }}
                              >
                                {note}
                              </Typography>
                            ))}
                          </Box>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ ...cellSx, fontWeight: 600 }}
                        >
                          {isEmpty(row.visits) ? "—" : formatInt(row.visits)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={cellSx}
                        >
                          {stepConversion}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ ...cellSx, fontWeight: 600, color: changeColor(row.mom) }}
                        >
                          {formatChange(row.mom)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ ...cellSx, fontWeight: 600, color: changeColor(row.yoy) }}
                        >
                          {formatChange(row.yoy)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </DashboardBlock>
        </Grid>
      </Grid>
    </Box>
  );
}
