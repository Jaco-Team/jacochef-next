"use client";

import { useState } from "react";
import useCatalogExport from "./useCatalogExport";
import { JacoAlert, JacoExcelButton, JacoButton, JacoSurface } from "@/design-system/shared/ui";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Accordion, AccordionDetails, AccordionSummary, Box, FormControlLabel, Switch, Typography, useMediaQuery, useTheme } from "@mui/material";
import PriceReportTable from "./PriceReportTable";
import PriceMatchingDialog from "./PriceMatchingDialog";
import PriceMatchReviewDialog from "./PriceMatchReviewDialog";
import PriceComparisonDialog from "./PriceComparisonDialog";
import PriceReportFilters from "./PriceReportFilters";
import usePriceReport from "./usePriceReport";

export default function CompetitorPriceReport({ api, onError, canExport = false, canMatch = false }) {
  const { exportCatalog, exporting, exportError } = useCatalogExport(api);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const {
    cities,
    cityId,
    loading,
    reviewBusy,
    selectCity,
    snapshotDate,
    setSnapshotDate,
    categories,
    category,
    setCategory,
    competitorOptions,
    competitors,
    setCompetitors,
    search,
    setSearch,
    visibleRows,
    showUnmatched,
    setShowUnmatched,
    loadProposals,
    coverage,
    setMatchingOpen,
    selectedRow,
    setSelectedRow,
    setHistoryOffer,
    setRefreshKey,
    review,
    historyOffer,
    reviewOpen,
    setReviewOpen,
    reviewItem,
    visibleProposals,
    pageProposals,
    currentReviewPage,
    setReviewPage,
    reviewPageCount,
    matchingOpen,
    sourceSnapshots,
    matchSources,
    setMatchSources,
    setMatchPreview,
    matchBudget,
    setMatchBudget,
    previewMatching,
    matchPreview,
    startMatching,
    matchNotice,
    sort,
    sortBy,
    openItemComparison,
  } = usePriceReport({ api, onError, canMatch });

  const filters = (
    <PriceReportFilters
      cities={cities}
      cityId={cityId}
      loading={loading}
      reviewBusy={reviewBusy}
      selectCity={selectCity}
      snapshotDate={snapshotDate}
      setSnapshotDate={setSnapshotDate}
      categories={categories}
      category={category}
      setCategory={setCategory}
      competitorOptions={competitorOptions}
      competitors={competitors}
      setCompetitors={setCompetitors}
      search={search}
      setSearch={setSearch}
    />
  );

  return (
    <JacoSurface sx={{ p: 2.5 }}>
      {exportError && <JacoAlert severity="error">{exportError}</JacoAlert>}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          mb: 2,
          flexWrap: "wrap",
        }}
      >
        <Typography
          variant="body2"
          color="text.secondary"
        >
          {snapshotDate ? `Цены конкурентов до ${snapshotDate}` : "Последние цены конкурентов"} ·
          Цена JACO сейчас
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {canExport && (
            <JacoExcelButton
              loading={exporting}
              disabled={!cityId || loading || visibleRows.length === 0}
              label="Выгрузить сравнение по фильтрам"
              onClick={() =>
                exportCatalog(
                  "export_comparison",
                  {
                    city_id: Number(cityId),
                    snapshot_date: snapshotDate || undefined,
                    item_ids: visibleRows.map((row) => row.item.id),
                    source_codes: competitors.map((item) => item.id),
                  },
                  `competitor_comparison_${cityId}_${snapshotDate || "latest"}.xlsx`,
                )
              }
            />
          )}
          <FormControlLabel
            control={
              <Switch
                checked={showUnmatched}
                onChange={(event) => setShowUnmatched(event.target.checked)}
              />
            }
            label="Показать без аналогов"
          />
        </Box>
      </Box>
      <Box
        sx={{
          display: "flex",
          gap: 1.5,
          alignItems: { xs: "stretch", md: "center" },
          flexDirection: { xs: "column", md: "row" },
          mb: 2,
        }}
      >
        {isMobile ? (
          <Accordion
            expanded={filtersOpen}
            onChange={(_, expanded) => setFiltersOpen(expanded)}
            disableGutters
          >
            <AccordionSummary
              expandIcon={<ExpandMoreIcon />}
              aria-controls="competitor-filters-content"
              id="competitor-filters-header"
              sx={{ px: 2 }}
            >
              <Typography>Фильтры</Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ px: 2, pb: 2, pt: 1 }}>{filters}</AccordionDetails>
          </Accordion>
        ) : (
          <Box sx={{ flex: 1 }}>{filters}</Box>
        )}
        {coverage?.pending_review_count > 0 && (
          <JacoButton
            disabled={!cityId || loading || reviewBusy}
            onClick={() => loadProposals()}
          >
            На проверку
            {` · ${coverage.pending_review_count}`}
          </JacoButton>
        )}
        <JacoButton
          tone="secondary"
          disabled={!canMatch || !cityId || loading || reviewBusy}
          onClick={() => setMatchingOpen(true)}
        >
          Подобрать аналоги
        </JacoButton>
      </Box>
      <PriceComparisonDialog
        selectedRow={selectedRow}
        setSelectedRow={setSelectedRow}
        setHistoryOffer={setHistoryOffer}
        canMatch={canMatch}
        api={api}
        cityId={cityId}
        snapshotDate={snapshotDate}
        onError={onError}
        setRefreshKey={setRefreshKey}
        reviewBusy={reviewBusy}
        review={review}
        historyOffer={historyOffer}
      />
      <PriceMatchReviewDialog
        reviewOpen={reviewOpen}
        setReviewOpen={setReviewOpen}
        reviewItem={reviewItem}
        visibleProposals={visibleProposals}
        reviewBusy={reviewBusy}
        pageProposals={pageProposals}
        canMatch={canMatch}
        review={review}
        currentReviewPage={currentReviewPage}
        setReviewPage={setReviewPage}
        reviewPageCount={reviewPageCount}
      />
      <PriceMatchingDialog
        matchingOpen={matchingOpen}
        setMatchingOpen={setMatchingOpen}
        coverage={coverage}
        sourceSnapshots={sourceSnapshots}
        matchSources={matchSources}
        setMatchSources={setMatchSources}
        setMatchPreview={setMatchPreview}
        matchBudget={matchBudget}
        setMatchBudget={setMatchBudget}
        canMatch={canMatch}
        reviewBusy={reviewBusy}
        previewMatching={previewMatching}
        matchPreview={matchPreview}
        startMatching={startMatching}
        matchNotice={matchNotice}
      />
      <PriceReportTable
        loading={loading}
        sort={sort}
        sortBy={sortBy}
        visibleRows={visibleRows}
        cityId={cityId}
        showUnmatched={showUnmatched}
        competitors={competitors}
        category={category}
        search={search}
        coverage={coverage}
        sourceSnapshots={sourceSnapshots}
        openItemComparison={openItemComparison}
      />
    </JacoSurface>
  );
}
