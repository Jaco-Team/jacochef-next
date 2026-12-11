"use client";

import { useEffect, useRef, useState } from "react";

import { downloadCatalogWorkbook } from "./downloadCatalogWorkbook.mjs";

export { downloadCatalogWorkbook };

export default function useCatalogExport(api) {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const request = useRef(null);
  const apiRef = useRef(api);
  apiRef.current = api;
  useEffect(() => () => request.current?.abort(), []);
  const exportCatalog = async (method, payload, fileName) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setExporting(true);
    setExportError("");
    try {
      await downloadCatalogWorkbook(apiRef.current, method, payload, fileName, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setExportError(error.message || "Ошибка экспорта");
    } finally {
      if (!controller.signal.aborted) setExporting(false);
      if (request.current === controller) request.current = null;
    }
  };
  return { exportCatalog, exporting, exportError };
}
