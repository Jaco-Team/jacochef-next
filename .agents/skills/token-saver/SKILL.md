---
name: token-saver
description: Keep Chef agent work concise and avoid redundant repository reads and command output.
---

# Token-efficient Chef work

- Search with `rg` before reading large files; read the affected flow and relevant contracts.
- Reuse evidence already collected unless the source changed. Batch independent reads.
- Keep status updates and final replies concise; never echo patches or file bodies unless requested.
- Run the verification required by the task and repository rules. Efficiency must not suppress necessary checks or hide failures.
- Keep output bounded without hiding errors. If an optional output filter such as RTK removes needed details, bypass it for that command.
- Follow [repository instructions](../../../AGENTS.md); personal plugins and output filters are optional.
