# Studio UI refresh

Handoff note for the Studio (`backstage/studio/src`) design system and UI
refresh. Read this before touching Studio's UI.

## Status (2026-12-20)

All five phases are built and merged into `main` through
`worktree-studio-ui-phase5` (the phase branches were stacked: 1 foundation,
2 primitives and gallery, 3 React 19, 4a app shell, 4b dialogs and versions,
5 sequencer chrome, performance and review fixes). Studio has no
styled-components, no legacy tokens and no `forwardRef` left. Every surface is
on CSS modules and the `--studio-*` tokens.

## Outstanding

### Gaps against the boards (not started)

- GSAP: child tween and ScrollTrigger bars get no selection ring (only main
  clip bars do; the boards only define `.clip.sel`).
- Shared props: the "Used by" chips on a shared material need a
  who-uses-this lookup that Studio doesn't have.
- Multi-object details: Studio has only a TODO; the boards leave it out too.
- The floating Versions header is still 44px (no board for it).
- Icons: Package and the old chevrons (`ChevronLeftOutline` etc.) are
  deliberately still in the old style.

### Small known issues

- Escape in the marker popover's field only blurs it; the popover closes on
  an outside press.
- The easing editor's one input is both search and entry of a `cubic-bezier(…)`, `spring(…)` or `bounce(…)`. Below the presets, a segmented control picks Curve, Spring, Bounce or Hold. The boards don't have this part.
- One `prism.effect() does not run in cold prisms` warning could appear while
  docking (`mousePositionD`, read by `FrameStampPositionProvider`). Not
  re-checked since `mousePositionD` moved to `pointermove`.
- The keyframe nav pill reopens only on a pointer re-enter after a scroll or
  move closed it (accepted).
- `withStyledShadow` (`css.tsx`, used for extension toolbars) doesn't adopt
  Studio's styles eagerly the way `UI/UINonSSRBits.ts` does for the main
  root, so those toolbars can flash unstyled.
- `withStyledShadow`'s `hadShadowRoot` branch reads `parent.shadowRoot`, which
  is `window.parent`, not `parentNode`; probably a bug.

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
  Reduced motion caps durations at 100ms and sets `--studio-rise: none`. It
  applies with the system setting or Studio's own Motion setting, so use the
  tokens rather than a `prefers-reduced-motion` query.
- **Settings:** `settings/definitions.ts` lists every setting in the Settings
  pane (id, label, type, default, and whether it's the user's or the
  project's). A new user setting is one entry there plus `useSetting('id')`
  where it takes effect. A project setting also needs an entry in
  `devServerProtocol.ts` and its copy in `packages/dev-server/src/protocol.ts`.
- **UI scale:** the token sheet puts CSS `zoom` on `:host`, so pointer events
  and `getBoundingClientRect()` are in screen px while styles and stored sizes
  are in Studio px. Convert with the helpers in `styles/studioScale.ts`, and
  divide `vw`/`vh` by `var(--studio-scale, 1)`.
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
  Dialog / AlertDialog, Checkbox, ScrollArea. None of it is published API.
- **Toolbar room:** what's in the toolbar is open-ended (extension tools, names,
  counts), so it measures itself and gives up labels in a fixed order until it
  fits: `toolbars/toolbarCollapse.ts` has the steps, `toolbar.module.css` hides
  each one. Put a new label in `<span data-label>`, hide it only in CSS, and
  show it in a tooltip with `useIsCollapsed`. Boards: "B. When space runs out",
  https://claude.ai/artifact/XerC9juLpTzR81kPCWG3dx.
- **Scrolling:** every Studio scroll container is a `ScrollArea` (Base UI
  Scroll Area): native scrolling, the browser's bar hidden, a 4px overlay thumb that shows while hovered or scrolling, 5px
  from the edge so pane resize handles don't cover it. The vertical bar
  starts below the viewport's leading sticky children (measured), e.g. the
  Details title bar and its props filter, which sticks under the bar.
  `insetTop` / `insetBottom` keep it clear of bars drawn over the viewport
  from outside: the sequencer's vertical bar runs between its ruler and its
  horizontal scrollbar (its own, kept). The dope sheet's viewport is
  `position: relative` so its absolutely placed rows scroll. Pass the old
  scroll div's class as `viewportClassName`, refs as `viewportRef`; sizing
  that must apply to the outer box (max-height in %, margins) goes in
  `className`. Base UI places the bars with inline styles, so move them
  with margins.
- **Portals and stacking:** popups portal into `useStudioPortalContainer()`
  (`uiComponents/studioPortal.tsx`), inside the shadow root. `styles/layers.ts`
  (`studioLayers`) is the single floating stacking order, set inline from TS:
  toolbar 9, floating panes 10–89 (default order plugin < sequencer < Outline /
  Details; a pressed pane goes up from 20, capped at 89), portal layer 1001
  (menus, popovers, tooltips, the keyframe pill). Panes draw above the toolbar
  on purpose, so a pane dragged over it keeps its bar grabbable. Docked
  panes' `.wrapper` is 1000. `BasicPopover` is z-index 1, so menus opened later
  draw on top. Don't raise the sequencer's z-indexes past these.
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
- **Reset state** (was "Clear state") uses a confirm popover, not
  `window.confirm`. It sits at the right of the unsaved / Save version
  capsule, after a separator when either of those shows.
- **Unsaved count and Save version summary** come from `listChangedProps`
  (`remoteVersions/changedProps.ts`): one entry per sheet, object and prop
  path (a sequenced prop is one entry; colours are one value).
- **Hide Studio** (×, top right) hides Studio like Alt+\ and shows
  `StudioHiddenHint` top right for 2.6 s.
- **Graph editor handles** show on a segment only while it's hovered, either
  end key is in the sequencer's keyframe selection, or something in it is
  dragged. Hover is sticky (`GraphEditor/segmentHover.ts`): it stays on the
  last hovered segment until another is hovered or the pointer leaves the
  graph editor, so an off-curve handle can be reached.
- **"/"** focuses the outline's filter (when the outline is open). In the
  field, Escape clears the query, then leaves the field.
- **Resize corners** show their arc only on hover or while dragging.
- **Image and file props** upload on click or on drop.
- **Floating panes:** Outline, Details/Versions, the sequencer and extension
  panes drag by their bar, each with a grip (`PaneGrip`). Positions are
  persisted; press-to-front order is not (`BasePanel/paneStack.ts`; panes start
  in the default order after a reload). A pane can leave the window but keeps
  80px of its bar on screen horizontally (`floatingPaneMinVisibleWidth`) and
  its bar inside the window vertically. Outline, Details and Versions store
  their position in pixels (`positionUnit="px"` on `BasePanel`), measured
  from the window side the pane's centre is nearer, so they keep their size
  and gutter when the window resizes; the sequencer and extension panes still
  scale with the window. All of them resize from every edge and corner
  (`PanelResizers`). Outline / Details / Versions are as tall as their
  content (`autoHeight` in the stored position) until a resize changes their
  height; either way they never draw past the window's bottom less 10px
  (floored at their min height), and the stored height comes back when the
  window grows. All floating panes and the toolbar
  capsules share one shadow, the `pane-shadow` token (`0 4px 8px rgb(0 0 0 /
  24%)`, single layer).
- **Hidden Outline / Details** come back only through their toolbar buttons;
  there is no edge-proximity reveal.
- **Toolbar breadcrumb** hides by container query at 140px and below
  (`toolbars/toolbar.module.css`).
- **Keyframe nav pill** (in `PropStateMark`): 40×22, centred on the diamond,
  portalled into the overlay layer so rows don't clip it. ArrowLeft/Right
  move between its three buttons (not Tab).
- **Sequencer frame stamp** is hidden while a pane drag, resize or dock
  divider drag is running (`utils/paneDragActive.ts`). Those drags cancel
  `pointerdown`, so `mousePositionD` listens to `pointermove`.

Deliberate differences from the boards:

- The sequencer bar is 34px in both modes (the docked board draws 38px).
- The graph editor toggle is an icon button in the bar, not a Keyframes /
  Graph segmented control: the graph editor is a split under the dope sheet.
- Nested prop rows keep a mark gutter, because nested props can be sequenced.
- Clicking the selected Off/On segment of a boolean does nothing.

## Phase 5 result: sequencer chrome and performance

Phase 5 was the sequencer chrome (26px rows, 28px ruler, playhead time in its
head, `.pbar` parent bars, graph editor and GSAP clips in the boards' look)
plus a performance pass. Where things live and what to keep:

- Props rows read a small prism that changes only when the playhead crosses a
  keyframe, not the Details pane's live editing tools; reading those again
  re-renders all rows every frame.
- Rows outside the view plus 600px overscan render an empty `li` of the same
  height (`DopeSheet/rowWindow.tsx`, using the layout tree's tops and heights).
- Keyframe dots are plain elements found by `data-kf-index` /
  `data-conn-index`. One controller per track (`useKeyframeTrackGestures`)
  handles drag, click, right-click and hover by delegation. Don't add hooks
  per dot.
- The playhead isn't a React render per frame: a prism on the Studio ticker
  writes its transform and time label directly.
- Sizes shared by `TopStrip` and `FocusRangeStrip` live in
  `RightOverlay/rulerConstants.ts` (avoids an import cycle that broke HMR).

Result on the production playground build (`/shared/sequencer-stress/`, 240
tracks, 1,920 keyframes, panels docked): playback went from 46.5 / 22 FPS
(desktop / mid-range) to 118 / 61 (the display's rate), React renders from
133,000 to ~200 a second, scrub from 197 slow frames to 3 on mid-range, opening
the sequencer from 460 / 1,030 ms to 37 / 71 ms, Studio's shadow-root elements
from 15,751 to ~2,230. What's left in playback is core's interpolation and the
rows' keyframe navigation as the playhead crosses keys.

**How to measure again:** build the playground (`yarn workspace playground
build`) and serve it with `vite preview`; the dev build is dominated by React
19's dev-only work. Open `/shared/sequencer-stress/`: `?objects=` and `?keys=`
scale it, `?play` loops playback, `?profile` counts React renders by component
(`stressProfile.reset()` / `stressProfile.report(n)`). Dock the panels first.
In veamos, desktop is the `desktop` preset (1440×900); mid-range is
`laptop-budget` with `cpuRate: 2`. Use `metrics` for 6 s of playback and
`trace` for scrubbing. Selecting an object makes Details follow the playhead
and multiplies the render count, so measure with nothing selected.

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

  On Node 22.18, `yarn test` fails the two `packages/server` Worker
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
  `/shared/studio-gallery/`, `/shared/prop-types/` floating and docked,
  `/shared/sequencer-stress/`, `/shared/gsap-tweens/`,
  `/shared/gsap-page-mode/`, `/shared/remote-versions/` and one three.js page.
  veamos `text` and `selector` targets don't reach into Studio's shadow root:
  after each navigation define
  `window.$sr=()=>[...document.querySelectorAll('*')].find(e=>e.shadowRoot&&e.shadowRoot.querySelector('#pointer-root'))?.shadowRoot; window.$s=q=>$sr()?.querySelector(q)`,
  get coordinates with `getBoundingClientRect` and click by x/y. In
  `/shared/prop-types/`, the "Add" button belongs to the demo. A stale Vite module
  ("does not provide an export named 'default'") is fixed by touching the
  file and its importer, then navigating.
- **Canvas edits** (only if asked): publish one artboard per `publish_files`
  call in patch mode, re-read the live file first (the user edits on the
  page), and change `canvas.json` only when the layout changes. Recopy
  `tokens.css` and `tray.css` into `planning/studio-ui-refresh/` afterwards.
