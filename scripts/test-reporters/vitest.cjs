const fs = require("node:fs");
const path = require("node:path");
const { inspect, styleText } = require("node:util");
const { ConsoleDiagnostics } = require("./diagnostics.cjs");
const {
  emptyReport,
  reason,
  line,
  formatReports,
  createReportDirectory,
  finishReportDirectory,
} = require("./report.cjs");

function json(value) {
  return JSON.stringify(
    value,
    (key, entry) =>
      entry instanceof Error
        ? {
            ...entry,
            name: entry.name,
            message: entry.message,
            stack: entry.stack,
            cause: entry.cause,
          }
        : entry,
    2,
  );
}

function fromModules(modules, errors, endReason) {
  const report = emptyReport("Vitest");
  for (const module of modules) {
    for (const test of module.children.allTests()) {
      report.total += 1;
      const result = test.result();
      if (result.state === "passed") report.passed += 1;
      else if (result.state === "failed") {
        report.failed += 1;
        report.failures.push({
          name: test.fullName,
          file: module.moduleId,
          line: test.location?.line,
          reason: reason(result.errors?.[0]),
          details: result.errors,
        });
      } else if (result.state === "skipped") {
        if (test.options.mode === "todo") report.todo += 1;
        else report.skipped += 1;
      } else report.cancelled += 1;
    }
    for (const suite of [module, ...module.children.allSuites()]) {
      for (const error of suite.errors())
        report.errors.push({ message: reason(error), file: module.moduleId, details: error });
    }
    if (["queued", "pending"].includes(module.state()) && !module.errors().length)
      report.errors.push({
        message: `Файл не завершён: ${module.moduleId}`,
        file: module.moduleId,
      });
  }
  for (const error of errors) report.errors.push({ message: reason(error), details: error });
  if (endReason !== "passed" && !report.failed && !report.cancelled && !report.errors.length)
    report.errors.push({
      message:
        endReason === "interrupted"
          ? "Запуск Vitest прерван"
          : "Vitest завершился с ошибкой вне отдельных тестов",
    });
  return report;
}

class ChefVitestReporter {
  onInit(context) {
    this.context = context;
    this.root = context.config.root;
    this.finished = false;
    this.reset();
  }

  reset() {
    this.diagnostics = new ConsoleDiagnostics();
    this.directory = undefined;
    this.persistenceError = undefined;
  }

  onTestRunStart() {
    this.reset();
    this.finished = false;
    this.prepare();
    this.context.logger.log(styleText("cyan", "Запуск Vitest…"));
  }

  prepare() {
    if (this.directory || this.persistenceError) return;
    try {
      this.output = process.env.CHEF_TEST_REPORT_FILE;
      this.directory = this.output
        ? path.dirname(this.output)
        : createReportDirectory(this.root, "vitest-");
      this.output ||= path.join(this.directory, "vitest.json");
      this.logFile = path.join(
        this.directory,
        process.env.CHEF_TEST_REPORT_FILE ? "vitest-details.log" : "vitest-full.log",
      );
      fs.mkdirSync(this.directory, { recursive: true });
      fs.writeFileSync(this.logFile, "");
    } catch (error) {
      this.persistenceError = error;
    }
  }

  onUserConsoleLog(log) {
    this.prepare();
    this.diagnostics.add(log);
    if (!this.persistenceError) {
      try {
        fs.appendFileSync(
          this.logFile,
          `[${log.type}] ${log.taskId || ""}\n${log.content}${log.origin ? `\n${log.origin}` : ""}\n`,
        );
      } catch (error) {
        this.persistenceError = error;
      }
    }
  }

  onTestRunEnd(modules, errors, endReason) {
    this.prepare();
    const report = fromModules(modules, errors, endReason);
    report.diagnostics = this.diagnostics.summary();
    if (!this.persistenceError) {
      try {
        fs.appendFileSync(
          this.logFile,
          `\n${inspect(report, { depth: null, colors: false, maxStringLength: Infinity, maxArrayLength: Infinity })}\n`,
        );
        fs.writeFileSync(
          path.join(this.directory, "vitest-console.json"),
          json(this.diagnostics.logs),
        );
        fs.writeFileSync(this.output, json(report));
        if (!process.env.CHEF_TEST_REPORT_FILE)
          fs.writeFileSync(path.join(this.directory, "summary.json"), json([report]));
      } catch (error) {
        this.persistenceError = error;
      }
    }
    if (this.persistenceError) {
      const message = `Не удалось сохранить подробности Vitest: ${line(this.persistenceError.message)}`;
      report.errors.push({ kind: "report-persistence", message });
      this.context.logger.error(message);
      process.exitCode = 1;
    }
    if (!process.env.CHEF_TEST_REPORT_FILE && this.directory) {
      try {
        finishReportDirectory(this.root, this.directory);
      } catch (error) {
        this.context.logger.error(`Не удалось очистить историю тестов: ${line(error.message)}`);
      }
    }
    if (!process.env.CHEF_TEST_REPORT_FILE)
      this.context.logger.log(
        formatReports([report], {
          root: this.root,
          directory: this.persistenceError ? undefined : this.directory,
          style: styleText,
        }),
      );
    this.finished = true;
  }

  onWatcherStart() {
    this.context.logger.log("Наблюдение Vitest: ожидание изменений (q — выход).");
  }

  onProcessTimeout() {
    this.context.logger.error("Vitest: превышено время завершения процесса; см. подробный журнал.");
  }
}

module.exports = ChefVitestReporter;
module.exports.fromModules = fromModules;
