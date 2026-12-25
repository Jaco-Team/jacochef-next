import { memo, useMemo } from "react";
import {
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
} from "@mui/material";

function compareRows(a, b, key, direction) {
  const av = a[key];
  const bv = b[key];
  if (av == null && bv == null) return 0;
  if (av == null) return 1;
  if (bv == null) return -1;

  const result =
    typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
  return direction === "asc" ? result : -result;
}

/**
 * Таблица клиентов. serverSide: rows — уже готовая страница, total — всего строк;
 * иначе rows — весь список, сортировка и страницы здесь.
 * onChange({ page, perPage, sort, direction }) получает только изменившиеся поля.
 */
function CrmClientsTable({ columns, rows, serverSide, total, page, perPage, sort, direction, onChange }) {
  const pageRows = useMemo(() => {
    if (serverSide) return rows;
    return [...rows]
      .sort((a, b) => compareRows(a, b, sort, direction))
      .slice(page * perPage, (page + 1) * perPage);
  }, [serverSide, rows, sort, direction, page, perPage]);

  const handleSort = (key) => {
    const nextDirection = sort === key && direction === "asc" ? "desc" : "asc";
    onChange({ sort: key, direction: nextDirection, page: 0 });
  };

  return (
    <>
      <TableContainer
        component={Paper}
        sx={{ mt: 3 }}
      >
        <Table size="small">
          <TableHead>
            <TableRow>
              {columns.map((column) => (
                <TableCell
                  key={column.key}
                  align={column.numeric ? "right" : "left"}
                >
                  <TableSortLabel
                    active={sort === column.key}
                    direction={sort === column.key ? direction : "asc"}
                    onClick={() => handleSort(column.key)}
                  >
                    {column.label}
                  </TableSortLabel>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {pageRows.map((row) => (
              <TableRow
                key={row.number}
                hover
              >
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    align={column.numeric ? "right" : "left"}
                  >
                    {column.format ? column.format(row[column.key]) : (row[column.key] ?? "-")}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        sx={{
          "& .MuiTablePagination-toolbar": { flexWrap: { xs: "wrap", sm: "nowrap" }, justifyContent: "flex-end" },
          "& .MuiTablePagination-spacer": { display: { xs: "none", sm: "block" } },
        }}
        labelRowsPerPage="Строк на странице:"
        labelDisplayedRows={({ from, to, count }) => `${from}–${to} из ${count.toLocaleString("ru-RU")}`}
        count={serverSide ? total : rows.length}
        page={page}
        onPageChange={(_, nextPage) => onChange({ page: nextPage })}
        rowsPerPage={perPage}
        onRowsPerPageChange={(event) => onChange({ perPage: Number(event.target.value), page: 0 })}
        rowsPerPageOptions={[10, 50, 300]}
      />
    </>
  );
}

export default memo(CrmClientsTable);
