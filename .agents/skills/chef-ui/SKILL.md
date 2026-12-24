---
name: chef-ui
description: Work on Chef frontend UI in jacochef-next. Use when building or reviewing a screen, choosing or changing a design-system component, selecting icons, or updating Storybook usage examples.
---

# Chef frontend UI

1. **Find the screen.** Start at the Next.js route in `pages/`. Follow its imports to the feature and read nearby module docs. Inspect sibling screens for layout, behavior, and permission conventions.
2. **Find the matching control.** Read the [Storybook workflow](../../../design-system/STORYBOOK_PROMPT.md) and [DS guide](../../../design-system/README.md). Use the [public exports](../../../design-system/shared/ui/index.js) to locate the source and find its Russian usage notes in Storybook Docs or the story file. Compare the visual role, states, value shape, and events with the screen's requirements.
3. **Choose the smallest fitting implementation.** Use an existing `Jaco*` component when its contract fits. Use MUI with [Chef tokens](../../../design-system/shared/tokens/index.js) for standard controls and local composition for module behavior. Extend DS when real consumers share a stable contract. Preserve existing callers and show meaningful states in Storybook. Add a module showcase only when explicitly requested.
4. **Choose icons by meaning.** Check `@mui/icons-material` and nearby usage before adding an asset. Reuse an existing icon when its meaning and visual weight fit. Keep Chef-specific assets in the module's existing icon library or `ui/icons/` if shared.
5. **Verify the scope you changed.** Use the [repo rules](../../../AGENTS.md) for checks. Storybook can show component behavior with local data. Browser verification of a Chef module requires the backend and an authenticated session. If either is unavailable, state which behavior you could verify.
