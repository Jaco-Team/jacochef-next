import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { afterEach, expect, test, vi } from "vitest";

const require = createRequire(import.meta.url);
const retention = require("../../../../scripts/test-reporters/retention.cjs");
const {
  createReportDirectory,
  emptyReport,
} = require("../../../../scripts/test-reporters/report.cjs");
const VitestReporter = require("../../../../scripts/test-reporters/vitest.cjs");
const PlaywrightReporter = require("../../../../scripts/test-reporters/playwright.cjs");
const { runCommands } = require("../../../../scripts/test.js");
const temporaryDirectories = [];

function temporaryDirectory() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "chef-retention-test-"));
  temporaryDirectories.push(directory);
  return fs.realpathSync(directory);
}

function completed(base, index, kind = "summary") {
  const run = retention.createRunDirectory(base, "run-", kind);
  fs.writeFileSync(
    path.join(run, "failure.json"),
    JSON.stringify({ failed: index % 2, details: `FULL_FAILURE_${index}` }),
  );
  fs.writeFileSync(path.join(run, "full.log"), `FULL_STACK_${index}`);
  retention.finishRun(run, 1000 + index);
  return run;
}

function playwrightTrace() {
  return Buffer.from(
    "UEsDBBQAAAAAACJpfFsAAAAAAAAAAAAAAAAKAAAAdGVzdC50cmFjZVBLAQIUAxQAAAAAACJpfFsAAAAAAAAAAAAAAAAKAAAAAAAAAAAAAACAAQAAAAB0ZXN0LnRyYWNlUEsFBgAAAAABAAEAOAAAACgAAAAAAA==",
    "base64",
  );
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0))
    fs.rmSync(directory, { recursive: true, force: true });
});

test("only the newest five completed runs remain, including complete failure files regardless of outcome", () => {
  const base = temporaryDirectory();
  const runs = Array.from({ length: 8 }, (_, index) => completed(base, index));
  const result = retention.pruneRuns(base, "summary");
  expect(result.removed).toHaveLength(3);
  expect(fs.readdirSync(base).sort()).toEqual(
    runs
      .slice(3)
      .map((run) => path.basename(run))
      .sort(),
  );
  for (const [index, run] of runs.entries()) {
    if (index < 3) expect(fs.existsSync(run)).toBe(false);
    else {
      expect(JSON.parse(fs.readFileSync(path.join(run, "failure.json"), "utf8"))).toEqual({
        failed: index % 2,
        details: `FULL_FAILURE_${index}`,
      });
      expect(fs.readFileSync(path.join(run, "full.log"), "utf8")).toBe(`FULL_STACK_${index}`);
    }
  }
});

test("active runs survive overflow and a long-running older start becomes newest on completion", () => {
  const base = temporaryDirectory();
  const active = retention.createRunDirectory(base, "run-", "summary");
  const secondActive = retention.createRunDirectory(base, "run-", "summary");
  Array.from({ length: 7 }, (_, index) => completed(base, index));
  const result = retention.pruneRuns(base, "summary");
  expect(result.active).toHaveLength(2);
  expect(fs.readdirSync(base)).toHaveLength(7);
  retention.finishRun(active, 2000);
  retention.pruneRuns(base, "summary");
  expect(fs.existsSync(active)).toBe(true);
  expect(fs.existsSync(secondActive)).toBe(true);
  expect(fs.readdirSync(base)).toHaveLength(6);
});

test("dead-process ownership can expire while unknown paths and symlink targets remain untouched", () => {
  const base = temporaryDirectory();
  const outside = temporaryDirectory();
  const orphan = retention.createRunDirectory(base, "run-", "summary");
  const marker = path.join(orphan, retention.MARKER);
  fs.writeFileSync(
    marker,
    JSON.stringify({ ...retention.metadata(orphan), pid: 2147483647, startedAt: 1 }),
  );
  const unknown = path.join(base, "run-unowned");
  fs.mkdirSync(unknown);
  fs.writeFileSync(path.join(unknown, "personal.txt"), "KEEP_UNKNOWN");
  fs.writeFileSync(path.join(outside, "summary.json"), "KEEP_OUTSIDE");
  fs.symlinkSync(outside, path.join(base, "run-external"), "dir");
  const nested = completed(base, -1);
  fs.symlinkSync(outside, path.join(nested, "linked-artifacts"), "dir");
  Array.from({ length: 6 }, (_, index) => completed(base, index));
  retention.pruneRuns(base, "summary");
  expect(fs.existsSync(orphan)).toBe(false);
  expect(fs.existsSync(nested)).toBe(true);
  expect(fs.readFileSync(path.join(unknown, "personal.txt"), "utf8")).toBe("KEEP_UNKNOWN");
  expect(fs.readFileSync(path.join(outside, "summary.json"), "utf8")).toBe("KEEP_OUTSIDE");
  expect(fs.lstatSync(path.join(base, "run-external")).isSymbolicLink()).toBe(true);
  expect(() => retention.pruneRuns(path.join(base, "run-external"), "summary")).toThrow();
});

test("old report folders use their completion modification time and stable ties, leaving unrelated directories alone", () => {
  const base = temporaryDirectory();
  for (let index = 0; index < 7; index += 1) {
    const run = path.join(base, `vitest-old00${index}`);
    fs.mkdirSync(run);
    fs.writeFileSync(path.join(run, "summary.json"), JSON.stringify([emptyReport("Vitest")]));
    fs.utimesSync(run, 1000, 1000 + index);
  }
  const unknown = path.join(base, "notes");
  fs.mkdirSync(unknown);
  retention.pruneRuns(base, "summary", { allowLegacy: true });
  expect(fs.readdirSync(base).sort()).toEqual([
    "notes",
    ...Array.from({ length: 5 }, (_, index) => `vitest-old00${index + 2}`),
  ]);
});

test("flat Playwright artifacts migrate as one complete legacy run with stable last-failed state", () => {
  const root = temporaryDirectory();
  const base = retention.historyBase(root, "test-results");
  for (const name of ["test-one-chromium", "test-two-chromium"]) {
    fs.mkdirSync(path.join(base, name));
    fs.writeFileSync(path.join(base, name, "trace.zip"), playwrightTrace());
    fs.writeFileSync(path.join(base, name, "error-context.md"), `CONTEXT_${name}`);
  }
  fs.writeFileSync(path.join(base, ".last-run.json"), '{"failedTests":["failed-id"]}');
  const legacy = retention.pruneHistory(root).legacy;
  expect(legacy).toBeTruthy();
  expect(fs.readFileSync(path.join(legacy, "test-one-chromium/trace.zip"))).toEqual(
    playwrightTrace(),
  );
  expect(fs.readFileSync(path.join(legacy, "test-two-chromium/error-context.md"), "utf8")).toBe(
    "CONTEXT_test-two-chromium",
  );
  expect(fs.readFileSync(path.join(base, ".last-run.json"), "utf8")).toBe(
    fs.readFileSync(path.join(legacy, ".last-run.json"), "utf8"),
  );
  expect(retention.pruneHistory(root).legacy).toBeUndefined();
  const time = retention.metadata(legacy).finishedAt;
  for (let index = 0; index < 5; index += 1) {
    const run = completed(base, index, "artifacts");
    retention.finishRun(run, time + index + 1);
  }
  retention.pruneHistory(root);
  expect(fs.existsSync(legacy)).toBe(false);
  expect(
    JSON.parse(fs.readFileSync(path.join(base, ".last-run.json"), "utf8")).failedTests,
  ).toEqual(["failed-id"]);
});

test("legacy migration never claims personal images, arbitrary trace folders or symlinked history roots", () => {
  const root = temporaryDirectory();
  const base = retention.historyBase(root, "test-results");
  const personal = path.join(base, "personal-images");
  const custom = path.join(base, "custom-trace-chromium");
  fs.mkdirSync(personal);
  fs.mkdirSync(custom);
  fs.writeFileSync(path.join(personal, "photo.png"), "PERSONAL_PHOTO");
  fs.writeFileSync(path.join(custom, "trace.zip"), "CUSTOM_ZIP_NOT_PLAYWRIGHT");
  fs.writeFileSync(path.join(custom, "error-context.md"), "CUSTOM_CONTEXT");
  expect(retention.pruneHistory(root).legacy).toBeUndefined();
  expect(fs.readFileSync(path.join(personal, "photo.png"), "utf8")).toBe("PERSONAL_PHOTO");
  expect(fs.readFileSync(path.join(custom, "trace.zip"), "utf8")).toBe("CUSTOM_ZIP_NOT_PLAYWRIGHT");
  const otherRoot = temporaryDirectory();
  const outside = temporaryDirectory();
  fs.symlinkSync(outside, path.join(otherRoot, "test-reports"), "dir");
  expect(() => retention.pruneHistory(otherRoot)).toThrow();
  fs.symlinkSync(outside, path.join(otherRoot, "test-results"), "dir");
  expect(() => retention.playwrightOutput(otherRoot)).toThrow();
});

test("custom report bases prune only owned runs and preserve unrelated report-shaped sibling directories", () => {
  const root = temporaryDirectory();
  const custom = temporaryDirectory();
  for (let index = 0; index < 7; index += 1) {
    const unknown = path.join(custom, `run-unowned-${index}`);
    fs.mkdirSync(unknown);
    fs.writeFileSync(path.join(unknown, "summary.json"), `UNOWNED_${index}`);
  }
  const run = createReportDirectory(root, "run-", custom);
  retention.finishReportDirectory(root, run);
  for (let index = 0; index < 7; index += 1)
    expect(fs.readFileSync(path.join(custom, `run-unowned-${index}`, "summary.json"), "utf8")).toBe(
      `UNOWNED_${index}`,
    );
  expect(fs.existsSync(path.join(root, "test-results"))).toBe(false);
});

test("unowned summary folders require a valid original report schema, never just log or JSON filenames", () => {
  const root = temporaryDirectory();
  const base = retention.historyBase(root, "test-reports/summary");
  for (const name of ["run-custom", "run-log000"]) fs.mkdirSync(path.join(base, name));
  fs.writeFileSync(path.join(base, "run-custom/node.json"), "INVALID_JSON");
  fs.writeFileSync(path.join(base, "run-log000/node-full.log"), "PERSONAL_LOG");
  for (let index = 0; index < 7; index += 1) completed(base, index);
  retention.pruneHistory(root);
  expect(fs.readFileSync(path.join(base, "run-custom/node.json"), "utf8")).toBe("INVALID_JSON");
  expect(fs.readFileSync(path.join(base, "run-log000/node-full.log"), "utf8")).toBe("PERSONAL_LOG");
});

test("Playwright output is unique, scoped last-failed state stays stable, and explicit caller overrides win", () => {
  const root = temporaryDirectory();
  const old = path.join(root, "test-results/sklad-items");
  fs.mkdirSync(old, { recursive: true });
  fs.writeFileSync(path.join(old, ".last-run.json"), '{"failedTests":["previous-failure"]}');
  vi.stubEnv("PLAYWRIGHT_LAST_RUN_OUTPUT_FILE", "");
  const first = retention.playwrightOutput(root, "sklad-items");
  const stable = process.env.PLAYWRIGHT_LAST_RUN_OUTPUT_FILE;
  const second = retention.playwrightOutput(root, "sklad-items");
  expect(first).toBe(second);
  expect(path.basename(first)).toBe("artifacts");
  expect(fs.existsSync(path.dirname(first))).toBe(false);
  expect(stable).toBe(path.join(root, "test-results/.last-run-sklad-items.json"));
  expect(JSON.parse(fs.readFileSync(stable, "utf8")).failedTests).toEqual(["previous-failure"]);
  expect(process.env.PLAYWRIGHT_LAST_RUN_OUTPUT_FILE).toBe(stable);
  vi.stubEnv("PLAYWRIGHT_LAST_RUN_OUTPUT_FILE", "/caller/chosen.json");
  retention.playwrightOutput(root, "design-system");
  expect(process.env.PLAYWRIGHT_LAST_RUN_OUTPUT_FILE).toBe("/caller/chosen.json");
  expect(retention.managedArtifactRun(root, path.join(root, "custom-output"))).toBeUndefined();
});

test("separate Node config evaluations inherit one parent output path while a fresh invocation gets a new run", () => {
  const root = temporaryDirectory();
  const helper = require.resolve("../../../../scripts/test-reporters/retention.cjs");
  const child = `const h=require(${JSON.stringify(helper)});process.stdout.write(h.playwrightOutput(${JSON.stringify(root)},'default'));`;
  const parent = `const h=require(${JSON.stringify(helper)});const p=require('node:child_process');const output=h.playwrightOutput(${JSON.stringify(root)},'default');const child=p.spawnSync(process.execPath,['-e',${JSON.stringify(child)}],{env:process.env,encoding:'utf8'});if(child.status!==0)throw new Error(child.stderr);process.stdout.write(JSON.stringify({output,child:child.stdout}));`;
  const env = { ...process.env };
  delete env.CHEF_PLAYWRIGHT_OUTPUT_DEFAULT;
  const first = spawnSync(process.execPath, ["-e", parent], {
    env,
    encoding: "utf8",
    timeout: 10000,
  });
  expect(first.status, first.stderr).toBe(0);
  const initial = JSON.parse(first.stdout);
  expect(initial.child).toBe(initial.output);
  const next = spawnSync(process.execPath, ["-e", parent], {
    env,
    encoding: "utf8",
    timeout: 10000,
  });
  expect(next.status, next.stderr).toBe(0);
  expect(JSON.parse(next.stdout).output).not.toBe(initial.output);
  expect(fs.existsSync(path.dirname(initial.output))).toBe(false);
});

test("watch retention completes each run and external child reporters leave parent ownership active", () => {
  const root = temporaryDirectory();
  vi.stubEnv("CHEF_TEST_REPORT_FILE", "");
  const logger = { log: vi.fn(), error: vi.fn() };
  const reporter = new VitestReporter();
  reporter.onInit({ config: { root }, logger });
  const runs = [];
  for (let index = 0; index < 7; index += 1) {
    reporter.onTestRunStart();
    reporter.onUserConsoleLog({ type: "stderr", content: `warning_${index}` });
    runs.push(reporter.directory);
    reporter.onTestRunEnd([], [], "passed");
  }
  expect(fs.readdirSync(path.join(root, "test-reports/summary"))).toHaveLength(5);
  expect(fs.existsSync(runs[0])).toBe(false);
  expect(fs.existsSync(runs[6])).toBe(true);
  const parent = createReportDirectory(root);
  vi.stubEnv("CHEF_TEST_REPORT_FILE", path.join(parent, "vitest.json"));
  reporter.onTestRunStart();
  reporter.onTestRunEnd([], [], "passed");
  expect(retention.metadata(parent).state).toBe("active");
  expect(logger.error).not.toHaveBeenCalled();
});

test("combined wrapper completes ownership after both runners and preserves failures through cleanup", () => {
  const root = temporaryDirectory();
  const base = retention.historyBase(root, "test-reports/summary");
  Array.from({ length: 6 }, (_, index) => completed(base, index));
  vi.spyOn(console, "log").mockImplementation(() => {});
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  let calls = 0;
  let run;
  const spawn = vi.fn((command, args, options) => {
    run = path.dirname(options.env.CHEF_TEST_REPORT_FILE);
    expect(retention.metadata(run).state).toBe("active");
    fs.writeSync(options.stdio[1], `FULL_WRAPPER_${calls}`);
    const report = {
      ...emptyReport(calls ? "Vitest" : "Node.js"),
      total: 1,
      failed: 1,
      failures: [{ name: "known failure", reason: "assertion", details: "FULL_FAILURE_DETAIL" }],
    };
    fs.writeFileSync(options.env.CHEF_TEST_REPORT_FILE, JSON.stringify(report));
    calls += 1;
    return { status: 1 };
  });
  expect(
    runCommands(
      ["node", "vitest"].map((runner) => ({
        runner,
        root,
        command: "fixture",
        args: runner === "node" ? ["--test"] : ["vitest", "run"],
      })),
      spawn,
    ),
  ).toBe(1);
  expect(calls).toBe(2);
  expect(retention.metadata(run).state).toBe("completed");
  expect(fs.readdirSync(base)).toHaveLength(5);
  expect(fs.readFileSync(path.join(run, "vitest-full.log"), "utf8")).toContain("FULL_WRAPPER_1");
  expect(fs.readFileSync(path.join(run, "summary.json"), "utf8")).toContain("FULL_FAILURE_DETAIL");
  expect(errors).not.toHaveBeenCalled();
});

test("fake Playwright context retains complete per-run failure artifacts without starting a runner or browser", () => {
  const root = temporaryDirectory();
  vi.stubEnv("CHEF_TEST_REPORT_FILE", "");
  vi.stubEnv("PLAYWRIGHT_LAST_RUN_OUTPUT_FILE", "");
  vi.spyOn(console, "log").mockImplementation(() => {});
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const runs = [];
  for (let index = 0; index < 7; index += 1) {
    vi.stubEnv("CHEF_PLAYWRIGHT_OUTPUT_DEFAULT", "");
    const output = retention.playwrightOutput(root);
    const reporter = new PlaywrightReporter();
    const attachment = path.join(output, "fixture/trace.zip");
    const test = {
      titlePath: () => ["fixture failure"],
      location: { file: "fixture.spec.js", line: 2 },
      expectedStatus: "passed",
      outcome: () => "unexpected",
      results: [
        {
          status: "failed",
          errors: [{ message: "FULL_PLAYWRIGHT_ERROR" }],
          attachments: [{ name: "trace", path: attachment }],
        },
      ],
    };
    reporter.onBegin(
      { configFile: path.join(root, "playwright.config.js"), projects: [{ outputDir: output }] },
      { allTests: () => [test] },
    );
    fs.mkdirSync(path.dirname(attachment), { recursive: true });
    fs.writeFileSync(attachment, `FULL_TRACE_${index}`);
    runs.push(path.dirname(output));
    reporter.onTestEnd(test, test.results[0]);
    expect(reporter.onEnd({ status: "failed" })).toBeUndefined();
  }
  expect(
    fs.readdirSync(path.join(root, "test-results")).filter((name) => name.startsWith("run-")),
  ).toHaveLength(5);
  expect(fs.existsSync(runs[0])).toBe(false);
  expect(fs.existsSync(runs[6])).toBe(true);
  expect(fs.readFileSync(path.join(runs[6], "artifacts/fixture/trace.zip"), "utf8")).toBe(
    "FULL_TRACE_6",
  );
  expect(errors).not.toHaveBeenCalled();
});
