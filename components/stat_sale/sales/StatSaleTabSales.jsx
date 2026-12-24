"use client";

import { useCallback, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";

import { JacoSurface, uiColors } from "@/design-system/shared/ui";

import DashboardFilters from "../dashboard/DashboardFilters";
import DashboardKpiCards from "../dashboard/DashboardKpiCards";
import { buildQuery, requestBlock } from "../dashboard/dashboardQuery";
import SalesReportBlock, {
  CARDS_COLUMNS,
  CARDS_COUNT,
  EFFICIENCY_CARD_SX,
} from "./SalesReportBlock";

/** Вкладка «Продажи»: одинаковые блоки сети, городов и кафе друг под другом. */
export default function StatSaleTabSales({ points, openAlert }) {
  // query хранится вместе с ответом: блоки догружают свою группировку по фильтру, который сейчас на экране.
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const load = useCallback(
    (filters) => {
      const id = ++requestId.current;
      const query = buildQuery(filters);
      setLoading(true);
      setError("");

      requestBlock("get_sales_report", query)
        .then((data) => {
          if (id === requestId.current) setReport({ data, query });
        })
        .catch((requestError) => {
          if (id !== requestId.current) return;
          setReport(null);
          setError(requestError.message);
          openAlert?.(false, requestError.message);
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false);
        });
    },
    [openAlert],
  );

  const blocks = report?.data.blocks ?? [];

  return (
    <Grid size={{ xs: 12 }}>
      <Box
        className="v2-module"
        sx={{ display: "flex", flexDirection: "column", gap: 2.5, fontSize: 14 }}
      >
        <DashboardFilters
          ariaLabel="Фильтры отчёта «Продажи»"
          points={points}
          loading={loading}
          onSubmit={load}
          openAlert={openAlert}
        />

        {blocks.map((block, index) => (
          <Box
            key={block.key}
            sx={index > 0 ? { pt: 2.5, borderTop: `1px solid ${uiColors.border}` } : undefined}
          >
            <SalesReportBlock
              block={block}
              period={report.data.period}
              query={report.query}
              loading={loading}
              openAlert={openAlert}
            />
          </Box>
        ))}

        {!blocks.length && loading ? (
          <DashboardKpiCards
            loading
            count={CARDS_COUNT}
            columns={CARDS_COLUMNS}
            firstCardSx={EFFICIENCY_CARD_SX}
          />
        ) : null}

        {!blocks.length && !loading && (report || error) ? (
          <JacoSurface sx={{ p: 4, textAlign: "center", color: uiColors.text }}>
            {error || "Нет данных за выбранный период"}
          </JacoSurface>
        ) : null}
      </Box>
    </Grid>
  );
}
