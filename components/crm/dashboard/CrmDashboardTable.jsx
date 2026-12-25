import Box from "@mui/material/Box";

import { uiColors } from "@/design-system/shared/ui";

import { changeColor, formatInt, formatTenth } from "./crmDashboardFormat";

const cellSx = { px: 1, py: 0.75, fontSize: 13, lineHeight: 1.35, whiteSpace: "nowrap", textAlign: "right" };

/** Полоса доли: ширина — относительно самой большой строки таблицы. */
function ShareBar({ value, max }) {
  return (
    <Box sx={{ width: "100%", minWidth: 56, height: 6, borderRadius: 3, backgroundColor: uiColors.surfaceMuted }}>
      <Box
        sx={{
          width: `${max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0}%`,
          height: "100%",
          borderRadius: 3,
          backgroundColor: uiColors.primary,
        }}
      />
    </Box>
  );
}

/**
 * Таблица блока. columns: { key, label, type, title }.
 * type: text — подпись слева; int — целое; tenth — до десятых; change — цветное изменение; bar — полоса доли.
 * Строка с highlighted выделяется фоном, hint — пояснение мелким текстом под первой ячейкой.
 */
export default function CrmDashboardTable({ columns, rows, label }) {
  const barMax = Math.max(0, ...rows.map((row) => Number(row.share) || 0));

  const renderCell = (column, row) => {
    const value = row[column.key];
    switch (column.type) {
      case "int":
        return formatInt(value);
      case "tenth":
        return formatTenth(value);
      case "change":
        return (
          <Box
            component="span"
            sx={{ fontWeight: 600, color: changeColor(value, row.growth_is_bad) }}
          >
            {formatTenth(value)}
          </Box>
        );
      case "bar":
        return (
          <ShareBar
            value={Number(row.share) || 0}
            max={barMax}
          />
        );
      default:
        return value;
    }
  };

  return (
    <Box sx={{ overflowX: "auto" }}>
      <Box
        component="table"
        aria-label={label}
        sx={{ width: "100%", borderCollapse: "collapse", fontVariantNumeric: "tabular-nums", color: uiColors.textStrong }}
      >
        <thead>
          <tr>
            {columns.map((column) => (
              <Box
                key={column.key}
                component="th"
                scope="col"
                title={column.title}
                sx={{
                  ...cellSx,
                  fontSize: 12,
                  fontWeight: 600,
                  color: uiColors.text,
                  backgroundColor: uiColors.surfaceMuted,
                  ...(column.type === "text" && { textAlign: "left" }),
                  ...(column.type === "bar" && { width: "26%" }),
                  "&:first-of-type": { borderRadius: "8px 0 0 8px" },
                  "&:last-of-type": { borderRadius: "0 8px 8px 0" },
                }}
              >
                {column.type === "bar" ? null : column.label}
              </Box>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <Box
              key={row.key ?? row.id ?? row.title ?? index}
              component="tr"
              sx={{
                borderBottom: `1px solid ${uiColors.borderLight}`,
                ...(row.highlighted && { backgroundColor: uiColors.primarySoft, fontWeight: 600 }),
              }}
            >
              {columns.map((column, columnIndex) => (
                <Box
                  key={column.key}
                  component={columnIndex === 0 ? "th" : "td"}
                  scope={columnIndex === 0 ? "row" : undefined}
                  sx={{ ...cellSx, fontWeight: "inherit", ...(column.type === "text" && { textAlign: "left" }) }}
                >
                  {renderCell(column, row)}
                  {columnIndex === 0 && row.hint ? (
                    <Box sx={{ minWidth: 170, fontSize: 12, lineHeight: 1.3, color: uiColors.text, whiteSpace: "normal" }}>
                      {row.hint}
                    </Box>
                  ) : null}
                </Box>
              ))}
            </Box>
          ))}
        </tbody>
      </Box>
    </Box>
  );
}
