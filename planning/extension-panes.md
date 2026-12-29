# Extension panes

**Status:** built and merged into `main`, including the docked side column. Ash
accepted the plan on 2026-12-23. The API and how panes behave:
[Authoring extensions](../docs/guide/extend/panes.md).

## Decisions

- Keep the model: a pane type with `mount(node)`, no React component API or
  iframes. It's why every framework works.
- One pane per type unless `multiple: true`.
- `studio.panes` replaced `createPane`/`destroyPane`, with no aliases or
  migration: nothing used them yet.
- A pane is mounted only while on screen, in a fresh node each time, and keeps
  what matters in `pane.state`. Keeping hidden panes alive is expensive.
- Opening and closing panes aren't undo steps (like Outline and Details), so
  they're stored in `ahistoric`. Positions aren't, so a drag can be undone.
- `styles: 'page'` exists because page CSS (Tailwind, CSS modules, CSS-in-JS)
  can't reach Studio's shadow root. It's not the default: the page's global
  rules would apply too.
- Docked panes get their own column between the page and Details, with tabs: the
  inspector is most useful beside Details, and that area already swaps between
  Details, Versions and Settings.
  [Board](https://claude.ai/artifact/7x48KYSrGihAJsWUe2rS81#artboard-Tray-Docked-Panes).
- Public styling is a short list of tokens and `bs-*` classes, plus
  `ui.renderProp`. Each is a promise to keep, so start small. React primitives
  aren't published: they'd need our React 19 and Base UI.
- Definitions and `studio.panes` become stable once the Three.js inspector has
  used them in one release. `renderProp` stays experimental longer.

## Where the code is

- `studio/src/PaneManager.ts`: open panes, docked and floating, saved state.
- `panels/BasePanel/`: `ExtensionPaneWrapper.tsx` (floating), `DockedPanes.tsx`,
  `ExtensionPaneContent.tsx`.
- `MergedPane.tsx`: floating panes merged into one with tabs, Studio's own panes
  too. `mergedPanes.ts` has the actions, `mergedPanesState.ts` the saved state
  (`ahistoric.mergedPanes`), `paneDrop.ts` the drop on a title bar,
  `useTabDrag.ts` dragging tabs to reorder them or take them out. In a tab, a
  pane's `useLayoutMode().fillsSlot` is true, as when docked, so it draws no
  card or bar of its own.
- `studio/src/styles/paneClasses.ts`: the public tokens and classes. The classes
  are generated from the primitives' own CSS, so restyling a primitive restyles
  panes. `paneClasses.test.ts` fails if a public name goes or isn't documented.
- Users to check a change against: `packages/threejs/src/sceneInspectorPane.ts`
  and `packages/playground/src/shared/studio-api/`. Published types:
  `compat-tests/fixtures/vite-backstage-full-stack/package/typecheck`.

## Gotchas

- `mount` and cleanup must stay in try/catch. A throw once removed the whole
  Studio UI, and it came back on reload, because open panes are saved.
- A shadow root inside Studio is zoomed twice unless its host has
  `data-inside-studio`. Anything new that renders into a pane must go through
  `withStyledShadow`.
- A closed `multiple` pane's position stays in the saved layout (removing it
  would be an undo step), so a new pane gets an id with no position yet.
- `renderProp` depends on how Details works: its rows run outside Studio's root,
  so they open their own context menu, ignore the Details filter and don't lock
  the cursor while dragging.
- Check pane changes floating, docked, hidden and shown, and at a UI scale other
  than 100%.

## Known gaps

- A floating pane can't be dragged into the docked column.
- The remote editor window has its own panes, on its own copy of the page.
  Changes made straight to an object don't reach the main window, and layout
  changes in the popup are lost when it closes.
- Studio's public API has no undo/redo, keyframe or easing edits, list of
  projects, or "which sheet is the sequencer showing". That deserves its own
  ticket, about the API as a whole.
- Details buttons (`studio.addDetailsButtons`) name their fields `label`,
  `title` (tooltip) and `svgSource`; panes use `title` and `icon`.

## Left out

- Iframes or sandboxing: extensions are code the project already trusts.
- Keeping hidden panes alive: add an opt-in only if a real pane needs it.
- Maximum size, and `resize()` or `moveTo()` from code: nothing needs them, and
  the user should own the layout.
- Rules for when a pane is available: an extension can add or remove its toolbar
  button.
- A Studio menu listing every pane: worth it once a project has more than a few.
- Syncing panes with the remote editor window.
- A React wrapper package: the guide's `createRoot` example is short enough.
