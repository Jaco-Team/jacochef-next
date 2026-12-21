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
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import { uiColors } from "@/design-system/shared/ui";

import DashboardBlock from "./DashboardBlock";
import { changeColor, formatChange, formatDecimalTrimmed, formatInt } from "./dashboardFormat";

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

function formatConversion(conversion, numerator, denominator) {
  if (!isEmpty(conversion)) {
    return formatDecimalTrimmed(conversion, 1);
  }
  return !isEmpty(numerator) && denominator > 0
    ? formatDecimalTrimmed((numerator / denominator) * 100, 1)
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

  const trafficRows = data?.traffic?.rows ?? [];
  const trafficTotal = data?.traffic?.total ?? null;
  const sortedTrafficRows = useMemo(() => sortTrafficRows(trafficRows, sort), [trafficRows, sort]);

  const funnelRows = data?.funnel ?? [];
  const firstVisits = funnelRows[0]?.visits ?? 0;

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
      <Grid
        container
        spacing={2.5}
      >
        <Grid
          size={{ xs: 12, lg: 5 }}
          sx={{ height: "max-content" }}
        >
          <DashboardBlock
            title="Источники трафика"
            subtitle="Динамика м/м и г/г — по визитам"
            loading={loading}
            error={error}
            hasData={trafficRows.length > 0}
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
                        {formatConversion(row.conversion, row.orders, row.visits)}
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
                        {formatConversion(
                          trafficTotal.conversion,
                          trafficTotal.orders,
                          trafficTotal.visits,
                        )}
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
          size={{ xs: 12, lg: 7 }}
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
                sx={{ minWidth: 520, fontSize: 14 }}
              >
                <TableHead sx={{ fontSize: 13 }}>
                  <TableRow>
                    <TableCell
                      align="left"
                      sx={headCellSx}
                    >
                      Этап
                    </TableCell>
                    <TableCell sx={headCellSx} />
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
                      index === 0
                        ? "—"
                        : formatConversion(row.conversion, row.visits, prev?.visits);
                    const progressPct =
                      firstVisits > 0 && !isEmpty(row.visits)
                        ? Math.min(100, Math.max(0, (row.visits / firstVisits) * 100))
                        : 0;
                    const hint =
                      row.hint || (row.key === "checkout" ? CHECKOUT_DEFAULT_HINT : null);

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
                            {hint ? (
                              <Typography
                                component="div"
                                sx={{ fontSize: 12, color: uiColors.text }}
                              >
                                {hint}
                              </Typography>
                            ) : null}
                          </Box>
                        </TableCell>
                        <TableCell sx={{ ...cellSx, width: "28%", minWidth: 130 }}>
                          <Tooltip
                            title={`${formatDecimalTrimmed(progressPct, 1)}% от первого шага`}
                            arrow
                          >
                            <Box
                              sx={{
                                height: 12,
                                minWidth: 110,
                                borderRadius: 1,
                                backgroundColor: uiColors.surfaceMuted,
                                overflow: "hidden",
                              }}
                            >
                              <Box
                                sx={{
                                  height: "100%",
                                  width: `${progressPct}%`,
                                  minWidth: row.visits > 0 ? 4 : 0,
                                  backgroundColor: uiColors.primary,
                                }}
                              />
                            </Box>
                          </Tooltip>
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
