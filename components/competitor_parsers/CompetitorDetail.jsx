"use client";

import { useEffect, useRef, useState } from "react";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import { Stack, Tooltip, Typography } from "@mui/material";
import {
  JacoAlert,
  JacoButton,
  JacoExcelButton,
  JacoIconButton,
  JacoModal,
  JacoSegmentedTabs,
  JacoSelect,
  JacoStatusChip,
} from "@/design-system/shared/ui";
import CompetitorMenu from "./CompetitorMenu";
import CompetitorSourceHistory from "./CompetitorSourceHistory";
import useCatalogExport from "./useCatalogExport";
import { getStatusLabel } from "./utils";

function ChangeRunSelect({ api, sourceCode, runId, onSelect }) {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    api("get_runs", { source_code: sourceCode, limit: 100 }, { signal: abort.signal })
      .then((response) => {
        if (!response?.st || !Array.isArray(response.runs))
          throw new Error(response?.text || response?.message || "Не удалось загрузить запуски");
        if (!abort.signal.aborted) {
          setHistory(
            response.runs.filter(
              (run) =>
                run.id && run.status === "completed" && run.error_count === 0 && run.item_count > 0,
            ),
          );
        }
      })
      .catch((failure) => {
        if (!abort.signal.aborted) setError(failure.message);
      });
    return () => abort.abort();
  }, [api, sourceCode]);

  if (error) return <JacoAlert severity="error">{error}</JacoAlert>;
  if (!history) return <Typography role="status">Загрузка запусков…</Typography>;
  if (!history.length) return null;

  return (
    <JacoSelect
      label="Запуск для сравнения"
      allowNone={false}
      value={history.some((run) => String(run.id) === String(runId)) ? String(runId) : ""}
      options={history.map((run) => ({
        id: String(run.id),
        name: `${run.finished_at || run.snapshot_date} · №${run.id}`,
      }))}
      onChange={(event) => {
        const selected = history.find((run) => String(run.id) === event.target.value);
        if (selected) onSelect(selected);
      }}
      sx={{ maxWidth: { sm: 340 } }}
    />
  );
}

export default function CompetitorDetail({
  competitorId,
  name,
  cityId,
  api,
  canViewItems,
  canExport = false,
  onClose,
}) {
  const { exportCatalog, exporting, exportError } = useCatalogExport(api);
  const [detail, setDetail] = useState(null);
  const [marketCityId, setMarketCityId] = useState("");
  const [snapshot, setSnapshot] = useState(null);
  const [menu, setMenu] = useState(null);
  const [loading, setLoading] = useState(true);
  const [menuLoading, setMenuLoading] = useState(false);
  const [error, setError] = useState("");
  const [menuError, setMenuError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [section, setSection] = useState("menu");
  const apiRef = useRef(api);
  apiRef.current = api;

  useEffect(() => {
    const abort = new AbortController();
    let active = true;
    apiRef
      .current("get_competitor", { competitor_id: Number(competitorId) }, { signal: abort.signal })
      .then((response) => {
        if (!response?.st || !response.competitor || !Array.isArray(response.sources))
          throw new Error(response?.text || response?.message || "Не удалось загрузить конкурента");
        if (active) {
          setDetail(response);
          const markets = Array.isArray(response.competitor.markets)
            ? response.competitor.markets
            : [];
          const initial =
            markets.find((market) => Number(market.city_id) === Number(cityId)) ||
            markets.find((market) => market.catalog_available) ||
            markets[0];
          setMarketCityId(initial ? String(initial.city_id) : "");
        }
      })
      .catch((failure) => {
        if (active && !abort.signal.aborted) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      abort.abort();
    };
  }, [competitorId, cityId]);

  const sources = Array.isArray(detail?.sources) ? detail.sources : [];
  const markets = Array.isArray(detail?.competitor?.markets) ? detail.competitor.markets : [];
  const market = markets.find((item) => String(item.city_id) === marketCityId);
  const source = market?.catalog_available
    ? sources.find((item) => item.catalog_available && Number(item.id) === Number(market.source_id))
    : null;
  const run = snapshot || source?.catalog_run;
  const coverage = menu?.run?.coverage || (!snapshot ? source?.catalog_coverage : null);
  const canExportChanges = Boolean(
    run?.id && Number(menu?.run?.id) === Number(run.id) && menu?.comparison_status === "available",
  );
  useEffect(() => {
    setMenu(null);
    setMenuError("");
    if (!source || !run || !canViewItems) {
      setMenuLoading(false);
      return;
    }
    const abort = new AbortController();
    let active = true;
    setMenuLoading(true);
    apiRef
      .current(
        "get_last_run_items",
        {
          source_code: source.code,
          limit: 1000,
          ...(run.id ? { run_id: Number(run.id) } : { snapshot_date: run.snapshot_date }),
        },
        { signal: abort.signal },
      )
      .then((response) => {
        if (!response?.st || !Array.isArray(response.items))
          throw new Error(response?.text || response?.message || "Не удалось загрузить меню");
        if (active) setMenu(response);
      })
      .catch((failure) => {
        if (active && !abort.signal.aborted) setMenuError(failure.message);
      })
      .finally(() => {
        if (active) setMenuLoading(false);
      });
    return () => {
      active = false;
      abort.abort();
    };
  }, [marketCityId, source?.code, run?.id, run?.snapshot_date, canViewItems]);

  return (
    <>
      <JacoModal
        open={!historyOpen}
        onClose={onClose}
        title={detail?.competitor?.name || name}
        maxWidth="lg"
        actions={
          <JacoButton
            tone="secondary"
            onClick={onClose}
          >
            Закрыть
          </JacoButton>
        }
      >
        <Stack spacing={2}>
          {loading && <Typography role="status">Загрузка конкурента…</Typography>}
          {exportError && <JacoAlert severity="error">{exportError}</JacoAlert>}
          {error && <JacoAlert severity="error">{error}</JacoAlert>}
          {!loading && !error && markets.length === 0 && (
            <Typography>География конкурента не подтверждена.</Typography>
          )}
          {markets.length > 0 && (
            <>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1.5}
                sx={{ alignItems: { sm: "center" } }}
              >
                <JacoSelect
                  label="Город"
                  allowNone={false}
                  value={marketCityId}
                  options={markets.map((item) => ({ id: item.city_id, name: item.city_name }))}
                  onChange={(event) => {
                    setMarketCityId(event.target.value);
                    setSnapshot(null);
                    setMenu(null);
                    setHistoryOpen(false);
                  }}
                  sx={{ flex: 1, minWidth: 0 }}
                />
                {source?.catalog_scope === "shared" &&
                  Array.isArray(source.market_cities) &&
                  source.market_cities.length > 1 && (
                    <JacoStatusChip
                      tone="neutral"
                      variant="soft"
                      label="Единый прайс"
                    />
                  )}
                {source && run && canExport && (
                  <JacoExcelButton
                    loading={exporting}
                    disabled={menuLoading || (section === "changes" && !canExportChanges)}
                    label={
                      section === "changes"
                        ? canExportChanges
                          ? "Выгрузить изменения снимка"
                          : "Нужны два полных архивных снимка"
                        : "Выгрузить выбранное меню"
                    }
                    onClick={() =>
                      exportCatalog(
                        section === "changes" ? "export_changes" : "export",
                        {
                          source_code: source.code,
                          city_id: Number(marketCityId),
                          ...(section === "changes"
                            ? { previous_run_id: menu.previous_run_id }
                            : {}),
                          ...(run.id
                            ? { run_id: Number(run.id) }
                            : { snapshot_date: run.snapshot_date }),
                        },
                        `competitor_${section === "changes" ? "changes_" : ""}${source.code}_${run.snapshot_date}.xlsx`,
                      )
                    }
                  />
                )}
                {source && (
                  <Tooltip title="История сбора">
                    <JacoIconButton
                      aria-label="История сбора каталога"
                      onClick={() => setHistoryOpen(true)}
                    >
                      <HistoryOutlinedIcon />
                    </JacoIconButton>
                  </Tooltip>
                )}
              </Stack>
              {source && (
                <Stack
                  direction="row"
                  sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}
                >
                  <JacoStatusChip
                    label={coverage === "partial" ? "Частично" : getStatusLabel(run?.status)}
                    tone={
                      coverage === "partial"
                        ? "warning"
                        : run?.status === "completed"
                          ? "success"
                          : run?.status === "failed"
                            ? "danger"
                            : "neutral"
                    }
                    variant="soft"
                  />
                  <Typography
                    variant="body2"
                    color="text.secondary"
                  >
                    Меню: {run?.snapshot_date || "нет снимка"}
                  </Typography>
                  {menu?.run?.item_count != null && (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                    >
                      Товаров: {menu.run.item_count}
                    </Typography>
                  )}
                </Stack>
              )}
              <JacoSegmentedTabs
                size="compact"
                value={section}
                onChange={(_, value) => setSection(value)}
                items={[
                  { id: "menu", label: "Меню" },
                  { id: "changes", label: "Изменения" },
                ]}
              />
              {section === "changes" && canViewItems && source && (
                <ChangeRunSelect
                  key={source.code}
                  api={api}
                  sourceCode={source.code}
                  runId={run?.id}
                  onSelect={setSnapshot}
                />
              )}
              {!canViewItems && <Typography>Нет доступа к просмотру товаров.</Typography>}
              {canViewItems && !run && (
                <Typography>Для этого города сохранённое меню пока недоступно.</Typography>
              )}
              {menuLoading && <Typography role="status">Загрузка меню…</Typography>}
              {menuError && <JacoAlert severity="error">{menuError}</JacoAlert>}
              {!menuLoading && source && menu && (
                <CompetitorMenu
                  key={`${source.code}:${menu.run?.id || menu.run?.snapshot_date}:${section}`}
                  data={menu}
                  changesOnly={section === "changes"}
                />
              )}
            </>
          )}
        </Stack>
      </JacoModal>
      {historyOpen && source && (
        <CompetitorSourceHistory
          source={source}
          api={api}
          onClose={() => setHistoryOpen(false)}
          onViewItems={(_, selectedRun) => {
            setSnapshot(selectedRun);
            setHistoryOpen(false);
          }}
        />
      )}
    </>
  );
}
