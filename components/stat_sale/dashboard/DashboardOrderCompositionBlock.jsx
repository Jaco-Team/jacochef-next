import Box from "@mui/material/Box";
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

import { JacoSurface, uiColors } from "@/design-system/shared/ui";

import { changeColor, formatChange, formatDecimalTrimmed, formatInt } from "./dashboardFormat";

const headCellSx = {
  py: 1.25,
  fontSize: 13,
  fontWeight: 600,
  color: uiColors.text,
  borderBottomColor: uiColors.border,
  whiteSpace: "nowrap",
};

const cellSx = {
  py: 1.25,
  fontSize: 14,
  color: uiColors.textStrong,
  borderBottomColor: uiColors.borderLight,
  fontVariantNumeric: "tabular-nums",
};

function formatCompositionValue(row, isDecimalTable) {
  if (isDecimalTable || row.key === "orders_per_active") {
    return formatDecimalTrimmed(row.value, 2);
  }
  return row.value === null || row.value === undefined ? "—" : formatInt(row.value);
}

function CompositionTable({ rows, isDecimalTable = false }) {
  return (
    <TableContainer sx={{ overflowX: "auto" }}>
      <Table
        size="small"
        sx={{ minWidth: 380, fontSize: 14 }}
      >
        <TableHead sx={{ fontSize: 13 }}>
          <TableRow>
            <TableCell
              align="left"
              sx={headCellSx}
            >
              Показатель
            </TableCell>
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
          {rows.map((row) => (
            <TableRow
              key={row.key}
              hover
            >
              <TableCell sx={cellSx}>{row.title}</TableCell>
              <TableCell
                align="right"
                sx={{ ...cellSx, fontWeight: 600 }}
              >
                {formatCompositionValue(row, isDecimalTable)}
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
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/** Блок «Состав заказов»: две таблицы 50%/50% (заказы по аккаунтам и позиции на один заказ). */
export default function DashboardOrderCompositionBlock({ data, loading = false, error = "" }) {
  const accountOrders = data?.order_composition?.account_orders ?? [];
  const itemsPerOrder = data?.order_composition?.items_per_order ?? [];
  const hasData = accountOrders.length > 0 || itemsPerOrder.length > 0;

  return (
    <JacoSurface
      sx={{
        position: "relative",
        overflow: "hidden",
        boxSizing: "border-box",
        p: { xs: 2, md: 2.5 },
        display: "flex",
        flexDirection: "column",
        gap: 1,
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
          Состав заказов
        </Typography>
      </Box>

      {!hasData && loading ? (
        <Grid
          container
          spacing={2.5}
          sx={{ mt: 0.5 }}
        >
          <Grid
            size={{ xs: 12, lg: 6 }}
            sx={{ height: "max-content" }}
          >
            <Skeleton
              variant="rounded"
              height={164}
            />
          </Grid>
          <Grid
            size={{ xs: 12, lg: 6 }}
            sx={{ height: "max-content" }}
          >
            <Skeleton
              variant="rounded"
              height={164}
            />
          </Grid>
        </Grid>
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
          {error || "Нет данных за выбранный период"}
        </Box>
      ) : null}

      {hasData ? (
        <Grid
          container
          spacing={2.5}
          sx={{
            mt: 0.5,
            opacity: loading ? 0.55 : 1,
            transition: "opacity 0.2s",
          }}
        >
          <Grid
            size={{ xs: 12, lg: 6 }}
            sx={{ height: "max-content" }}
          >
            <CompositionTable rows={accountOrders} />
          </Grid>
          <Grid
            size={{ xs: 12, lg: 6 }}
            sx={{ height: "max-content" }}
          >
            <CompositionTable
              rows={itemsPerOrder}
              isDecimalTable
            />
          </Grid>
        </Grid>
      ) : null}
    </JacoSurface>
  );
}
