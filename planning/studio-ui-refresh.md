# Studio UI refresh

Handoff note for the Studio (`backstage/studio/src`) design system and UI
refresh. Read this before touching Studio's UI.

## Status (2026-12-20)

All five phases are built and nothing is pushed. Each phase is a branch
stacked on the one before:

| Branch | Phase |
|---|---|
| `worktree-studio-ui-phase1` | Foundation: tokens, CSS pipeline, Base UI portals |
| `worktree-studio-ui-phase2` | Primitives and the gallery |
| `worktree-studio-ui-phase3` | React 19, Studio only |
| `worktree-studio-ui-phase4` | 4a: app shell, toolbars, outline, details |
| `worktree-studio-ui-phase4b` | 4b: merge dialog, popovers, menus, versions |
| `worktree-studio-ui-phase5` | 5a + 5b: sequencer chrome and performance, then review fixes |

Studio has no styled-components, no legacy tokens and no `forwardRef` left.
Every surface is on CSS modules and the `--studio-*` tokens. Next steps and
open decisions are under "Outstanding".

## Outstanding

### Waiting on the user

1. **Review phase 5b and the review fixes** (on `worktree-studio-ui-phase5`;
   see "Phase 5").
2. **How to land it:** rebase the stack onto `main`, then one PR per phase
   branch or one PR for the lot. Nothing is pushed until the user says so.

### Gaps against the boards (not started)

- Graph editor: the dashed hold line past the last key isn't drawn; the
  rows' column under the graph editor is empty.
- GSAP: no `.clip.sel` selection ring on clips.
- Colour picker: a translucent colour shows `#rrggbbaa` rather than `#rrggbb`
  plus a dim alpha, and there is no hex/alpha row (`.cp-row`).
- Notifications: no unread dot and no action buttons (Reload from disk / Keep
  mine). Notifications carry neither read state nor actions yet.
- Save version: no per-prop summary and no unsaved-change count
  (`pendingProjectChanges` only gives counts).
- Shared props: the "Used by" chips on a shared material need a
  who-uses-this lookup that Studio doesn't have.
- Multi-object details: Studio has only a TODO; the boards leave it out too.

### Small known issues (pre-existing)

- The floating Details card has no grip (it was never draggable).
- Escape in the marker popover's field only blurs it; the popover closes on
  an outside press.
- The easing editor's one input is both search and `cubic-bezier(…)` entry.
- One `prism.effect() does not run in cold prisms` warning can appear while
  docking (`mousePositionD`, read by `FrameStampPositionProvider`).

### Possible cleanups

- `@types/react` 19.2.17 and `@types/react-dom` 19.2.3 are pinned because
  later ones need TypeScript 5.6. Bump all three together, later.

## Design source

- **Canvas:** "Studio UI refresh",
  https://claude.ai/artifact/7x48KYSrGihAJsWUe2rS81, slug `3846aa78-6e00-4603-93f9-777254b03232`. Signed off at version
  `1797718780-4f71`; read a board at that state with `read_file`. Don't edit
  the canvas unless asked.
- **Direction:** C · Tray. Rounded pane cards on a near-black tray, no 1px
  borders (only a raised top edge), the toolbar as floating capsules, Publish
  as a full-height accent button.
- **Boards** (`project/Tray-*.dc.html`, page "Round 3 · C · Tray system"):
  Main, Floating, Timeline, Graph-Editor, Prop-Editing, GSAP, Selection,
  Components, Tokens, Motion, Versions, Save-Version, Notifications, Merge,
  Shared-Props, Threejs-Tools, No-Project, Empty.
- **CSS snapshot:** `planning/studio-ui-refresh/tokens.css` and `tray.css`
  are copies of the canvas's files at the signed-off version. `tray.css`
  holds every component style; port from it with `var(--x)` →
  `var(--studio-x)`. Its class names (`ge-*`, `mg-*`, `sv-*`…) are the
  canvas's; Studio's modules choose their own.
- **Source of truth for values:** `backstage/studio/src/styles/tokens.ts`,
  not the canvas. It ports the Tray-Tokens derivation (`deriveStudioTokens`),
  with C's values as defaults.

## How Studio's UI is built now

- **Tokens:** `styles/tokens.ts` derives every token and emits it as
  `--studio-x` on `:host`. `studio.initialize({accentHex})` drives the
  action, selection and keyframe roles together (default: C's cream roles);
  unsaved, status and version-side colours are fixed. `setStudioAccentHex`,
  `refreshStudioTokenSheet` and `getStudioDesignTokens` live there too.
  Reduced motion caps durations at 100ms and sets `--studio-rise: none`.
- **Fonts:** Geist and Geist Mono (variable, OFL) are vendored in
  `styles/fonts/` and inlined into the bundle (esbuild `dataurl` loader for
  `.woff2`; Vite serves them as assets). `@font-face` is ignored in a shadow
  root, so `styles/fonts.ts` adds them to `document.fonts` with the FontFace
  API the first time a root adopts Studio's sheets.
- **Sheets:** `styles/styleRegistry.ts` adopts every sheet (base styles,
  tokens, then CSS modules in import order) into each Studio shadow root
  through `adoptedStyleSheets`. Nothing goes into the host page's `<head>`.
  `css.tsx` registers the `:host` / `*` reset and draws the portal layer.
- **CSS modules:** `backstage/devEnv/cssModules.ts` compiles
  `**/*.module.css` with esbuild's `local-css`, as an esbuild plugin (dist,
  browser-bundles) and a Vite plugin (playground, with HMR). Class names are
  `<file>_<path hash>_<class>`, unminified. Jest maps `.css` to
  `identity-obj-proxy`.
  - Import a module only from its own folder
    (`import styles from './X.module.css'`) and always use the class map:
    Studio is `sideEffects: false`, so a bare import is dropped. A subfolder
    needs its own module.
  - States and variants go on `data-*` attributes.
  - Pointer rule: `:global(#pointer-root) .x {pointer-events: none}` plus
    `:global(#pointer-root.normal) .x {pointer-events: auto}`.
  - Pane cards draw their raised top edge in `::after` over their content
    (`isolation: isolate` on the card): sticky heads and bars are opaque and
    hide an inset shadow on the card itself.
- **Primitives:** `backstage/studio/src/primitives/` (not `ui/`, which
  collides with `UI/` on case-insensitive file systems), on Base UI
  (`@base-ui/react`, bundled). Button, IconButton, Kbd, SegmentedControl
  (`allowEmpty`), TextInput / TextArea / SearchInput / FieldLabel, Chip,
  Tooltip (one delay group), Menu / ContextMenu / PointerMenu, Popover,
  Dialog / AlertDialog. None of it is published API.
- **Portals and stacking:** popups portal into `useStudioPortalContainer()`
  (`uiComponents/studioPortal.tsx`), inside the shadow root. The portal layer
  is z-index 1001, above the floating panes (`BasePanel`'s wrapper, 1000);
  `BasicPopover` is z-index 1, so menus opened later draw on top. Don't raise
  the sequencer's z-indexes past these.
- **Menus and popovers:** right-click menus go through
  `uiComponents/simpleContextMenu` → `PointerMenu` (opens at the pointer).
  Sequencer popovers go through `usePopover` + `BasicPopover` / `PopoverForm`.
- **Gallery:** `/shared/studio-gallery/` in the playground shows every
  primitive and state in its own shadow root, with the Tray-Tokens knobs
  driving `deriveStudioTokens()`. Build new parts there first and compare
  them with the matching board.
- **React:** Studio, browser-bundles, the playground and Jest run React 19;
  Studio's dist bundles its own React, so host apps keep theirs (the
  `vite-react18` compat fixture covers a React 18 host). Refs are props.
  JSX uses the automatic runtime (`"jsx": "react-jsx"`). Tests take `act`
  from `react`.
- **`<Activity>`** is used once (`UIRoot/RightPanes`, Details / Versions).
  Hiding a subtree runs its effect cleanups without unmounting and re-runs
  the effects when it's shown, so a hook that subscribes in an effect must
  subscribe again when it re-runs. `usePrismInstance` (`packages/react`) now
  does; it didn't, which froze Details after a trip to Versions and broke
  `usePrism` / `useVal` under StrictMode
  (`studio/src/utils/usePrismActivity.test.ts`). Popovers don't use
  `<Activity>` on purpose: they read live state on open, and a hidden easing
  editor would keep its temporary transaction alive.
- **No React Compiler (decided 2026-12-20).** Studio's slowness came from
  per-frame renders, unvirtualised rows and per-dot hooks, fixed directly in
  phase 5, and most re-renders already go through prisms that skip unchanged
  values. The compiler would add `babel-plugin-react-compiler` and a Babel
  pass to esbuild, Vite and Jest, which run none. Revisit only if profiling
  shows broad parent-driven re-renders costing real time.
- **Published API changes made (both approved):** the `ToolbarDropdownSelect`
  export was removed, and `ToolConfigFlyoutMenu.label` is `string` (a
  host-made element can't render in React 19; Studio falls back to the
  flyout's `title` and warns once).

## Behaviour rules

These come from the boards and are implemented; keep them when changing
Studio.

- **Prop-state marks** (`propEditors/PropStateMark`): shape says how a prop is
  driven (dot static, diamond sequenced); yellow fill (`--studio-unsaved`)
  means changed from saved; a ring means the playhead is on a keyframe. A
  default value has no mark; a value set by code is an outline with italic
  text and is never saved. Hovering anywhere on a row shows a filled diamond
  that sequences the prop on click. Keyframe arrows show on hover only.
- **Never animated:** the playhead, scrubbing, values while dragging, and
  keyframe, handle and pane drags. Motion is CSS only: 140 / 180 / 240ms on
  one curve.
- **Merge:** a row needs a side before Apply is enabled; "Restore
  auto-merge" brings back the computed picks.
- **Clear state** uses a confirm popover, not `window.confirm`.
- **Graph editor handles** show on a segment only while it's hovered, either
  end key is in the sequencer's keyframe selection, or something in it is
  dragged. Hover is sticky (`GraphEditor/segmentHover.ts`): it stays on the
  last hovered segment until another is hovered or the pointer leaves the
  graph editor, so an off-curve handle can be reached.
- **"/"** focuses the outline's filter (when the outline is open). In the
  field, Escape clears the query, then leaves the field.
- **Resize corners** show their arc only on hover or while dragging.
- **Image and file props** upload on click or on drop.

Deliberate differences from the boards:

- The sequencer bar is 34px in both modes (the docked board draws 38px).
- The graph editor toggle is an icon button in the bar, not a Keyframes /
  Graph segmented control: the graph editor is a split under the dope sheet.
- Nested prop rows keep a mark gutter, because nested props can be sequenced.
- Clicking the selected Off/On segment of a boolean does nothing.

## Phase 5: sequencer chrome and performance

Built on `worktree-studio-ui-phase5`: 5a is commits `f5692991`…`6472b174`,
5b is `55b97587`…`f8cb3423`. Every commit passed typecheck, lint, tests,
`yarn cli build` and the playground build; the last of each half also passed
both compat fixtures.

**Performance.** What was slow, and what fixed it:

- The 240 left prop rows re-rendered every frame because they read the
  Details pane's editing tools (live value plus position). They now read a
  small prism that only changes when the playhead crosses a keyframe.
- Nothing was virtualised. Rows outside the view plus 600px overscan render
  an empty `li` of the same height (`DopeSheet/rowWindow.tsx`, in-house; the
  layout tree already has every row's top and height).
- Each keyframe dot ran about ten hooks. One controller per track
  (`useKeyframeTrackGestures`) handles drag, click, right-click and hover by
  delegation; dots and connectors are plain elements found by
  `data-kf-index` / `data-conn-index`.
- The playhead rendered every frame. A prism on the Studio ticker now writes
  its transform and time label directly.

Measured on the production playground build (`/shared/sequencer-stress/`,
240 tracks, 1,920 keyframes, panels docked):

| | Before phase 5 | After |
|---|---|---|
| React renders / commits a second in playback | 133,000 / 85 | ~200 / ~2.5 |
| Playback FPS, desktop / mid-range | 46.5 / 22.0 | 118 / 61 (the display's rate) |
| Playback main thread per frame (p50), desktop / mid-range | saturated | 1.3 / 3.3 ms |
| Scrub, desktop: main-thread tasks | 6.9 s | 1.8 s |
| Scrub, mid-range | 10.3 s of long tasks, 197 slow frames | no long tasks, 3 slow frames |
| Open the sequencer, desktop / mid-range | 460 / 1,030 ms | 37 / 71 ms |
| Dock the panels, desktop / mid-range | 784 / 1,534 ms | 85 / 159 ms |
| Elements in Studio's shadow root | 15,751 | ~2,230 |
| JS heap peak in playback, desktop | 1.2 GB | ~350 MB |

What's left in playback is core's own interpolation and the rows' keyframe
navigation as the playhead crosses keys. 5b's visual slices left these
numbers unchanged.

**How to measure again:** build the playground (`yarn workspace playground
build`) and serve it with `vite preview`; the dev build is dominated by React
19's dev-only work. Open `/shared/sequencer-stress/`: `?objects=` and `?keys=`
scale it, `?play` loops playback, `?profile` counts React renders by component
(`stressProfile.reset()` / `stressProfile.report(n)`). Dock the panels first.
In veamos, desktop is the `desktop` preset (1440×900); mid-range is
`laptop-budget` with `cpuRate: 2`. Use `metrics` for 6 s of playback and
`trace` for scrubbing. Selecting an object makes Details follow the playhead
and multiplies the render count, so measure with nothing selected.

**Visible changes in phase 5:** 26px track rows; a 28px ruler; the playhead's
time in its head (no hover tooltip); markers labelled inline with a dashed
line down the tracks; the focus range as a pill with slim thumbs; the length
handle in the ruler; parent rows as `.pbar` bars, without aggregate diamonds;
the graph editor in the boards' curve colours, with a value axis for the first
scalar track; GSAP clips with their duration after the label, 12px child
bars and accent-tinted ScrollTrigger bars; round handles in the easing
editor, drawn in pixel space; popover number fields left-aligned with an `s`
suffix in time mode.

**Fixes on the way:** the tween name popover leaked a temporary transaction
per keystroke; `BasicStringInput`'s deferred focus threw after its popover
closed; the `TopStrip` / `FocusRangeStrip` import cycle behind the HMR
"Cannot access 'focusRangeStripTheme'" error is gone (sizes live in
`RightOverlay/rulerConstants.ts`).

**Review fixes (2026-12-20)**, commits `4f680efd`…`9941f064`:

- Geist and Geist Mono bundled (see "Fonts").
- Graph editor handles only on a hovered or selected segment (see
  "Behaviour rules"). Keys without a type now get handles, and a curve's
  right-click Delete works (the curve used to take no pointer events).
- "/" focuses the outline filter, with a `/` hint in the field.
- Resize corners show their arc only on hover, so the sequencer's arc no
  longer sits over the scrollbar's end (its 14px hit area still does).
- Pane cards' raised top edge shows over opaque heads and bars.
- Details no longer freezes after switching to Versions (the `<Activity>`
  resubscribe fix).
- The playground dropped `styled-components` (home page: one `<style>`
  string in `home/homeStyles.ts`), with its types and root `resolutions`.
- Automatic JSX runtime; no React Compiler.

All passed typecheck, lint, tests and `yarn cli build`; the compat fixtures
passed after the JSX change, but weren't re-run for the last two fixes.

## Working on this

- **Constraints:** don't change the published API
  (`backstage/studio/src/index.ts`, the package entry points, `IStudio` / `IExtension`, peer ranges) without
  asking. Ask before adding a dependency. TypeScript stays 5.3.3. Keep test
  ids, keyboard shortcuts, snapping, drag behaviour and the GSAP rows working.
- **CI checks**, on Node 22 as CI does (put
  `C:/Users/Ash/AppData/Local/nvm/v22.18.0` first on PATH for these commands
  only):
  - `yarn typecheck`
  - `NODE_OPTIONS=--max_old_space_size=4096 yarn lint:all --max-warnings 0`
  - `yarn test`
  - `yarn cli build`
  - `yarn workspace playground build` (no `.css` files in
    `packages/playground/build/assets`)
  - `yarn test:compat:install`, then `yarn test:compat:run`; restore the
    fixtures with `git checkout -- compat-tests` afterwards.

  On Node 22.18, `yarn test` fails the two `packages/versions-server` Worker
  suites (undici 8 needs Node ≥ 22.19); run `yarn test` on Node 26 instead.
  On Node 26, verdaccio crashes in the compat install, so that one needs 22.
- **Git:** `yarn` rewrites `.husky/.gitignore`'s line endings; leave it out of
  commits (`git add -A backstage planning packages`). Don't use bare
  `git stash` (the stack is shared with other worktrees).
- **Lint and format:** run eslint as
  `yarn eslint --rulesdir ./devEnv/eslint/rules --max-warnings 0 <files>`.
  Autofix writes backslashes on Windows; fix those by hand. The old Prettier
  rejects inline `import {a, type B}` and instantiation expressions as values.
  Lint prefers the `@unseenco/backstage/studio/...` alias over `../` for
  non-CSS imports. Don't run Prettier on this note; wrap its lines by hand.
- **Playground checks (veamos, CDP input only):** pages to cover are
  `/shared/studio-gallery/`, `/shared/dom/` floating and docked,
  `/shared/sequencer-stress/`, `/shared/gsap-time-mode/`,
  `/shared/gsap-page-mode/`, `/shared/remote-versions/` and one three.js page.
  veamos `text` and `selector` targets don't reach into Studio's shadow root:
  after each navigation define
  `window.$sr=()=>[...document.querySelectorAll('*')].find(e=>e.shadowRoot&&e.shadowRoot.querySelector('#pointer-root'))?.shadowRoot; window.$s=q=>$sr()?.querySelector(q)`,
  get coordinates with `getBoundingClientRect` and click by x/y. In
  `/shared/dom/`, the "Add" button belongs to the demo. A stale Vite module
  ("does not provide an export named 'default'") is fixed by touching the
  file and its importer, then navigating.
- **Canvas edits** (only if asked): publish one artboard per `publish_files`
  call in patch mode, re-read the live file first (the user edits on the
  page), and change `canvas.json` only when the layout changes. Recopy
  `tokens.css` and `tray.css` into `planning/studio-ui-refresh/` afterwards.
