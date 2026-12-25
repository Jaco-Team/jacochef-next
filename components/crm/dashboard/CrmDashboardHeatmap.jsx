import Box from "@mui/material/Box";

import { uiColors } from "@/design-system/shared/ui";

import { formatInt, heatColor } from "./crmDashboardFormat";

const LEGEND_STEPS = [0, 0.08, 0.3, 0.6, 1];

const gridSx = {
  display: "grid",
  gridTemplateColumns: "96px repeat(5, minmax(64px, 1fr))",
  gap: "4px",
  alignItems: "center",
};
const headerSx = { fontSize: 12, fontWeight: 600, color: uiColors.text, textAlign: "center" };

/** Тепловая карта RFM: строки — дней без заказа, столбцы — заказов за всё время. metric: accounts | revenue_per_account. */
export default function CrmDashboardHeatmap({ columns, rows, metric }) {
  const max = Math.max(0, ...rows.flatMap((row) => row.cells.map((cell) => Number(cell[metric]) || 0)));

  return (
    <Box>
      <Box sx={{ overflowX: "auto" }}>
        <Box
          role="table"
          aria-label="Аккаунты по давности последнего заказа и числу заказов"
          sx={{ minWidth: 440, display: "flex", flexDirection: "column", gap: "4px" }}
        >
          <Box
            role="row"
            sx={{ ...gridSx, pb: 0.5 }}
          >
            <Box
              role="columnheader"
              sx={{ ...headerSx, textAlign: "left" }}
            >
              Без заказа
            </Box>
            {columns.map((title) => (
              <Box
                key={title}
                role="columnheader"
                sx={headerSx}
              >
                {title}
              </Box>
            ))}
          </Box>
          {rows.map((row) => (
            <Box
              key={row.title}
              role="row"
              sx={gridSx}
            >
              <Box
                role="rowheader"
                sx={{ fontSize: 13, fontWeight: 600, color: uiColors.textStrong, whiteSpace: "nowrap" }}
              >
                {row.title}
              </Box>
              {row.cells.map((cell, index) => (
                <Box
                  key={columns[index]}
                  role="cell"
                  title={`${row.title} без заказа, заказов: ${columns[index].replace(" заказ", "")}\nАккаунтов: ${formatInt(cell.accounts)}\nВыручка на аккаунт: ${formatInt(cell.revenue_per_account)} ₽`}
                  sx={{
                    height: 44,
                    borderRadius: "8px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 13,
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    ...heatColor(cell[metric], max),
                  }}
                >
                  {formatInt(cell[metric])}
                </Box>
              ))}
            </Box>
          ))}
        </Box>
      </Box>
      <Box sx={{ mt: 1.5, display: "flex", alignItems: "center", gap: 1, fontSize: 12, color: uiColors.text }}>
        Светлее — меньше
        <Box
          aria-hidden
          sx={{ display: "flex", gap: "2px" }}
        >
          {LEGEND_STEPS.map((step) => (
            <Box
              key={step}
              sx={{ width: 16, height: 10, borderRadius: "2px", backgroundColor: heatColor(step, 1).backgroundColor }}
            />
          ))}
        </Box>
        Темнее — больше
      </Box>
    </Box>
  );
}
