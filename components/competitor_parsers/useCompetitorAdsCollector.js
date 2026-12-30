"use client";

import { useEffect, useRef, useState } from "react";

export default function useCompetitorAdsCollector({
  api, onError, report, canRun, setBusy, setRefresh, onOpen,
}) {
  const apiRef = useRef(api);
  const errorRef = useRef(onError);
  apiRef.current = api;
  errorRef.current = onError;
  const [collectorDraft, setCollectorDraft] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const mounted = useRef(false);
  const startingChallenge = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const openCollector = (attempt = null) => {
    const settings = report?.settings;
    if (
      !canRun ||
      !report?.capabilities?.browser_collector_available ||
      !settings ||
      startingChallenge.current ||
      challenge
    )
      return;
    onOpen?.();
    setCollectorDraft({
      query: attempt?.query || settings.queries?.[0] || "",
      region_id: Number(attempt?.region_id || settings.regions?.[0] || 51),
      device: attempt?.device || settings.devices?.[0] || "desktop",
    });
  };
  const startChallenge = async () => {
    if (
      !canRun ||
      !report?.capabilities?.browser_collector_available ||
      startingChallenge.current ||
      !collectorDraft?.query
    )
      return;
    startingChallenge.current = true;
    setBusy(true);
    const request = apiRef.current;
    try {
      const res = await request("start_ads_challenge", collectorDraft);
      if (!res?.st || !res.session?.id)
        throw new Error(res?.message || res?.text || "Сборщик недоступен");
      if (!mounted.current) {
        request("cancel_ads_challenge", { session_id: res.session.id }).catch(() => {});
        return;
      }
      setCollectorDraft(null);
      if (res.session.status === "completed") setRefresh((value) => value + 1);
      else setChallenge(res.session);
      if (res.session.status === "error")
        errorRef.current?.(res.session.error_code || "Сборщик недоступен");
    } catch (error) {
      if (mounted.current)
        errorRef.current?.(
          error?.response?.data?.message ||
            error?.response?.data?.text ||
            error.message ||
            "Сборщик недоступен",
        );
    } finally {
      startingChallenge.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const completeChallenge = (imported) => {
    setReceipt({ ...imported, query: challenge.query, region_id: challenge.region_id });
    setChallenge(null);
    setRefresh((value) => value + 1);
  };

  return {
    collectorDraft, setCollectorDraft, challenge, setChallenge, receipt, setReceipt,
    openCollector, startChallenge, completeChallenge,
  };
}
