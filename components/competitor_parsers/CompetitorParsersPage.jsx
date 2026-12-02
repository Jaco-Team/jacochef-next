"use client";

import { useCallback, useEffect, useState } from "react";
import { Backdrop, CircularProgress, useMediaQuery } from "@mui/material";
import Grid from "@mui/material/Grid";

import { JacoAlert, JacoSegmentedTabs } from "@/design-system/shared/ui";
import useApi from "@/src/hooks/useApi";
import useMyAlert from "@/src/hooks/useMyAlert";
import handleUserAccess from "@/src/helpers/access/handleUserAccess";

import CompetitorCatalogTree from "./CompetitorCatalogTree";
import CompetitorSources from "./CompetitorSources";
import CompetitorParserItemsModal from "./CompetitorParserItemsModal";
import CompetitorPriceReport from "./CompetitorPriceReport";
import CompetitorAdsReport from "./CompetitorAdsReport";
import { useCompetitorParsersStore } from "./useCompetitorParsersStore";
import { useConfirm } from "@/src/hooks/useConfirm";

const tabContentSx = { p: { xs: 2, sm: 3 }, minWidth: 0 };

export default function CompetitorParsersPage() {
  const isMobile = useMediaQuery((theme) => theme.breakpoints.down("sm"));
  const { isAlert, showAlert, closeAlert, alertStatus, alertMessage } = useMyAlert();
  const [tab, setTab] = useState("sources");
  const [sourceJobs, setSourceJobs] = useState([]);

  const module = useCompetitorParsersStore((s) => s.module);
  const moduleName = useCompetitorParsersStore((s) => s.moduleName);
  const loading = useCompetitorParsersStore((s) => s.loading);
  const access = useCompetitorParsersStore((s) => s.access);
  const filters = useCompetitorParsersStore((s) => s.filters);
  const sources = useCompetitorParsersStore((s) => s.sources);
  const cities = useCompetitorParsersStore((s) => s.cities);
  const itemsModal = useCompetitorParsersStore((s) => s.itemsModal);
  const refreshToken = useCompetitorParsersStore((s) => s.refreshToken);

  const setLoading = useCompetitorParsersStore((s) => s.setLoading);
  const setFilters = useCompetitorParsersStore((s) => s.setFilters);
  const setData = useCompetitorParsersStore((s) => s.setData);
  const setItemsModal = useCompetitorParsersStore((s) => s.setItemsModal);
  const refreshAll = useCompetitorParsersStore((s) => s.refreshAll);

  const { withConfirm, ConfirmDialog } = useConfirm();

  const { api_laravel } = useApi(module);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api_laravel("get_all", {});
      if (!res?.st) throw new Error(res?.message || res?.text || "Ошибка загрузки данных");

      const nextModuleName = res?.module_info?.name || "Парсеры конкурентов";

      setData({
        moduleName: nextModuleName,
        access: res?.access || null,
        sources: res?.sources || [],
        cities: res?.cities || [],
      });
      document.title = nextModuleName;
    } catch (error) {
      showAlert?.(error?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  }, [api_laravel, setData, setLoading, showAlert]);

  useEffect(() => {
    loadAll();
  }, [refreshToken]);

  useEffect(() => {
    if (tab !== "sources") return;
    let active = true;
    api_laravel("get_source_jobs", { limit: 100 })
      .then((res) => {
        if (active && res?.st) setSourceJobs(res.jobs || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tab, refreshToken]);

  useEffect(() => {
    if (tab !== "sources" || !sourceJobs.some((job) => ["queued", "running"].includes(job.status)))
      return;
    const timer = setInterval(() => {
      api_laravel("get_source_jobs", { limit: 100 })
        .then((res) => {
          if (!res?.st) return;
          const next = res.jobs || [];
          if (!next.some((job) => ["queued", "running"].includes(job.status))) refreshAll();
          setSourceJobs(next);
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [tab, sourceJobs]);

  const canAccess = useCallback(
    (key) => {
      if (!access || Object.keys(access).length === 0) return true;
      const { userCan } = handleUserAccess(access);
      return userCan("access", key);
    },
    [access],
  );

  const canRun = canAccess("run") || canAccess("sources") || canAccess("settings");
  const canExport = canAccess("export") || canAccess("sources") || canAccess("settings");
  const canViewItems = canAccess("view_items") || canAccess("sources") || canAccess("settings");
  const filteredSources = sources.filter((source) => {
    if (filters.enabled_only && !source.is_enabled) return false;
    if (
      filters.city_id !== "" &&
      filters.city_id != null &&
      Number(source.city_id ?? 0) !== Number(filters.city_id)
    )
      return false;

    const query = filters.search?.trim().toLowerCase();
    if (!query) return true;

    return [source.code, source.name].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(query),
    );
  });

  const runSource = async (sourceCode) => {
    setLoading(true);
    try {
      const res = await api_laravel("run", { source_code: sourceCode, debug: false });
      if (!res?.st) throw new Error(res?.message || res?.text || "Ошибка запуска парсера");
      showAlert?.(res.jobs?.length ? "Сбор поставлен в очередь" : "Парсер запущен", true);
      if (res.jobs?.length) setSourceJobs((current) => [...res.jobs, ...current]);
      refreshAll();
    } catch (error) {
      showAlert?.(error?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  const exportSource = async (source) => {
    const snapshotDate = source?.last_good_run?.snapshot_date || source?.last_run?.snapshot_date;
    if (!snapshotDate) {
      showAlert?.("Нет снимка для экспорта");
      return;
    }

    setLoading(true);
    try {
      const res = await api_laravel(
        "export",
        {
          source_code: source.code,
          snapshot_date: snapshotDate,
          disk: "public",
        },
        { responseType: "blob" },
      );

      const blob = new Blob([res], { type: res?.type || "application/octet-stream" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `competitor_parsers_${source.code}_${snapshotDate}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      showAlert?.(error?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  const exportAll = async () => {
    setLoading(true);
    try {
      const res = await api_laravel("export_all", {}, { responseType: "blob" });
      if (!res) {
        throw new Error("Ошибка экспорта");
      }
      const blob = new Blob([res], { type: res?.type || "application/octet-stream" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `competitor_parsers_export_${Date.now()}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      showAlert?.(error?.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  const closeItemsModal = useCallback(() => {
    setItemsModal({
      open: false,
      loading: false,
      source: null,
      run: null,
      items: [],
    });
  }, [setItemsModal]);

  const openItemsModal = async (source, selectedDate = null) => {
    setItemsModal({
      open: true,
      loading: true,
      source,
      run: source?.last_run || null,
      items: [],
      previousSnapshotDate: null,
      comparisonStatus: null,
    });

    try {
      const payload = {
        source_code: source.code,
        limit: 500,
        ...(selectedDate?.id || (!selectedDate && source?.last_run?.id)
          ? { run_id: selectedDate?.id || source.last_run.id }
          : {
              snapshot_date:
                selectedDate?.snapshot_date || selectedDate || source?.last_run?.snapshot_date,
            }),
      };
      const [res, history] = await Promise.all([
        api_laravel("get_last_run_items", payload),
        api_laravel("get_runs", {
          source_code: source.code,
          limit: 100,
        }),
      ]);
      if (!res?.st) throw new Error(res?.message || res?.text || "Ошибка загрузки товаров");

      setItemsModal({
        open: true,
        loading: false,
        source: res?.source || source,
        run: res?.run || source?.last_run || null,
        items: res?.items || [],
        previousSnapshotDate: res?.previous_snapshot_date || null,
        comparisonStatus: res?.comparison_status || null,
        presenceStatus: res?.presence_status || null,
        missingItems: res?.missing_items || [],
        missingCount: res?.missing_count || 0,
        history: history?.st ? history.runs || [] : [],
      });
    } catch (error) {
      setItemsModal({ loading: false });
      showAlert?.(error?.message || "Ошибка");
    }
  };

  return (
    <>
      <Backdrop
        sx={{ zIndex: (theme) => theme.zIndex.modal + 2 }}
        open={loading}
      >
        <CircularProgress />
      </Backdrop>
      <ConfirmDialog />
      <JacoAlert
        isOpen={isAlert}
        onClose={closeAlert}
        status={alertStatus}
        text={alertMessage}
      />
      <CompetitorParserItemsModal
        api={api_laravel}
        modal={itemsModal}
        onClose={closeItemsModal}
        onSelectDate={(run) => openItemsModal(itemsModal.source, run)}
      />
      <Grid
        spacing={3}
        className="container_first_child"
      >
        <Grid size={12}>
          <h1>{moduleName}</h1>
        </Grid>

        <Grid
          size={12}
          sx={{ pt: { xs: 2, sm: 3 } }}
        >
          <JacoSegmentedTabs
            size="compact"
            variant={isMobile ? "scrollable" : "fullWidth"}
            scrollButtons="auto"
            allowScrollButtonsMobile
            tabSx={isMobile ? { flexShrink: 0, whiteSpace: "nowrap" } : undefined}
            value={tab}
            onChange={(_, value) => {
              setTab(value);
            }}
            items={[
              { id: "sources", label: "Сайты" },
              { id: "comparison", label: "Сравнение цен" },
              { id: "summary", label: "Категории" },
              { id: "ads", label: "Реклама" },
            ]}
          />
        </Grid>
        {tab === "ads" && (
          <Grid
            size={12}
            sx={tabContentSx}
          >
            <CompetitorAdsReport
              api={api_laravel}
              onError={showAlert}
              canEdit={canAccess("settings")}
              canRun={canRun}
            />
          </Grid>
        )}
        {tab === "comparison" && (
          <Grid
            size={12}
            sx={tabContentSx}
          >
            <CompetitorPriceReport
              api={api_laravel}
              onError={showAlert}
            />
          </Grid>
        )}
        {tab === "summary" && (
          <Grid
            size={12}
            sx={tabContentSx}
          >
            <CompetitorCatalogTree
              api={api_laravel}
              onError={showAlert}
            />
          </Grid>
        )}
        {tab === "sources" && (
          <Grid
            size={12}
            sx={tabContentSx}
          >
            <CompetitorSources
              sources={filteredSources}
              cities={cities}
              jobs={sourceJobs}
              filters={filters}
              setFilters={setFilters}
              api={api_laravel}
              onError={showAlert}
              onRefresh={refreshAll}
              onItems={openItemsModal}
              onRun={withConfirm(
                runSource,
                "Вы уверены, что хотите запустить парсер? Это может занять некоторое время.",
              )}
              onExport={exportSource}
              onExportAll={exportAll}
              canRun={canRun}
              canExport={canExport}
              canViewItems={canViewItems}
              canEdit={canAccess("sources") || canAccess("settings")}
            />
          </Grid>
        )}
      </Grid>
    </>
  );
}
