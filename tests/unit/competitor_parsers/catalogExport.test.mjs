import test from "node:test";
import assert from "node:assert/strict";
import { downloadCatalogWorkbook } from "../../../components/competitor_parsers/downloadCatalogWorkbook.mjs";

test("catalog export reports JSON error instead of downloading it as Excel", async () => {
  await assert.rejects(
    () =>
      downloadCatalogWorkbook(
        async () =>
          new Blob([JSON.stringify({ st: false, text: "Нет каталога" })], {
            type: "application/json",
          }),
        "export",
        {},
        "menu.xlsx",
      ),
    /Нет каталога/,
  );
});

test("catalog export passes exact archived run and downloads a workbook", async () => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const calls = [];
  const anchor = {
    click() {
      calls.push("click");
    },
    remove() {},
  };
  globalThis.window = {
    URL: {
      createObjectURL() {
        return "blob:catalog";
      },
      revokeObjectURL() {},
    },
    setTimeout(fn) {
      fn();
    },
  };
  globalThis.document = {
    createElement() {
      return anchor;
    },
    body: { appendChild() {} },
  };
  try {
    await downloadCatalogWorkbook(
      async (method, payload, options) => {
        assert.equal(method, "export");
        assert.deepEqual(payload, { source_code: "fixture", run_id: 44, city_id: 1 });
        assert.equal(options.responseType, "blob");
        return new Blob([new Uint8Array([80, 75, 3, 4])]);
      },
      "export",
      { source_code: "fixture", run_id: 44, city_id: 1 },
      "menu.xlsx",
    );
    assert.equal(anchor.download, "menu.xlsx");
    assert.deepEqual(calls, ["click"]);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test("cancelled catalog export never starts a request", async () => {
  const abort = new AbortController();
  abort.abort();
  await downloadCatalogWorkbook(
    async () => {
      throw new Error("request should not run");
    },
    "export",
    {},
    "menu.xlsx",
    abort.signal,
  );
});
