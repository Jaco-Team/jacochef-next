const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const LIMIT = 5;
const MARKER = ".chef-test-run.json";
const OWNER = "chef-test-history";
const RUN_NAME = /^(?:run|vitest|playwright)-[\w-]+$/;
let lastFinishedAt = 0;

function regular(filename) {
  try {
    return fs.lstatSync(filename).isFile();
  } catch {
    return false;
  }
}

function directory(filename) {
  try {
    return fs.lstatSync(filename).isDirectory();
  } catch {
    return false;
  }
}

function historyBase(root, relative) {
  let current = fs.realpathSync(root);
  for (const part of relative.split("/")) {
    current = path.join(current, part);
    if (fs.existsSync(current) && !directory(current))
      throw new Error(`Каталог истории не является обычной папкой: ${current}`);
    fs.mkdirSync(current, { recursive: true });
  }
  return current;
}

function writeMetadata(run, metadata) {
  const temporary = path.join(run, `${MARKER}.${process.pid}.${randomBytes(4).toString("hex")}`);
  fs.writeFileSync(temporary, JSON.stringify(metadata, null, 2), { flag: "wx" });
  fs.renameSync(temporary, path.join(run, MARKER));
}

function metadata(run) {
  const filename = path.join(run, MARKER);
  if (!regular(filename)) return undefined;
  try {
    const value = JSON.parse(fs.readFileSync(filename, "utf8"));
    if (
      value.owner !== OWNER ||
      value.version !== 1 ||
      !["summary", "artifacts"].includes(value.kind) ||
      !Number.isFinite(value.startedAt) ||
      !Number.isInteger(value.pid) ||
      value.pid <= 0 ||
      !["active", "completed"].includes(value.state) ||
      (value.state === "completed" && !Number.isFinite(value.finishedAt))
    )
      return undefined;
    return value;
  } catch {
    return undefined;
  }
}

function beginRun(run, kind) {
  if (!directory(run)) fs.mkdirSync(run, { recursive: true });
  if (!directory(run)) throw new Error(`Небезопасный каталог запуска: ${run}`);
  if (!metadata(run)) {
    if (fs.existsSync(path.join(run, MARKER)))
      throw new Error(`Неизвестный владелец истории: ${run}`);
    writeMetadata(run, {
      owner: OWNER,
      version: 1,
      kind,
      state: "active",
      pid: process.pid,
      startedAt: Date.now(),
    });
  }
  return run;
}

function createRunDirectory(base, prefix, kind) {
  if (fs.existsSync(base) && !directory(base))
    throw new Error(`Небезопасный каталог истории: ${base}`);
  fs.mkdirSync(base, { recursive: true });
  return beginRun(fs.mkdtempSync(path.join(base, prefix)), kind);
}

function finishRun(run, finishedAt = Math.max(Date.now(), lastFinishedAt + 1)) {
  if (!directory(run)) throw new Error(`Каталог запуска недоступен: ${run}`);
  const value = metadata(run);
  if (!value) throw new Error(`Не найден владелец истории: ${run}`);
  writeMetadata(run, { ...value, state: "completed", finishedAt });
  lastFinishedAt = Math.max(lastFinishedAt, finishedAt);
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

function containsSymlink(root) {
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) return true;
    if (entry.isDirectory() && containsSymlink(path.join(root, entry.name))) return true;
  }
  return false;
}

function runInfo(base, name, kind, allowLegacy) {
  if (!RUN_NAME.test(name)) return undefined;
  const run = path.join(base, name);
  if (!directory(run)) return undefined;
  const value = metadata(run);
  if (value) {
    if (value.kind !== kind) return undefined;
    return {
      run,
      name,
      active: value.state === "active" && alive(value.pid),
      time: value.finishedAt ?? value.startedAt,
    };
  }
  // Reports produced before retention was introduced have no ownership marker.
  if (!allowLegacy || kind !== "summary" || fs.existsSync(path.join(run, MARKER))) return undefined;
  if (!/^(?:run|vitest|playwright)-[A-Za-z0-9]{6}$/.test(name)) return undefined;
  const structured = (value) =>
    value &&
    ["Node.js", "Vitest", "Playwright"].includes(value.name) &&
    ["total", "passed", "failed", "skipped"].every(
      (key) => Number.isInteger(value[key]) && value[key] >= 0,
    ) &&
    Array.isArray(value.failures) &&
    Array.isArray(value.errors);
  const recognized = ["summary.json", "node.json", "vitest.json", "playwright.json"].some(
    (file) => {
      if (!regular(path.join(run, file))) return false;
      try {
        const value = JSON.parse(fs.readFileSync(path.join(run, file), "utf8"));
        return file === "summary.json"
          ? Array.isArray(value) && value.length > 0 && value.every(structured)
          : structured(value) ||
              (file === "vitest.json" &&
                Number.isInteger(value.numTotalTests) &&
                Array.isArray(value.testResults));
      } catch {
        return false;
      }
    },
  );
  if (!recognized) return undefined;
  return { run, name, active: false, time: fs.statSync(run).mtimeMs };
}

function pruneRuns(base, kind, { allowLegacy = false } = {}) {
  if (!fs.existsSync(base)) return { removed: [], kept: [], active: [] };
  if (!directory(base)) throw new Error(`Небезопасный каталог истории: ${base}`);
  const runs = fs
    .readdirSync(base)
    .map((name) => runInfo(base, name, kind, allowLegacy))
    .filter(Boolean);
  const completed = runs
    .filter((run) => !run.active)
    .sort((a, b) => b.time - a.time || b.name.localeCompare(a.name));
  const removed = [];
  for (const run of completed.slice(LIMIT)) {
    const current = runInfo(base, run.name, kind, allowLegacy);
    if (!current || current.active || containsSymlink(run.run)) continue;
    fs.rmSync(run.run, { recursive: true, force: true });
    removed.push(run.name);
  }
  return {
    removed,
    kept: completed.slice(0, LIMIT).map((run) => run.name),
    active: runs.filter((run) => run.active).map((run) => run.name),
  };
}

function legacyArtifactDirectory(run) {
  if (!directory(run) || containsSymlink(run)) return false;
  if (!/.+-(?:chromium|firefox|webkit)(?:-retry\d+)?$/.test(path.basename(run))) return false;
  if (!regular(path.join(run, "trace.zip")) || !regular(path.join(run, "error-context.md")))
    return false;
  // Positive evidence from Playwright's trace archive, rather than generic images.
  const archive = fs.readFileSync(path.join(run, "trace.zip"));
  return (
    archive.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) &&
    archive.includes(Buffer.from("test.trace"))
  );
}

function migrateLegacyArtifacts(base) {
  if (!directory(base)) return undefined;
  const legacy = fs
    .readdirSync(base)
    .filter((name) => !RUN_NAME.test(name) && legacyArtifactDirectory(path.join(base, name)));
  if (!legacy.length) return undefined;
  const finishedAt = Math.max(...legacy.map((name) => fs.statSync(path.join(base, name)).mtimeMs));
  const run = createRunDirectory(base, "run-legacy-", "artifacts");
  for (const name of legacy) {
    const source = path.join(base, name);
    const target = path.join(run, name);
    fs.renameSync(source, target);
    // Keep older scoped --last-failed state at its original stable location.
    if (regular(path.join(target, ".last-run.json"))) {
      fs.mkdirSync(source);
      fs.copyFileSync(path.join(target, ".last-run.json"), path.join(source, ".last-run.json"));
    }
  }
  if (regular(path.join(base, ".last-run.json")))
    fs.copyFileSync(path.join(base, ".last-run.json"), path.join(run, ".last-run.json"));
  finishRun(run, finishedAt);
  return run;
}

function pruneHistory(root) {
  const summary = historyBase(root, "test-reports/summary");
  const artifacts = historyBase(root, "test-results");
  const legacy = migrateLegacyArtifacts(artifacts);
  return {
    summary: pruneRuns(summary, "summary", { allowLegacy: true }),
    artifacts: pruneRuns(artifacts, "artifacts"),
    legacy,
  };
}

function finishReportDirectory(root, run) {
  if (!metadata(run) || metadata(run).kind !== "summary")
    throw new Error(`Не найден владелец истории: ${run}`);
  finishRun(run);
  const normalBase = path.join(fs.realpathSync(root), "test-reports", "summary");
  const isDefault = fs.realpathSync(path.dirname(run)) === normalBase;
  if (isDefault) historyBase(root, "test-reports/summary");
  const summary = pruneRuns(path.dirname(run), "summary", { allowLegacy: isDefault });
  if (!isDefault) return { summary };
  const artifacts = historyBase(root, "test-results");
  migrateLegacyArtifacts(artifacts);
  return { summary, artifacts: pruneRuns(artifacts, "artifacts") };
}

function playwrightOutput(root, scope = "default") {
  const physicalRoot = fs.realpathSync(root);
  const artifactBase = path.join(physicalRoot, "test-results");
  if (fs.existsSync(artifactBase) && !directory(artifactBase))
    throw new Error(`Небезопасный каталог истории: ${artifactBase}`);
  const key = `CHEF_PLAYWRIGHT_OUTPUT_${scope.replace(/[^a-z0-9]/gi, "_").toUpperCase()}`;
  let inherited;
  try {
    inherited = JSON.parse(process.env[key] || "null");
  } catch {}
  const valid =
    inherited?.root === physicalRoot &&
    inherited?.scope === scope &&
    typeof inherited.output === "string" &&
    path.basename(inherited.output) === "artifacts" &&
    path.dirname(path.dirname(inherited.output)) === path.join(physicalRoot, "test-results") &&
    RUN_NAME.test(path.basename(path.dirname(inherited.output)));
  if (!process.env.PLAYWRIGHT_LAST_RUN_OUTPUT_FILE) {
    const base = path.join(fs.realpathSync(root), "test-results");
    const stable = path.join(
      base,
      scope === "default" ? ".last-run.json" : `.last-run-${scope}.json`,
    );
    const previous = path.join(base, scope, ".last-run.json");
    if (scope !== "default" && !fs.existsSync(stable) && regular(previous)) {
      historyBase(root, "test-results");
      fs.copyFileSync(previous, stable);
    }
    process.env.PLAYWRIGHT_LAST_RUN_OUTPUT_FILE = stable;
  }
  if (valid) return inherited.output;
  const output = path.join(
    physicalRoot,
    "test-results",
    `run-${Date.now()}-${randomBytes(6).toString("hex")}`,
    "artifacts",
  );
  process.env[key] = JSON.stringify({ root: physicalRoot, scope, output });
  return output;
}

function managedArtifactRun(root, output) {
  if (typeof output !== "string") return undefined;
  const base = path.join(fs.realpathSync(root), "test-results");
  const run = path.dirname(path.resolve(output));
  if (
    path.basename(output) !== "artifacts" ||
    path.dirname(run) !== base ||
    !RUN_NAME.test(path.basename(run))
  )
    return undefined;
  historyBase(root, "test-results");
  return beginRun(run, "artifacts");
}

module.exports = {
  LIMIT,
  MARKER,
  historyBase,
  beginRun,
  createRunDirectory,
  finishRun,
  metadata,
  pruneRuns,
  pruneHistory,
  finishReportDirectory,
  playwrightOutput,
  managedArtifactRun,
  migrateLegacyArtifacts,
};

if (require.main === module) {
  try {
    const result = pruneHistory(process.cwd());
    console.log(
      `История тестов: сохранено до ${LIMIT} завершённых запусков в каждом каталоге; удалено отчётов ${result.summary.removed.length}, наборов артефактов ${result.artifacts.removed.length}. Активные запуски сохранены.`,
    );
  } catch (error) {
    console.error(`Не удалось очистить историю тестов: ${error.message}`);
    process.exitCode = 1;
  }
}
