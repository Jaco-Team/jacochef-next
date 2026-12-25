"use client";

import { useEffect, useRef, useState } from "react";

export default function useCompetitorAdsReport(api) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const [asOfDate, setAsOfDate] = useState(null);
  const [device, setDevice] = useState("");
  const [region, setRegion] = useState("");
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [report, setReport] = useState(null);
  const [reportFilterKey, setReportFilterKey] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [pollStopped, setPollStopped] = useState(false);
  const reportKey = JSON.stringify([asOfDate, region, device, query, refresh]);
  const latestResults = reportFilterKey === reportKey ? report?.latest_results : null;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    let timer;
    let polls = 0;
    setReport(null);
    setLoadError("");
    setPollStopped(false);
    setLoading(true);
    const load = async () => {
      try {
        const res = await apiRef.current("get_ads_report", {
          as_of_date: asOfDate || undefined,
          device: device || undefined,
          region_id: region ? Number(region) : undefined,
          query: query || undefined,
        }, { signal: controller.signal });
        if (!res?.st) throw new Error(res?.message || res?.text || "Не удалось загрузить рекламу");
        if (!active) return;
        setReport(res);
        setReportFilterKey(reportKey);
        setLoadError("");
        if (
          [...(res.jobs || []), ...(res.runs || [])].some((run) =>
            ["queued", "running"].includes(run.status),
          )
        ) {
          if (polls++ < 60) timer = setTimeout(load, 5000);
          else setPollStopped(true);
        }
      } catch (error) {
        if (active) {
          setReport(null);
          setReportFilterKey(null);
          setLoadError(error.message || "Не удалось загрузить рекламу");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [asOfDate, region, device, query, refresh, reportKey]);

  return {
    asOfDate, setAsOfDate, device, setDevice, region, setRegion, query, setQuery, setRefresh,
    report, latestResults, reportKey, loading, loadError, pollStopped,
  };
}
