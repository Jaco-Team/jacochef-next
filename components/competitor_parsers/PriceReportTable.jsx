import { JacoTextAction, uiTableColors } from "@/design-system/shared/ui";
import { Box, CircularProgress, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel, Typography, useTheme } from "@mui/material";

export default function PriceReportTable({
  loading,
  sort,
  sortBy,
  visibleRows,
  cityId,
  showUnmatched,
  competitors,
  category,
  search,
  coverage,
  sourceSnapshots,
  openItemComparison,
}) {
  const theme = useTheme();
  const heading = (field, label) => (
    <TableSortLabel
      active={sort.field === field}
      direction={sort.field === field ? sort.direction : "asc"}
      onClick={() => sortBy(field)}
    >
      {label}
    </TableSortLabel>
  );
  return (
    <>
      {loading ? (
        <Box>
          <CircularProgress />
        </Box>
      ) : (
        <TableContainer sx={{ maxHeight: "50dvh" }}>
          <Table
            size="small"
            stickyHeader
          >
            <TableHead>
              <TableRow>
                <TableCell>{heading("name", "Товар JACO")}</TableCell>
                <TableCell>{heading("category", "Категория")}</TableCell>
                <TableCell>{heading("weight", "Вес")}</TableCell>
                <TableCell align="right">{heading("jaco_price", "JACO, ₽")}</TableCell>
                <TableCell align="right">{heading("min", "Мин., ₽")}</TableCell>
                <TableCell align="right">{heading("average", "Средняя, ₽")}</TableCell>
                <TableCell align="right">{heading("max", "Макс., ₽")}</TableCell>
                <TableCell>{heading("delta", "Сравнение")}</TableCell>
                <TableCell>{heading("count", "Конкуренты")}</TableCell>
                <TableCell>{heading("snapshot_date", "Даты цен")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10}>
                    {cityId ? (
                      <Box>
                        <Typography>
                          {showUnmatched || competitors.length || category.length || search
                            ? "Нет товаров по выбранным условиям."
                            : "Нет подтверждённых аналогов на выбранную дату."}
                        </Typography>
                        <Typography
                          variant="body2"
                          color="text.secondary"
                        >
                          Активных целей JACO: {coverage?.active_catalog_items ?? "—"}; товаров с
                          подтверждёнными ценами: {coverage?.items_with_confirmed_offers ?? "—"};
                          пригодных снимков источников:{" "}
                          {sourceSnapshots.filter((source) => source.status === "completed").length}{" "}
                          из {sourceSnapshots.length}.
                        </Typography>
                      </Box>
                    ) : (
                      "Выберите город"
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((row) => {
                  const dates = [
                    ...new Set(
                      (row.offers || [])
                        .filter((offer) => offer.included_in_summary)
                        .map((offer) => offer.snapshot_date)
                        .filter(Boolean),
                    ),
                  ].sort();
                  const delta =
                    row.jaco_price != null && row.average != null
                      ? row.jaco_price - row.average
                      : null;
                  return (
                    <TableRow
                      key={row.item.id}
                      hover
                      onClick={(event) => {
                        if (
                          event.target.closest(
                            "button, a, input, select, textarea, [role='button']",
                          )
                        )
                          return;
                        openItemComparison(row);
                      }}
                      sx={{
                        cursor: "pointer",
                        "&:hover": { backgroundColor: uiTableColors.rowHover },
                        "&:hover [data-price-item-action]": { textDecoration: "none" },
                      }}
                    >
                      <TableCell>
                        <JacoTextAction
                          aria-label={`Сравнение цен: ${row.item.name}`}
                          data-price-item-action
                          onClick={(event) => {
                            event.stopPropagation();
                            openItemComparison(row);
                          }}
                        >
                          {row.item.name}
                        </JacoTextAction>
                      </TableCell>
                      <TableCell>{row.item.category || "—"}</TableCell>
                      <TableCell>{row.item.weight || "—"}</TableCell>
                      <TableCell align="right">{row.jaco_price ?? "—"}</TableCell>
                      <TableCell align="right">{row.min ?? "—"}</TableCell>
                      <TableCell align="right">{row.average ?? "—"}</TableCell>
                      <TableCell align="right">{row.max ?? "—"}</TableCell>
                      <TableCell>
                        {delta == null ? (
                          "Нет данных"
                        ) : (
                          <Typography
                            variant="body2"
                            sx={{
                              color:
                                delta > 0
                                  ? theme.palette.error.main
                                  : delta < 0
                                    ? theme.palette.success.main
                                    : theme.palette.text.primary,
                            }}
                          >
                            {delta > 0 ? "+" : ""}
                            {Number(delta.toFixed(2))} ₽
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>{row.count || "—"}</TableCell>
                      <TableCell>
                        {dates.length > 1 ? `${dates[0]} — ${dates.at(-1)}` : dates[0] || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </>
  );
}
