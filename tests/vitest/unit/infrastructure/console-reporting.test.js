import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { afterEach, expect, test, vi } from "vitest";

const require = createRequire(import.meta.url);
const { ConsoleDiagnostics } = require("../../../../scripts/test-reporters/diagnostics.cjs");
const ChefVitestReporter = require("../../../../scripts/test-reporters/vitest.cjs");
const { fromModules } = ChefVitestReporter;
const { formatReports, emptyReport } = require("../../../../scripts/test-reporters/report.cjs");
const nodeReporter = require("../../../../scripts/test-reporters/node.cjs");
const { runCommands } = require("../../../../scripts/test.js");
const temporaryDirectories = [];

function temporaryDirectory() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "chef-console-test-"));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0))
    fs.rmSync(directory, { recursive: true, force: true });
});

test("diagnostics count individual calls, distinguish different issues and retain all original details", () => {
  const diagnostics = new ConsoleDiagnostics();
  const first = "Invalid heading nesting\n  <Dialog>\n>   <h2>\n  PRIVATE_TREE_A";
  const second = "Invalid heading nesting\n  <OtherDialog>\n>   <h2>\n  PRIVATE_TREE_B";
  diagnostics.add({ type: "stderr", content: first, origin: "PRIVATE_ORIGIN_A" });
  diagnostics.add({ type: "stderr", content: second, origin: "PRIVATE_ORIGIN_B" });
  diagnostics.add({ type: "stderr", content: "MUI: out-of-range value 0" });
  diagnostics.add({ type: "stderr", content: "MUI: out-of-range value 1" });
  diagnostics.add({ type: "stdout", content: "undefined\n", size: 3 });
  diagnostics.add({ type: "stdout", content: "undefined\n", size: 20 });
  diagnostics.add({ type: "stdout", content: "undefined\n", size: 20 });
  const groups = diagnostics.summary();
  expect(groups).toHaveLength(4);
  expect(groups[0]).toEqual({ type: "stderr", message: "Invalid heading nesting", count: 2 });
  expect(groups[3].count).toBe(3);
  expect(diagnostics.logs.map(({ content }) => content)).toContain(first);
  expect(diagnostics.logs.map(({ content }) => content)).toContain(second);
  expect(diagnostics.logs[1].origin).toBe("PRIVATE_ORIGIN_B");
  const text = formatReports([{ ...emptyReport("Vitest"), diagnostics: groups }]);
  expect(text).toContain("[×2] Invalid heading nesting");
  expect(text).toContain("value 0");
  expect(text).toContain("value 1");
  expect(text).not.toContain("PRIVATE_");
});

function moduleFixture(tests = [], errors = [], suites = []) {
  return {
    moduleId: "fixture.test.js",
    state: () => "failed",
    errors: () => errors,
    children: { allTests: () => tests.values(), allSuites: () => suites.values() },
  };
}

test("public Vitest results preserve assertion, hook and unhandled errors independently of console diagnostics", () => {
  const failure = new Error("Assertion failed\nPRIVATE_ASSERTION_STACK");
  const module = moduleFixture(
    [
      {
        fullName: "failed assertion",
        location: { line: 9 },
        options: {},
        result: () => ({ state: "failed", errors: [failure] }),
      },
      { fullName: "pending", options: {}, result: () => ({ state: "pending" }) },
      { fullName: "todo", options: { mode: "todo" }, result: () => ({ state: "skipped" }) },
    ],
    [new Error("Module initialization failed")],
    [{ errors: () => [new Error("afterAll failed")] }],
  );
  const report = fromModules([module], [new Error("Unhandled rejection")], "failed");
  expect([report.total, report.failed, report.cancelled, report.todo]).toEqual([3, 1, 1, 1]);
  expect(report.failures[0].details[0]).toBe(failure);
  expect(report.errors.map(({ message }) => message)).toEqual([
    "Module initialization failed",
    "afterAll failed",
    "Unhandled rejection",
  ]);
  const text = formatReports([report]);
  expect(text).toContain("failed assertion");
  expect(text).toContain("Unhandled rejection");
  expect(text).not.toContain("PRIVATE_ASSERTION_STACK");
  expect(fromModules([], [], "interrupted").errors[0].message).toContain("прерван");
});

test("watch runs create separate artifacts and reset diagnostics without discarding earlier raw logs", () => {
  vi.stubEnv("CHEF_TEST_REPORT_FILE", "");
  const root = temporaryDirectory();
  const reporter = new ChefVitestReporter();
  const logger = { log: vi.fn(), error: vi.fn() };
  reporter.onInit({ config: { root }, logger });
  reporter.onTestRunStart();
  reporter.onUserConsoleLog({
    type: "stderr",
    content: "first warning\n  at PRIVATE_FIRST_STACK",
    taskId: "first",
  });
  reporter.onTestRunEnd([], [], "passed");
  const first = reporter.directory;
  reporter.onTestRunStart();
  reporter.onUserConsoleLog({ type: "stdout", content: "second run" });
  reporter.onTestRunEnd([], [], "passed");
  expect(reporter.directory).not.toBe(first);
  const previous = JSON.parse(fs.readFileSync(path.join(first, "vitest-console.json"), "utf8"));
  expect(previous[0].content).toContain("PRIVATE_FIRST_STACK");
  const current = JSON.parse(fs.readFileSync(path.join(reporter.directory, "vitest.json"), "utf8"));
  expect(current.diagnostics).toEqual([{ type: "stdout", message: "second run", count: 1 }]);
  expect(logger.error).not.toHaveBeenCalled();
});

test("the combined wrapper consumes grouped diagnostics and never turns an unhandled runner error into success", () => {
  const directory = temporaryDirectory();
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const spawn = vi.fn((command, args, options) => {
    expect(args.some((arg) => arg.includes("test-reporters/vitest.cjs"))).toBe(true);
    fs.writeSync(options.stdio[1], "PRIVATE_RUNNER_LOG");
    fs.writeFileSync(
      options.env.CHEF_TEST_REPORT_FILE,
      JSON.stringify({
        ...emptyReport("Vitest"),
        total: 1,
        passed: 1,
        errors: [{ message: "Unhandled fixture error", details: "PRIVATE_ERROR_STACK" }],
        diagnostics: [{ type: "stderr", message: "MUI warning", count: 8 }],
      }),
    );
    return { status: 1 };
  });
  expect(
    runCommands(
      [{ runner: "vitest", root: process.cwd(), command: "fixture", args: ["vitest", "run"] }],
      spawn,
      { directory },
    ),
  ).toBe(1);
  const output = log.mock.calls.flat().join("\n");
  expect(output).toContain("[×8] MUI warning");
  expect(output).toContain("Unhandled fixture error");
  expect(output).not.toContain("PRIVATE_");
});

test("legacy Node console events aggregate without changing the test summary or losing raw messages", async () => {
  const directory = temporaryDirectory();
  const output = path.join(directory, "node.json");
  vi.stubEnv("CHEF_TEST_REPORT_FILE", output);
  async function* events() {
    yield { type: "test:stderr", data: { message: "warning\n  at PRIVATE_NODE_STACK\n" } };
    yield { type: "test:stderr", data: { message: "warning\n  at PRIVATE_OTHER_STACK\n" } };
    yield {
      type: "test:summary",
      data: { counts: { tests: 1, passed: 0, failed: 1, skipped: 0, cancelled: 0, todo: 0 } },
    };
  }
  let raw = "";
  for await (const chunk of nodeReporter(events())) raw += chunk;
  expect(raw).toContain("PRIVATE_NODE_STACK");
  expect(raw).toContain("PRIVATE_OTHER_STACK");
  const report = JSON.parse(fs.readFileSync(output, "utf8"));
  expect(report.failed).toBe(1);
  expect(report.diagnostics).toEqual([{ type: "stderr", message: "warning", count: 2 }]);
});

test("Node warning chunks group changing process IDs and source paths without printing continuation lines", () => {
  const diagnostics = new ConsoleDiagnostics();
  for (const [pid, file] of [
    [111, "/private/one.mjs"],
    [222, "/private/two.mjs"],
  ]) {
    const warning = `(node:${pid}) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file://${file} is not specified and it doesn't parse as CommonJS.\nReparsing as ES module because module syntax was detected. This incurs a performance overhead.\nTo eliminate this warning, add "type": "module" to /private/package.json.\n(Use \u0060node --trace-warnings ...\u0060 to show where the warning was created)\n`;
    for (let offset = 0; offset < warning.length; offset += 17)
      diagnostics.addNode({ type: "stderr", file, content: warning.slice(offset, offset + 17) });
  }
  diagnostics.addNode({ type: "stderr", content: "Unexpected independent error\n" });
  diagnostics.addNode({ type: "stdout", content: "undefined\nundefined\n" });
  diagnostics.finishNode();
  const groups = diagnostics.summary();
  expect(groups).toHaveLength(3);
  expect(groups[0].message).toContain("[MODULE_TYPELESS_PACKAGE_JSON]");
  expect(groups[0].count).toBe(2);
  expect(groups[1].message).toBe("Unexpected independent error");
  expect(groups[2]).toEqual({ type: "stdout", message: "undefined", count: 2 });
  expect(JSON.stringify(diagnostics.logs)).toContain("node:111");
  expect(formatReports([{ ...emptyReport("Node.js"), diagnostics: groups }])).not.toContain(
    "/private/",
  );
});

test("real isolated Vitest preserves repeated warnings, raw trees, assertion failures and unhandled errors", () => {
  const directory = temporaryDirectory();
  const vitestRoot = path.dirname(require.resolve("vitest/package.json"));
  const reporter = path.resolve("scripts/test-reporters/vitest.cjs");
  const entry = pathToFileURL(path.join(vitestRoot, "dist/index.js")).href;
  fs.writeFileSync(
    path.join(directory, "fixture.test.mjs"),
    `
    import { test, expect } from ${JSON.stringify(entry)};
    test('assertion fixture', () => {
      console.error('MUI: repeated fixture warning\\n  <Dialog>\\n>   <h2>\\n  PRIVATE_TREE_ONE');
      console.error('MUI: repeated fixture warning\\n  <OtherDialog>\\n>   <h2>\\n  PRIVATE_TREE_TWO');
      console.log(undefined); console.log(undefined);
      expect(1).toBe(2);
    });
    test('unhandled fixture', async () => {
      setTimeout(() => { throw new Error('UNHANDLED_FIXTURE'); }, 0);
      await new Promise(resolve => setTimeout(resolve, 30));
    });
  `,
  );
  const config = path.join(directory, "vitest.config.mjs");
  fs.writeFileSync(
    config,
    `export default { test: { root: ${JSON.stringify(directory)}, include: ['fixture.test.mjs'], reporters: [${JSON.stringify(reporter)}], includeTaskLocation: true, printConsoleTrace: true, maxWorkers: 1, fileParallelism: false } };`,
  );
  const env = { ...process.env };
  delete env.CHEF_TEST_REPORT_FILE;
  const result = spawnSync(
    process.execPath,
    [path.join(vitestRoot, "vitest.mjs"), "run", "--config", config],
    { cwd: directory, env, encoding: "utf8", timeout: 30000 },
  );
  expect(result.error).toBeUndefined();
  const output = stripVTControlCharacters(result.stdout + result.stderr);
  expect(result.status, output).toBe(1);
  expect(output).toContain("[×2] MUI: repeated fixture warning");
  expect(output).toContain("[×2] undefined");
  expect(output).toContain("assertion fixture");
  expect(output).toContain("UNHANDLED_FIXTURE");
  expect(output).not.toContain("PRIVATE_TREE_");
  const base = path.join(directory, "test-reports/summary");
  const run = path.join(base, fs.readdirSync(base)[0]);
  const report = JSON.parse(fs.readFileSync(path.join(run, "vitest.json"), "utf8"));
  expect([report.total, report.passed, report.failed]).toEqual([2, 1, 1]);
  expect(report.errors.some(({ message }) => message.includes("UNHANDLED_FIXTURE"))).toBe(true);
  expect(report.failures[0].details[0].stack).toBeTruthy();
  const raw = fs.readFileSync(path.join(run, "vitest-full.log"), "utf8");
  expect(raw).toContain("PRIVATE_TREE_ONE");
  expect(raw).toContain("PRIVATE_TREE_TWO");
  expect(raw).toContain("AssertionError");
  const logs = JSON.parse(fs.readFileSync(path.join(run, "vitest-console.json"), "utf8"));
  expect(logs.filter(({ type }) => type === "stderr")).toHaveLength(2);
  expect(logs.find(({ type }) => type === "stderr").origin).toBeTruthy();
}, 40000);

test("real isolated Node reporter counts repeated console calls and preserves assertion failures", () => {
  const directory = temporaryDirectory();
  const fixture = path.join(directory, "fixture.test.cjs");
  const output = path.join(directory, "node.json");
  fs.writeFileSync(
    fixture,
    `
    const { test } = require('node:test');
    const assert = require('node:assert/strict');
    test('node assertion fixture', () => {
      console.error('Node fixture warning\\n  at PRIVATE_NODE_ONE');
      console.error('Node fixture warning\\n  at PRIVATE_NODE_TWO');
      console.log(undefined); console.log(undefined);
      assert.equal(1, 2);
    });
  `,
  );
  const result = spawnSync(
    process.execPath,
    ["--test", `--test-reporter=${path.resolve("scripts/test-reporters/node.cjs")}`, fixture],
    {
      cwd: directory,
      env: { ...process.env, CHEF_TEST_REPORT_FILE: output },
      encoding: "utf8",
      timeout: 10000,
    },
  );
  expect(result.error).toBeUndefined();
  expect(result.status, result.stdout + result.stderr).toBe(1);
  const report = JSON.parse(fs.readFileSync(output, "utf8"));
  expect([report.total, report.passed, report.failed]).toEqual([1, 0, 1]);
  expect(report.failures.some(({ name }) => name === "node assertion fixture")).toBe(true);
  expect(report.diagnostics).toContainEqual({
    type: "stderr",
    message: "Node fixture warning",
    count: 2,
  });
  expect(report.diagnostics).toContainEqual({ type: "stdout", message: "undefined", count: 2 });
  expect(result.stdout).toContain("PRIVATE_NODE_ONE");
  expect(result.stdout).toContain("PRIVATE_NODE_TWO");
  expect(formatReports([report])).toContain("[×2] Node fixture warning");
  expect(formatReports([report])).not.toContain("PRIVATE_NODE_");
});
