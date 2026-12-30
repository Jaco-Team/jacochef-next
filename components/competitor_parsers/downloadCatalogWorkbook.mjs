export async function downloadCatalogWorkbook(api, method, payload, fileName, signal) {
  if (signal?.aborted) return;
  const response = await api(method, payload, {
    responseType: "blob",
    ...(signal ? { signal } : {}),
  });
  if (signal?.aborted) return;
  if (!response || (!(response instanceof Blob) && !(response instanceof ArrayBuffer))) {
    throw new Error(response?.text || response?.message || "Не удалось выгрузить каталог");
  }
  const blob = response instanceof Blob ? response : new Blob([response]);
  const header = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  if (header[0] !== 80 || header[1] !== 75 || header[2] !== 3 || header[3] !== 4) {
    let message = "Не удалось выгрузить каталог";
    try {
      const error = JSON.parse(await blob.text());
      message = error?.text || error?.message || message;
    } catch {
      /* The response is not a workbook or a structured API error. */
    }
    throw new Error(message);
  }
  if (signal?.aborted) return;
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
