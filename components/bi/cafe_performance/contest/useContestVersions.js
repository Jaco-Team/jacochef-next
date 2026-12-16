"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { positiveId, supportsContestVersions } from "./model";

function readVersions(response) {
  if (response?.st !== true)
    throw new Error(typeof response?.text === "string" && response.text.trim()
      ? response.text
      : "Не удалось получить версии конкурса.");
  if (
    !Array.isArray(response.versions) ||
    !response.versions.every(
      (entry) =>
        positiveId(entry?.id) &&
        Number.isSafeInteger(entry.version) &&
        entry.version > 0 &&
        ["draft", "approved"].includes(entry.status) &&
        Array.isArray(entry.changes) &&
        entry.changes.every((change) => typeof change?.field === "string"),
    )
  )
    throw new Error("Сервер вернул неполные данные о версиях конкурса.");
  return {
    items: response.versions,
    canManage: response.can_manage === true,
  };
}

export default function useContestVersions({ apiRef, enabled, scopeKey, applied, switchVersion }) {
  const pointId = Number(applied?.point_list?.[0]?.id);
  const nomination = applied?.nomination;
  const versionId = applied?.version_id;
  const available = enabled && supportsContestVersions(applied);
  const key = available ? JSON.stringify([scopeKey, pointId, nomination]) : "";
  const [state, setState] = useState(null);
  const sequence = useRef(0);
  const pending = useRef(false);
  const activeKey = useRef(key);
  activeKey.current = key;

  const request = useCallback(async (operation = null) => {
    if (!key || activeKey.current !== key || pending.current) return false;
    const id = ++sequence.current;
    const current = () => sequence.current === id && activeKey.current === key;
    pending.current = true;
    setState((old) => ({
      ...(old?.key === key ? old : {}),
      key,
      loading: true,
      error: "",
    }));
    try {
      const result = await apiRef.current(
        operation ? "save_contest_version" : "get_contest_versions",
        { point_id: pointId, nomination, ...operation },
      );
      if (!current()) return false;
      const next = readVersions(result);
      if (operation) {
        const saved = next.items.find((item) =>
          operation.action === "create"
            ? item.version === operation.previous_version + 1
            : item.id === operation.version_id && item.status === "approved",
        );
        if (!saved) throw new Error("Обновите список версий и проверьте результат операции.");
        switchVersion(saved.id);
      }
      setState({ ...next, key, loading: false, error: "" });
      return true;
    } catch (failure) {
      if (current())
        setState((old) => ({
          ...old,
          canManage: false,
          loading: false,
          error: failure instanceof Error && !failure.isAxiosError
            ? failure.message
            : "Не удалось получить версии конкурса. Обновите список.",
        }));
      return false;
    } finally {
      if (current()) pending.current = false;
    }
  }, [apiRef, key, pointId, nomination, switchVersion]);

  useEffect(() => {
    setState(null);
    if (key) request();
    return () => {
      sequence.current++;
      pending.current = false;
    };
  }, [key, request]);

  if (!available) return null;
  const visible = state?.key === key ? state : null;
  const items = visible?.items ?? [];
  const selected = items.find((item) => item.id === versionId);
  const latest = items[0];
  const canManage = visible?.canManage === true && !visible.loading;
  const canCreate = canManage && versionId == null;
  const canApprove =
    canManage && selected?.status === "draft" && selected === latest && selected.can_approve === true;

  return {
    key,
    items,
    selected,
    canCreate,
    canApprove,
    loading: !visible || visible.loading,
    error: visible?.error,
    reload: () => request(),
    select: (id) => {
      if (pending.current || activeKey.current !== key) return;
      if (id === "live") switchVersion(null);
      else {
        const version = items.find((item) => String(item.id) === String(id));
        if (version) switchVersion(version.id);
      }
    },
    save: (action, reason) => {
      if (action === "approve" && canApprove)
        return request({ action, version_id: selected.id });
      if (action === "create" && canCreate && typeof reason === "string") {
        const trimmed = reason.trim();
        if ((latest && !trimmed) || trimmed.length > 500) return false;
        return request({ action, previous_version: latest?.version ?? 0, reason: trimmed });
      }
      return false;
    },
  };
}
