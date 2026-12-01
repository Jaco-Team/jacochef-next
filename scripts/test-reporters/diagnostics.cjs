const { stripVTControlCharacters } = require("node:util");

function diagnosticMessage(content, type) {
  const text = stripVTControlCharacters(String(content)).trim();
  if (type !== "stderr") return text;
  const lines = text.split(/\r?\n/);
  // Component trees and call stacks describe a location, not a different issue.
  const detail = lines.findIndex(
    (entry, index) =>
      index > 0 &&
      (/^\s+at\s/.test(entry) ||
        /^\s*[>^]/.test(entry) ||
        /^\s{2,}</.test(entry) ||
        /^\s*\.\.\./.test(entry)),
  );
  return (detail < 0 ? text : lines.slice(0, detail).join("\n")).trim() || text;
}

class ConsoleDiagnostics {
  constructor() {
    this.logs = [];
    this.issues = new Map();
    this.nodeStreams = new Map();
  }

  add(log) {
    this.logs.push({ ...log });
    this.group(log);
  }

  group(log) {
    const type = log.type === "stderr" ? "stderr" : "stdout";
    const message = diagnosticMessage(log.content, type);
    const key = JSON.stringify([type, message]);
    const issue = this.issues.get(key) || { type, message, count: 0 };
    // With printConsoleTrace, Vitest's size is the byte length, not a call count.
    issue.count += 1;
    this.issues.set(key, issue);
  }

  addNode(log) {
    this.logs.push({ ...log });
    const key = JSON.stringify([log.type, log.file]);
    const stream = this.nodeStreams.get(key) || { ...log, content: "" };
    const lines = (stream.content + log.content).split(/\r?\n/);
    stream.content = lines.pop();
    this.nodeStreams.set(key, stream);
    for (const content of lines) this.nodeLine({ ...log, content });
  }

  nodeLine(log) {
    let content = log.content;
    if (!content.trim()) return;
    if (log.type === "stderr") {
      // node:test transports stream chunks, often splitting one warning into lines.
      // These continuations remain in the raw events, not separate issues.
      if (
        /^\s+at\s|^\s*[>^]|^\s{2,}<|^\(Use [`']?node --trace-|^Reparsing as ES module because module syntax was detected\.|^To eliminate this warning, add "type": "module"/.test(
          content,
        )
      )
        return;
      content = content.replace(/^\(node:\d+\)\s*/, "");
      if (/^\[MODULE_TYPELESS_PACKAGE_JSON\]/.test(content))
        content = content.replace(
          /Module type of .*? is not specified/,
          "Module type is not specified",
        );
    }
    this.group({ ...log, content });
  }

  finishNode() {
    for (const stream of this.nodeStreams.values()) {
      if (stream.content) this.nodeLine(stream);
    }
    this.nodeStreams.clear();
  }

  summary() {
    return [...this.issues.values()].map((issue) => ({ ...issue }));
  }
}

module.exports = { ConsoleDiagnostics };
