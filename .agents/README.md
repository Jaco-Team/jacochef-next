# Agent setup for Chef FE

Start with [AGENTS.md](../AGENTS.md), then the affected route and module documentation. The repository carries its instructions and portable skills; local accounts and tool connections are configured by each developer.

## Tracked skills and rules

| Resource                                                                 | Purpose                                                                 |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [chef-ui](skills/chef-ui/SKILL.md)                                       | Find DS controls, preserve contracts and verify the rendered interface. |
| [token-saver](skills/token-saver/SKILL.md)                               | Focus reads and output while retaining required verification.           |
| [UI sanity rules](../.cursor/rules/ui-sanity-check.mdc)                  | Compare controls, spacing and responsive layout.                        |
| [JS syntax rules](../.cursor/rules/js-syntax-verification.mdc)           | Syntax verification guidance.                                           |
| [Employee modal rules](../.cursor/rules/employees-position-modal-ux.mdc) | Existing personnel modal conventions.                                   |

Codex discovers repository skills under `.agents/skills`; another agent can follow the same linked files manually. The repo does not require copying a developer's global skill directory. Other personal skills should be added only when they provide a reusable FE workflow and contain no machine-specific paths or credentials.

## Tools

- Git: inspect status and scope before editing or committing; commit only when requested.
- `rg`: find routes, imports and contracts before reading large files.
- Chrome DevTools MCP or an available browser integration: inspect the actual UI, console and requests. Keep existing Chrome sessions intact. Use the existing authenticated local session when available; the protected application requires a running backend and login.
- Storybook: `npm run storybook` after checking for an existing instance. Examples with local data can demonstrate DS behavior without backend login.
- Verification: follow AGENTS and the task scope. Formatting/lint commands require an explicit request; do not replace browser evidence with a successful syntax check.

For optional Chrome DevTools MCP setup, follow the [upstream instructions](https://github.com/ChromeDevTools/chrome-devtools-mcp). Each developer reviews and installs the connection for their agent, grants browser access, and authenticates locally. Do not copy browser profiles or session tokens into Git.

## Plugins, memory and local configuration

`AGENTS.md` and `.agents/skills` are delivered by cloning. This project's `.codex/` directory is ignored: an existing local config there is not a team configuration and is not delivered to teammates. No automatic plugin installation or global configuration changes are performed by this repository.

Token-saving instructions are shared as a skill above. RTK itself is an optional local tool; agents must remain usable without it. Memory integrations are optional and configured per developer. Record reviewed project decisions in module docs; do not commit personal chat histories, credentials or opaque memory stores. Plugins can package skills and supported MCP configuration, but installation, trust and account authorization remain a developer action; a team plugin is unnecessary for the current two portable skills.

Project-scoped Codex config is loaded only for trusted projects. If a team later needs a shared MCP configuration, review and track a minimal project config explicitly, with no secrets or hardcoded personal models. Keep tokens and account settings in the user's configuration.

References: [Codex customization](https://learn.chatgpt.com/docs/customization/overview), [repository skills](https://learn.chatgpt.com/docs/build-skills), [configuration and project trust](https://learn.chatgpt.com/docs/config-file/config-reference).
