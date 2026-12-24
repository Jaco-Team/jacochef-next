# AGENTS.md

## Mandatory Chat Output Rule

- Never print colored diffs, patch-tool diffs, patch contents, or code changes to chat unless the user explicitly asks to see them.
- Save code changes directly to files and keep chat to short status updates and concise outcomes.

## Mandatory Editing Execution Rule

- For any non-trivial file edit, prefer delegated silent-edit workflow over direct patch-style editing in the main agent flow.
- If a silent-editing skill or delegated worker/subagent mechanism is available, use it first for file modifications.
- The main agent must not use `apply_patch` or other patch-style file-edit tools directly for non-trivial edits when the delegated silent-edit path is available.
- Treat delegated silent edits as mandatory in this repository, not as a preference.
- Main chat must never contain patch hunks, added/removed lines, before/after snippets, or file-body excerpts unless the user explicitly asks for them.
- If a tool would expose patch contents in the main chat transcript, avoid that path when another safe file-edit path exists.
- Treat this as a workspace-level operating rule for all future sessions in this repository, not as a one-off preference.

## Start here

- After cloning, install dependencies with `npm ci`. See [README](README.md) for running Chef and Storybook, and the [documentation index](docs/README.md) for module and API references. Start at the affected route in `pages/`. The project instructions are checked in and work without personal agent configuration.

- Team tools, portable skills and optional plugin setup are indexed in [.agents/README.md](.agents/README.md). Use the [token-saver skill](.agents/skills/token-saver/SKILL.md) to keep reads and output focused while retaining required verification.

## Project Scope

- This repository uses `Next.js` with the `pages` router, `MUI`, and local Laravel API wrappers.
- Prefer existing project patterns over introducing new abstractions.
- When a page already has an established visual language, preserve it instead of redesigning it.
- Prefer focused changes inside the current module over broad refactors.
- In Reports cost breakdowns, display product volumes with exactly three decimal places and all monetary values, including purchase prices, with exactly two.

## Workflow

- Read the target page/component before editing.
- If delegated silent editing is unavailable, use a quiet file-writing tool and keep patch output out of chat.
- Read the surrounding module flow before changing behavior that crosses tabs, modals, or shared hooks/stores.
- Prefer focused changes in existing files over broad refactors.
- Do not remove existing behavior unless explicitly requested.
- If replacing a user flow, preserve the old capability elsewhere unless the user asked to remove it.
- Before using data fields from API responses, confirm they exist in known project docs, stores, or current payload usage.

## Output And Communication

- Do not print file diffs, patch contents, plan contents, or long file summaries into chat unless explicitly requested.
- When the user asks to write or update a file, prefer doing the work in the file and replying with a minimal status update only.
- Keep chat responses concise by default and avoid echoing content that already exists in repository files.
- If a delegated edit path was used, report only the outcome and any real blocker or verification result.

## Formatting And Checks

- Do not run `prettier`, `eslint`, `lint`, or similar formatting/check commands unless the user explicitly asks.
- Assume formatting/check hooks are handled by husky or the user's normal workflow.
- Keep code style consistent with the surrounding file.
- Avoid adding new dependencies unless required.
- Prefer fast, local verification such as syntax-aware review or targeted checks.
- Do not do broad cleanup unrelated to the task.

## Output

- Keep output tokens minimal.
- The project UI/content may be in Russian, but all assistant/user-facing chat replies must be in English unless the user explicitly asks for another language.
- Give a brief plan, do the work, then give a minimal close-out.
- Do not print or summarize diffs/changelogs in responses when the user can inspect files directly.
- Do not include edit summaries, file change counts, or tool-generated `(+/-)` change stats in responses.
- Do not list changed lines, touched files, or patch-style inventories in responses unless the user explicitly asks.
- Do not include file paths, file references, or line numbers in normal responses unless the user explicitly asks for them.
- Default to outcome-only close-outs: what was changed, whether it was verified, and any blocker or risk that still matters.
- Preferred final-response formula:
  - One short sentence for outcome.
  - One short sentence for verification or blocker if relevant.
  - Nothing else unless the user asks.

## UI And Design

- Use the [`chef-ui` skill](.agents/skills/chef-ui/SKILL.md) for the frontend workflow.
- For UI tasks, follow the [Storybook-first workflow](design-system/STORYBOOK_PROMPT.md). Use the [DS guide](design-system/README.md) and [public exports](design-system/shared/ui/index.js) to locate matching patterns.
- Use current MUI APIs for all task-affected files. When a touched file contains deprecated MUI usage, migrate that local usage as part of the task.
- Use existing `Jaco*` components when their visual role and behavior fit. For standard controls or module-specific composition, use MUI with project tokens. Keep legacy migrations scoped to the task.
- Add or extend a DS component only when there is a coherent shared contract. Preserve existing consumers and cover supported variants and states in Storybook before using the shared API across modules.

- Before reporting a UI task done, sanity-check against sibling controls: typography, height, radius, border, spacing. See `.cursor/rules/ui-sanity-check.mdc`.
- If the user provides a Figma URL, match Figma closely.
- Use existing MUI patterns already present in the repo.
- Keep desktop and mobile behavior aligned when both versions exist.
- For mobile modal/sheet patterns, prefer `SwipeableDrawer` when the screen is designed as a bottom sheet.
- For desktop modal patterns, prefer styled `Dialog`.
- Keep spacing, border radius, typography, and action hierarchy aligned with the surrounding page instead of introducing a new visual system.
- Do not add `sx` styling unless the task explicitly asks for visual changes or the styling is required for the requested behavior.
- For tables and dense data UIs, prefer clear hover states, sticky headers when useful, and compact actions.

## Destructive Actions

- Do not use browser `confirm`.
- All destructive actions must go through a styled confirmation modal consistent with the page.
- Keep destructive actions explicit and visually separated from save actions.
- Do not hide destructive actions behind ambiguous labels.

## Forms

Do not commit secrets, private DSNs, or deployment credentials. Review changes to `pages/_document.js` and `pages/_app.js` carefully because they affect global scripts, monitoring, and runtime configuration across the entire app.

- Preserve existing submit/cancel patterns unless the user asks to redesign the flow.
- Do not invent validation rules or payload fields.
- When binding forms to backend data, use only known field names and handle null/undefined safely.

## MUI Grid (v9) Note

MUI v9 uses the modern `Grid` API. Use the `size` prop on `Grid` children instead of the old `xs`, `sm`, `md` props, and do not use `item`. Examples:

- Single size: `<Grid size={12}>` (full width)
- Responsive sizes: `<Grid size={{ xs: 12, sm: 6, md: 4 }}>`

When migrating existing Grid usage, preserve container semantics and verify affected desktop/mobile layouts.

MUI Grid rows stretch children to the height of the tallest sibling by default. For independent content panels, set `sx={{ height: "max-content" }}` on the `Grid` child and do not set `height: "100%"` on its nested `Paper` or `Card`. Use full height only when equal-height cards are explicitly intended.

## Engineering Standards

Always produce senior-level code: avoid inventing field names or making assumptions about API shapes - ask. When consuming external data:

- Validate for null/undefined before access.
- Never silently use guessed, renamed, or invented fields. If a required field is not confirmed in the project or provided by the user, ask before implementing behavior that depends on it.
- Use only documented/known fields; do not add speculative fallbacks without verifying upstream.
- Prefer clear, minimal, and well-tested transformations over ad-hoc, speculative code.
- Prefer senior-level solutions: strong structure, clean abstractions, and maintainable logic without overengineering or spaghetti.
- Keep names aligned with existing domain terminology.
- Fast syntax checks, no extra formatting.
- Do not silently change behavior outside the stated task.
- If an assumption would materially affect behavior, stop and ask instead of guessing.

Follow these rules on all PRs to keep the codebase maintainable.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
