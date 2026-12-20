# Studio UI refresh

Handoff note for the Studio (`backstage/studio/src`) design system and UI refresh.
Status: design signed off (2026-12-19); phases 1–5 done (see "Next steps"):
5b finished the sequencer chrome, and Studio no longer uses styled-components
or the legacy tokens. Next is the review of 5b. A snapshot of the canvas CSS
is in `planning/studio-ui-refresh/` (`tokens.css`, `tray.css`).

## Recommendation

- **Keep React.** Studio's slowness comes from how it renders, not from React.
  The playhead re-renders every frame, each keyframe dot carries its own hooks,
  and nothing is virtualised. Fix those in phase 5 rather than switching framework.
- **Headless layer: Base UI** (`@base-ui/react`, React 17–19 peer). Portals go
  to a node inside Studio's shadow root.
- **Rejected options:**
  - shadcn/ui and HeroUI: they need Tailwind v4, whose `@property` rules don't
    work inside a shadow DOM.
  - Mantine 9: needs React 19.2.
  - Radix: has open shadow-DOM bugs.
- **Styling:** move off styled-components, which has been in maintenance mode
  since March 2025.
  - Tokens are a TypeScript module, emitted as `--studio-*` CSS custom properties
    on `:host`.
  - Components use `.module.css` built by esbuild and adopted into the shadow root.
  - Variants and states use `data-*` attribute selectors.
  - The accent palette is still derived from one hex
    (`studio.initialize({accentHex})`); the colour roles below extend this.
- **Motion:** CSS only (`@starting-style`, `transition-behavior: allow-discrete`).
  Keep it to two or three durations and one easing curve; today's code has 11
  different durations.
- **Audit findings that drive the work:**
  - About 146 unique hex values.
  - About 18 button looks, 4 tooltip systems (plus about 48 native `title=`)
    and 3 popover shells.
  - Duplicate segmented controls and a half-finished move from chordial to `useDrag`.
  - Font sizes from 8 to 18px with no scale.
  - Docked panes are `#121212` while floating ones are `#282b2f`.
  - Clear state uses `window.confirm`.
  - Dead code: `ProvideTheme`, the `ToolbarDropdownSelect` stub and a second
    `BasicSelect`.

## Phases

1. **Foundation.** Tokens module, CSS pipeline, Base UI with portals inside the
   shadow root, and a shadow-DOM focus test.
2. **Primitives.** Build the shared components, then delete:
   - the duplicates
   - `reakit`
   - `react-hot-toast`
   - `react-icons/all`
   - dead code, including the `ToolbarDropdownSelect` export in
     `backstage/studio/src/index.ts`
3. **React 19 upgrade, Studio only.** React is bundled into Studio, so host apps
   are unaffected.
   1. Check `react-use-gesture` v9, `react-shadow` and `react-error-boundary` v3
      for React 19 support.
   2. Do the typecheck sweep: `useRef` needs an argument, and the global `JSX`
      namespace is gone.
   3. Keep `@unseenco/backstage/react` accepting React 18 and 19, still covered
      by the `vite-react18` compat fixture.
   4. Use ref-as-prop and `<Activity>` while rebuilding the surfaces. React
      Compiler is optional.
4. **Surfaces.** Details, outline, toolbars, dialogs and notifications, and the
   sequencer popovers.
5. **Sequencer chrome and performance.**

## Design canvas

- Canvas: "Studio UI refresh",
  https://claude.ai/artifact/7x48KYSrGihAJsWUe2rS81, slug
  `3846aa78-6e00-4603-93f9-777254b03232`.
- Files live under `project/`. The index is `project/canvas.json`.
- Boards:

  | File | Board |
  |---|---|
  | `Main.dc.html` | Current Studio, for reference |
  | `Direction-A-Graphite.dc.html` | A |
  | `Direction-B-Hairline.dc.html` | B |
  | `Direction-C-Tray.dc.html` | C |
  | `Direction-D-Float.dc.html` | D |
  | `Direction-F-Compact.dc.html` | F |

  E was dropped. Round 3's `Tray-*` boards are listed under "Round 3 result".

### Chosen direction: C · Tray

- Panes are rounded cards floating on a near-black tray.
- **Toolbar:** split into floating capsules: panel toggles, breadcrumbs, Save
  version, then bell + Details/Versions + hide. Publish is a separate full-height
  accent button. Because the capsules are the same cards as the panes, the
  toolbar should carry over to floating mode.
- **Breadcrumbs:** the capsule fills the full toolbar height.
- **Edges:** no 1px borders. Panes and capsules have only a raised top edge
  (`box-shadow: inset 0 1px 0 rgba(255,255,255,.075)`); Publish uses `.28`.
- **Details rows:** a fixed 32px height with a 4px gap (a 36px pitch). Group
  headers are also 32px, so the spacing stays even when the canvas is scaled.

### C's current values (live file, `/*VARS*/` block)

- **Accent:** `#eaddcd`, the cream picked in Tweaks; C's only tweak is `accent`.
  The block still holds the old lime `#c8f169`, but the accent script overrides it.
- **Fonts:** Geist for the UI and Geist Mono for numbers, at 12px; small text is
  11px and mono is 11.5px.
- **Radii:**

  | Token | Value |
  |---|---|
  | `--pane-r` (panes, capsules, Publish) | 12px |
  | `--radius` (chips) | 8px |
  | `--r-sm` (small controls) | 7px |
  | `--r-menu` (menus) | 10px |

- **Rows:**

  | Token | Value |
  |---|---|
  | `--row` (details) | 32px |
  | `--row-gap` | 4px |
  | `--tree-row` (outline) | 28px |
  | `--track-row` (sequencer) | 26px |

- **Layout:**

  | Token | Value |
  |---|---|
  | `--gap` (gutters) | 6px |
  | `--tb-h` (toolbar) | 40px |
  | `--cap-ctl` (controls inside capsules) | 28px |
  | `--outline-w` | 248px |
  | `--details-w` | 344px |
  | Sequencer height | 300px |

- **Backgrounds:**

  | Token | Value |
  |---|---|
  | `--bg` (tray) | `#09090a` |
  | `--panel` | `#161618` |
  | `--chip` | `#1f1f22` |
  | `--field` | `#101012` |
  | `--pop` | `#1d1d20` |
  | `--vp-bg` | `#000` |

- **Other colours:** unsaved `#f5d36b`, danger `#ff8f86`.
- **Motion:** 140ms and 180ms, with easing `cubic-bezier(.2,.8,.2,1)`.

### F's tweak controls: the starting point for shared tokens

F · Compact Tray is a condensed C. Its Tweaks panel is the model for the shared
token set. C has only the single `accent` tweak, so these controls need to come
across from F. Each colour control has a picker plus four presets. The values
below are F's current defaults, which were set in Tweaks.

| Section | Control | Default | Drives |
|---|---|---|---|
| Colour roles | action | `#695b6e` | Publish, Play, primary buttons |
| Colour roles | selection | `#d3c4b1` | selected object, playhead, focused field, active toggles (the old accent family) |
| Colour roles | keyframe | `#4ab0b0` | keyframes, curves, focus range, value fills |
| Corner radius | paneRadius | 10 (0–20) | panes, capsules, Publish |
| Corner radius | controlRadius | 6 (0–14) | chips; small radius = control − 1; tags and keys use half |
| Corner radius | popoverRadius | 8 (0–16) | menus, popovers |
| Type | uiFont | Geist | choices: Inter, DM Sans, Manrope, IBM Plex Sans, Instrument Sans, System UI |
| Type | monoFont | Geist Mono | choices: JetBrains Mono, DM Mono, IBM Plex Mono, Fira Code, System mono |
| Type | textSize | 12 (11–13) | small text = −1, mono = −0.5 |
| Density | rowHeight | 28 (20–32) | details and outline rows; sequencer tracks are 2px shorter |
| Backgrounds | trayBg, panelBg, controlBg, fieldBg, popoverBg, viewportBg | `#09090a`, `#161618`, `#1f1f22`, `#101012`, `#1d1d20`, `#000000` | hover and selected states come from controlBg |

`renderVals()` derives each role's ink (dark or light, by luminance), text, soft
(about .13 alpha) and line (.55 alpha) colours from the single hex. The real
tokens module should keep that rule.

## Round 3 plan

1. **New page with a copy of C.** Bring across F's tweak controls, using C's
   values as the defaults.
2. **One shared tokens file that every artboard loads**, for example
   `project/tokens.css` plus a small script that applies the tweaks. **Check
   this works first**: that an artboard can load a sibling file from its
   `<helmet>`, and that Tweaks still update it. If it doesn't, stop and tell the
   user before going further.
3. **Surfaces not drawn yet**, each as its own artboard in C's style:
   - Versions pane
   - Save version popover (fields: your name, version name, note; summary of
     changed props; Cancel / Save version). See
     `backstage/studio/src/toolbars/SaveVersionPopover.tsx`.
   - notifications
   - floating mode (panes undocked over the page, using the capsule toolbar)
   - graph editor
   - empty state (no project or no objects)
4. **Components sheet showing every state:** default, hover, focus, active,
   selected and disabled, for each of these:
   - buttons (primary, secondary, ghost, icon)
   - segmented controls
   - chips and inputs
   - menus and tooltips
   - tree rows and keyframes
5. **Motion notes:** durations, easing, what animates and what doesn't, and
   reduced motion.

## Round 3 result (2026-12-19)

All five steps are on the canvas (live version `1797704878-1fd3`).

- **Pages:** the canvas now has pages. Rounds 1–2 sit on "Rounds 1–2"; the new
  work is on "Round 3 · C · Tray system", which the canvas opens on.
- **Shared files:** `project/tokens.css` holds every `--*` value on `.studio`;
  `project/tray.css` holds the components, with `.is-hover`, `.is-focus`,
  `.is-active`, `.is-disabled` classes mirroring the real states. Resets use
  `:where(.studio)` so component classes win. Every `Tray-*` artboard links
  both from `<helmet>` as `./tokens.css` and `./tray.css`.
- **Loading check:** the canvas runtime copies helmet `<link>` tags into the
  artboard document, which is served at its real `project/<name>.dc.html` URL,
  and both files are served as `text/css`. Checked locally, including a Tweaks
  override. **Not yet seen in the live canvas** (the test browsers aren't
  signed in to claude.ai); the user is to confirm Tray-Main looks like C. If
  it's unstyled, inline both files into each artboard's `<helmet><style>`.
- **Tweaks:** only `Tray-Main.dc.html` has F's controls, with C's values as
  defaults. Row height sets details rows; outline rows are 4px shorter and
  tracks 6px shorter (32/28/26 for C). `renderVals()` sends only variables that
  differ from the defaults, so `tokens.css` stays in charge until a tweak
  changes. Tweaks always apply to one artboard; to change a value everywhere,
  edit `tokens.css`.
- **Artboards:** `Tray-Main`, `Tray-Floating`, `Tray-Versions`,
  `Tray-Save-Version`, `Tray-Notifications`, `Tray-Graph-Editor`,
  `Tray-No-Project`, `Tray-Empty`, `Tray-Components`, `Tray-Motion`. Copy in
  the Versions pane, Save version popover and notifications comes from the
  current Studio source.
- **New tokens beyond C:** `--act*` and `--key-*` roles, `--accent-ring`,
  `--text-4` (disabled only), `--ok` #9fd3a6, `--danger-soft`, `--press`,
  `--edge`, `--float-shadow`, `--t-slow` 240ms (layout changes).
- **Design calls to review:**
  - The selection outline and name tag on the page get a dark keyline so cream
    reads on light pages.
  - In floating mode, "unsaved changes" moves into the Save version capsule.
  - The graph view is a Keyframes / Graph segmented control, with a value axis.
  - Clear state uses a popover instead of `window.confirm`.
- **Live token editor (`Tray-Tokens.dc.html`, left of Tray-Main):** its Tweaks
  hold ~37 knobs (colour roles, status colours, backgrounds, text and line
  opacities, radii, type, density, layout, duration scale), with C's values as
  defaults. It shows every derived variable, a small Studio specimen, and a
  "Changed from C" CSS block. Every `Tray-*` artboard has an inline helmet
  script that reads the knobs saved in `Tray-Tokens.dc.html` on load and
  follows live changes over `BroadcastChannel('studio-tokens')` (plus a
  `postMessage` fallback to every frame). It writes only the variables that
  differ from C, as `.studio.studio{…}`, so `tokens.css` stays the base and
  Tray-Main's own Tweaks still win on Tray-Main. "Bake the tokens" means:
  read the knobs from `Tray-Tokens.dc.html`, write the derived values into
  `tokens.css`, and reset the knobs' defaults. Tested in a local two-frame
  harness (live and saved-file paths); the live canvas was not tested.
- **Motion:** 140 / 180 / 240 ms on one curve, `cubic-bezier(.2,.8,.2,1)`;
  CSS only (`@starting-style`, `transition-behavior: allow-discrete`). The
  playhead, scrubbing, values while dragging, and keyframe, handle and pane
  drags never animate. Reduced motion stops all movement and keeps opacity
  fades, capped at 100 ms.

## Round 3 review (2026-12-19)

The user reviewed round 3 through canvas comments and signed off ("happy with
everything for now"). **Signed-off canvas version: `1797718780-4f71`.** Read any
board at that state with `read_file` (slug `3846aa78-6e00-4603-93f9-777254b03232`).
The boards themselves are not copied into the repo; the artifact keeps them and
their history.

### CSS snapshot in the repo

`planning/studio-ui-refresh/tokens.css` and `tray.css` are byte-for-byte copies
of the canvas's `project/tokens.css` and `project/tray.css` at the signed-off
version. They hold the whole system:

- After sign-off, every Studio component style that had lived in a board's own
  `<style>` was moved into `tray.css`. The 21 component sections are: app
  layout, details pane, sequencer, prop states, prop editors, variants,
  dialogs, empty states, floating panels, notifications, save version,
  versions panel, merge, graph editor, timeline (focus range, markers,
  tweens), easing editor, keyframe value popover, selection, shared props,
  GSAP and Three.js tools.
- `tray.css` has no raw hex values; everything goes through `tokens.css`.
- What stays on the boards is board scaffolding only: artboard grid areas,
  captions and state labels.
- The move was checked by a before/after pixel diff of every board. The
  changes it shows are intended: the timecode no longer splits as
  `00:03 .00`, and swatch, thumbnail and spinner rings are unified to
  `--line-strong`.

Until phase 1 lands, the canvas is still where design changes happen; re-copy
both files after any further canvas edit. Once phase 1 has a TypeScript token
module, that module is the source of truth and the canvas follows it, not the
other way round.

**Class names in `tray.css`** were prefixed during the move so they don't
collide:

| Area | Classes |
|---|---|
| Merge | `mg-*`, `side-pick`, `side-r` / `side-l` / `side-p` |
| Graph editor | `ge-*` (`ge-key`, `is-active`) |
| Timeline | `tween`, `kfv` |
| Notifications | `ntf` |
| Shared props | `sh-*` |
| Save version | `sv-*` |
| Versions | `v-item`, `v-*` |
| GSAP | `gs-*` |
| Empty states | `empty-card` |
| Prop editors | `checker` |
| Details pane | `grph-sum` |

The hover-to-sequence diamond is `.dia.is-hover`. These names are for the
canvas only; phase 1 picks its own names in CSS modules.

### Fixes made in review (all in `tray.css` unless noted)

- **Floating mode:** no shadows on panes, capsules or Publish. Only the raised
  top edge stays. Resize handles are 1.5px quarter-arc lines inset 4px from
  each corner, following the pane radius. The floating sequencer bar uses the
  docked grid: a 180px left column, the transport centred, tools on the right.
- **Sequencer parent rows** (Box / 0, pos…): solid `.pbar` bars from the first
  key to the last, with 2px inset lines at each end and the name inside.
  Coloured as a mix of `--kf` and `--panel`. Aggregate diamonds are gone from
  parent rows.
- **Hierarchy guides:** details-pane nest lines run down the centre of the
  parent's chevron at every level. The outline tree has a 1px `--line` guide
  under each ancestor's chevron (`.ti::before`, depths 1–4).
- **Alignment:** the focus caret is centred in the field. `⌘` is an inline SVG
  at cap height inside an inline-flex `.kbd`. Notification and toast icons are
  centred on the title line. The unread dot sits 4px in from the item's
  top-left. The zoom thumb sits at 50%.
- **Graph editor icon:** a steeper S curve, `M2.5 13.5C10 13.5 6 2.5 13.5 2.5`,
  used on every board.
- **No-project snippet:** breaks only where JS allows (`import { getProject }
  from` / `'@unseenco/backstage';` / `const sheet = getProject('hero-site')` /
  `.sheet('main');`), with `white-space: pre`.
- **Prop-row colour squares** on x / y are graph-editor markers (curve colour:
  x orange, y blue; `PrimitivePropRow`, `graphEditorColors`). They were kept as
  they are. The user didn't say whether to restyle them.

### Surfaces added in review

`Tray-Shared-Props`, `Tray-Selection`, `Tray-Timeline`, `Tray-Prop-Editing`,
`Tray-GSAP`, `Tray-Threejs-Tools` and `Tray-Merge`, under "More Studio
surfaces". Each one's copy and states come from the Studio source.

- **Shared props** (three-vanilla-devtools shared meshes): a Shared Materials
  folder in the outline and link icons on the meshes that use it. Each mesh's
  details end with a section for the shared material. The "Used by" chips on a
  selected material are new: Studio doesn't show this yet.
- **Selection:** a shift-drag marquee with a count, a drag showing ghost copies
  and the offset with snapping to the playhead, and a Copy / Delete menu.
- **Timeline:** markers, the focus range, tween names, every right-click menu,
  and the easing editor plus the other popovers.
- **GSAP:** TW/TL/ST badges, clips with a row per child tween, a
  ScrollTrigger row, and a read-only details panel.
- **Three.js tools:** the scene picker, the camera switch, orbit modes, the
  transform tools and the space toggle.
- **Merge** (based on `UIRoot/MergeDialog.tsx`, with value formats from
  `remoteVersions/merge/describe.ts`): the conflict table with a side picker
  for each row, the keyframe conflict detail, the field-level colour diff, and
  footer, loading and "Nothing to merge" states. The picked side shows only as
  a colour fill plus outline, with no dot.
- **Left out:** the clear state menu and debug helpers (dev-only), docked
  resize handles, and multi-object details (Studio has only a TODO for it).

### Prop-state marks (accepted; in `tray.css` and on every board)

The old marks were all diamonds told apart by shade, so "changed" and "on a
keyframe" were too hard to tell apart. The new system has two signals that never
share a job:

- **Shape is how the prop is driven:** a dot means static, a diamond means
  sequenced.
- **Yellow fill (`--unsaved`, #f5d36b) means changed from saved.** It applies to
  both static and sequenced props.
- **The ring means the playhead is on a keyframe.** It is independent of fill.
- A default value has no mark. A transient value (set by code) is an outline
  with an italic value.
- The four sequenced states:
  - cream outline: between keys
  - cream fill with a cream ring: on a keyframe
  - yellow fill: changed, not on a keyframe
  - yellow fill with a yellow ring: changed, on a keyframe
- **Hovering anywhere on a row** shows a filled diamond in the mark slot.
  Clicking it sequences the prop. A default row gets a white diamond, and a
  changed row's yellow dot becomes a yellow diamond.
- These marks are in `tray.css` ("Prop states") and replace the old gutter
  diamonds on Main, Floating, Shared-Props, Tokens and Prop-Editing.

### Tokens added in review

- `--side-remote` #7fb2f0, `--side-local` #f4b06a and `--side-published`
  #868688, for merge and version sides. The Tokens editor has a "Version
  sides" group.
- Changed state reuses the existing `--unsaved` #f5d36b; there is no separate
  `--changed`.
- Added while moving the board styles: `--line-strong`, `--track-bg`,
  `--grid-row`, `--chip-shadow`, `--unsaved-soft`, `--curve-a`, `--curve-b`,
  `--handle-ring`, `--checker`, `--cp-sv-bg` and `--cp-hue-bg`.

### Behaviour rules (not in CSS)

These are shown on the boards but are behaviour, so phase 2 and later must
implement them in components:

- **Sequencing from a row:** hovering anywhere on a prop row shows the sequence
  diamond in the mark slot, and clicking it sequences the prop.
- **Keyframe arrows:** on a sequenced prop, the previous/next keyframe arrows
  show on hover only.
- **Keyframe ring:** the ring follows the playhead, so it shows only while the
  playhead is on a keyframe.
- **Changed state:** yellow shows only while a value differs from saved, and
  clears on save or revert.
- **Transient values:** a value set by code shows as an outline with italic
  text, and is never saved.
- **Never animated:** the playhead, scrubbing, values while dragging, and
  keyframe, handle and pane drags.
- **Image props:** upload on click or on drop.
- **Merge:** a merge row needs a side picked before Apply is enabled.
  "Restore auto-merge" brings back the computed picks.
- **Not in Studio yet:** the "Used by" chips on shared materials are new and
  need a who-uses-this lookup. Clear state uses a popover, not
  `window.confirm`.

## Next steps

### Phase 1 result (2026-12-19)

Phase 1 (Foundation) is done on branch `worktree-studio-ui-phase1`.

- **Tokens:** `backstage/studio/src/styles/tokens.ts` is now the source of
  truth. It ports `studioDerive()` from Tray-Tokens: the same knobs (with C's
  values as defaults) derive every token, and each canvas `--x` is emitted as
  `--studio-x` (so `var(--panel)` → `var(--studio-panel)`). All 96 values match
  `planning/studio-ui-refresh/tokens.css`. The canvas follows this module from
  now on.
- **accentHex:** the default accent keeps C's roles (cream `#eaddcd`). Any
  other `studio.initialize({accentHex})` drives the action, selection and
  keyframe roles together. Unsaved, status and version-side roles are fixed.
- **Legacy tokens:** `uiComponents/studioTokens.ts` still emits the old
  `--studio-*` set for surfaces on styled-components, with its own default
  accent `#617a8d`, so they look unchanged. Five legacy names clashed with the
  new ones and were renamed: `--studio-legacy-accent`, `-accent-soft`,
  `-danger`, `-radius`, `-row-gap`. Delete the file when the last surface moves.
- **Sheets:** `styles/styleRegistry.ts` adopts every sheet (tokens first, then
  CSS modules in import order) into each Studio shadow root through
  `adoptedStyleSheets`, with a `<style>` fallback. `ProvideStyles` adopts on
  mount; a new accent or an HMR update replaces a sheet in place. Nothing is
  added to the host page's `<head>`.
- **CSS modules:** `backstage/devEnv/cssModules.ts` compiles
  `backstage/studio/src/**/*.module.css` with esbuild's `local-css`. Class
  names are `<file>_<path hash>_<class>` (e.g. `notify_8d1941_item`), unminified
  even in minified builds so separate modules can't collide. The same compiler
  runs as an esbuild plugin (`createBundles.ts`, `browser-bundles`) and as a
  Vite plugin (playground, with HMR). Jest maps `.css` to `identity-obj-proxy`.
  Variants and states are `data-*` selectors; `:global(#pointer-root.normal)`
  replaces `pointerEventsAutoInNormalMode`. Always use the imported class map
  (Studio is `sideEffects: false`, so a bare `import './x.module.css'` is
  dropped). Nesting and `@starting-style` pass through as written.
- **Base UI:** `@base-ui/react` 1.10 (React 18 peer) is a bundled dev dependency
  of the `backstage` workspace. `uiComponents/studioPortal.tsx` provides the
  portal layer inside the shadow root; pass `useStudioPortalContainer()` as a
  part's `container`. It is `null` until the layer mounts, and Base UI waits
  rather than falling back to `document.body`.
  `studioPortal.test.ts` (jsdom) covers a popover and a dialog in a shadow
  root: they portal into it, take focus there, close on Escape and on presses
  outside (in the shadow root and on the host page), stay open on presses
  inside, and return focus to the trigger. No workarounds were needed.
- **Proof surface:** the notifications panel (`notify.tsx` +
  `notify.module.css`) is off styled-components and matches the
  Tray-Notifications board (`.np` / `.ntf`): head with count and Clear, type
  icons, age (`now`, `4 min`, `2 h`), docs links, dismiss on hover, footer,
  newest first. Its empty-state tooltip text uses the module too; the tooltip
  shell is still the old `MinimalTooltip`. Checked in the playground
  (`/shared/dom/`) against a local render of the board.
- **Not done in phase 1:** Geist isn't loaded, so `--studio-font` falls back to
  `system-ui` (the canvas loads Geist from Google Fonts; decide whether to
  bundle it). The unread dot and the action buttons on notifications (Reload
  from disk / Keep mine) aren't wired, because notifications don't carry read
  state or actions yet.

### Phase 2 result (2026-12-19)

Phase 2 (Primitives) is done on branch `worktree-studio-ui-phase2`, stacked on
phase 1 (not pushed). Slices 6 and 8 landed as one commit because they share
`form/BasicSelect` and the dependency removals.

- **Primitives** live in `backstage/studio/src/primitives/` (not `ui/`: the
  existing `UI/` folder collides on case-insensitive file systems). Import from
  `@unseenco/backstage/studio/primitives` or a component's own file. None of it
  is published API.
  - Controls: `Button` (secondary, primary, ghost, quiet, danger; `selected`;
    `icon`), `IconButton` (md/sm, play, `selected`, `badge`; `label` is
    required and becomes `aria-label`), `Kbd`, `SegmentedControl` (toolbar,
    row, bare; icon-only options get a tooltip), `TextInput` / `TextArea` /
    `SearchInput` / `FieldLabel`, `Chip` (numeric values use the mono face).
  - Overlays: `Tooltip` (+ `TooltipContent`, one `TooltipProvider` delay
    group mounted in `ProvideStyledShadow` and `UIRoot`), `Menu` /
    `ContextMenu` / `MenuItem` / `MenuHeader` / `MenuSeparator`, `Popover`
    (+ `PopoverSurface` and parts for hand-positioned popovers), `Dialog` and
    `AlertDialog`. Popups portal into `useStudioPortalContainer()` and set
    `pointer-events: auto`.
  - States are pseudo-classes plus `data-*`; `data-pin="hover|active|focus"`
    pins one for the gallery. Controls take `pointer-events` from
    `:global(#pointer-root.normal)` like the rest of Studio.
  - Motion: 140/180/240ms and one curve from the tokens; a new `--studio-rise`
    token is where popups enter from. Reduced motion caps durations at 100ms
    and sets `--studio-rise: none` (an `@media` block in the token sheet).
- **Gallery:** `/shared/studio-gallery/` in the playground. Every primitive and
  state side by side in its own shadow root with Studio's sheets adopted, plus
  the Tray-Tokens knobs driving `deriveStudioTokens()` (saved in
  `localStorage`). Checked against a local render of Tray-Components: buttons,
  icon buttons, segmented controls, chips, fields, menu items and tooltips
  match. The board's containers row (menu, popover, toast) needs the canvas
  runtime, so those were compared against `tray.css` instead.
- **Notifications** have their own store (`notificationsStore.ts`,
  `useSyncExternalStore`, dedupe by title and message); `react-hot-toast` is
  gone.
- **Tooltips:** one system. `useTooltip`, `BasicTooltip`, `MinimalTooltip`,
  `ErrorTooltip`, `TooltipWithIcon`, `TooltipContext` and chordial's tooltip
  actor (with its hover and mousedown actors) are deleted. Native `title=`
  stays only on truncated text, SVG `<title>`s and `LengthIndicator`'s
  decorative cover.
- **Dialogs, menus, popovers:** the UIRoot dialogs use `Dialog` /
  `AlertDialog`; `StudioDialog` is deleted. The simple context menu and
  `BasicPopover` use the menu and popover surfaces. `usePopover`,
  `ChordialOverlay`, `form/BasicSelect` and the roots read the portal from
  `useStudioPortalContainer()`.
- **Buttons, switches, selects, icons:** `ToolbarIconButton`, `PinButton`,
  `ToolbarSwitchSelect`, `DetailPanelButton`'s caller and the string-literal
  switch use the primitives; `form/BasicSelect`'s popup uses the menu classes.
  Deleted: `selects/BasicSelect`, `ProvideTheme`, `ToolbarDropdownSelect` (and
  its `index.ts` export, approved), `ToolbarSwitchSelectContainer`,
  `DetailPanelButton`, `BasicSwitch`, `BasicCheckbox`, `usePopoverPosition`.
  The `react-icons` imports are Studio SVGs now. `reakit`, `react-icons`,
  `@types/react-icons` and `react-hot-toast` are out of `backstage/package.json`.
- **Left for phase 4 (surface restyles):** MergeDialog's side picker
  (`PickControl`/`Segmented`, which allows no selection) and its `$tone` bulk
  buttons; `BasicToggle` (BooleanPropEditor); `BasicNumberInput`; the rest of
  each surface's styled-components. The string-literal segmented editor lost
  `autoFocus` (SegmentedControl has none yet).
- **Still open:** Geist isn't loaded (falls back to `system-ui`).

### Phase 3 result (2026-12-20)

Phase 3 (React 19, Studio only) is done on branch `worktree-studio-ui-phase3`,
stacked on phase 2 (not pushed). Six commits, one per slice below; each passed
typecheck, lint, tests, `yarn cli build` and the playground build where it was
committed.

- **React:** Studio, browser-bundles, the playground and Jest run React 19.3.1
  (`^19.2.0`). Host apps are untouched: Studio's dist bundles its React, and
  the published peer ranges are unchanged (`@unseenco/backstage`: optional
  `react >=16.8.0`; the bindings: `react: *`). Studio's `index.js` grew from
  1,208 KB to 1,289 KB minified (react-dom 19 is larger).
- **Types:** TypeScript stays 5.3.3. `@types/react` 19.2.17 and
  `@types/react-dom` 19.2.3 are pinned exactly (later ones need TS 5.6); bump
  them together with TypeScript. Root `resolutions` keep a single
  `@types/react`. `packages/react` still typechecks against its own
  `@types/react` 17.
- **Sweep:** `React.VFC` → `React.FC` (52 files), `JSX` → `React.JSX`, `useRef`
  initial values, ref callbacks that return nothing, typed `ReactElement` props
  in `PopoverPositioner`, and `EasingOption` no longer spreads `easing` onto a
  div. No string refs, `ReactDOM.render`, `findDOMNode`, `defaultProps` or
  `propTypes` were left to remove. Tests take `act` from `react`.
- **Dependencies:** removed `react-shadow`, `react-use-gesture`,
  `react-colorful`, `prop-types`, `@types/prop-types` (no importers) and
  `react-use` (Studio has `utils/useWindowSize.ts`). `react-is` is 19.
  `@types/styled-components` is 5.1.36. Kept as they are: `@base-ui/react`,
  `styled-components` 5.3.11 (no warnings in the playground),
  `react-error-boundary` 3, `react-merge-refs` 2.
- **Flyout labels:** `ToolConfigFlyoutMenu.label` is now `string` in the
  published types (was `string | React.ReactElement`; approved by the user on
  2026-12-20). An element made by the host's React can't render in React 19,
  so if an untyped extension still passes one, Studio shows the flyout's
  `title` (or `…`) and warns once (`renderableLabel`, tested). Studio's own
  toolbar still passes an icon element through the internal
  `FlyoutMenuConfig`.
- **Ref as a prop:** the primitives' eight `forwardRef`s are plain `ref` props.
- **Compat:** both fixtures pass. `vite-react18` now renders `useVal()` from
  `@unseenco/backstage/react`, and its build was loaded in a browser once:
  Studio (React 19) and the host (React 18.3) run side by side, selection
  works, no errors. Its selection effect had no deps array and looped
  ("Maximum update depth exceeded") on load; fixed. Run the compat install on
  Node 22 like CI: on Node 26, `buffer-equal-constant-time` (via verdaccio)
  crashes on the removed `SlowBuffer`.
- **Playground check:** `/shared/studio-gallery/` and `/shared/dom/` (toolbar
  tooltips, the outline and prop context menus, the select popup, sequencing
  a prop and adding a keyframe, the playback tooltips, the Clear state flyout)
  work on React 19 with no console warnings or errors.
- **Deferred to phase 4:** `<Activity>`, React Compiler, the JSX automatic
  runtime (`"jsx": "react"` in `tsconfig.base.json`), and the 12 `forwardRef`s
  outside the primitives (they go as each surface is rebuilt).

### Phase 4a result (2026-12-20)

Phase 4a (slices 1–6 of the plan below) is done on branch
`worktree-studio-ui-phase4`, stacked on phase 3 (not pushed). One commit per
slice plus a small follow-up fix to slice 6.

- **App shell:** `DockedLayout` and `BasePanel` on module CSS, with pane cards,
  resize handles in the gutters, the floating `PaneBar`, and the `PreviewBar`
  capsule. `PointerEventsHandler` takes `ref` as a prop.
- **Toolbars:** the C · Tray capsules, breadcrumbs (project › sheet plus the
  variant pill), the unsaved status (on the tray when docked, in the Save
  capsule when floating), Save version (`SaveVersionPopover` on `Popover`),
  Publish, notifications, and the Details/Versions switch. Extension toolsets
  and flyouts sit on the primitives. Clear state is a menu whose two items
  open a confirm popover, not `window.confirm`. `Menu` gained `tooltip`;
  `Popover` gained `anchor` and `finalFocus`, and its trigger is optional.
  `PinButton` and `ToolbarIconButton` (two `forwardRef`s) are gone.
- **Outline:** 28px tree rows with depth guides, folder/sheet/variant/object
  icons, the active variant tag, the override and unsaved dots, and the filter
  on `SearchInput`. `ObjectListObjectIcon` is gone.
- **Prop editor controls:** `BasicNumberInput` (value fill whose edge is the
  handle, drag and edit rings, a field look when standalone),
  `BasicStringInput` (with a `field` variant), `BasicToggle` on
  `SegmentedControl`, the `BasicSelect` trigger, and the Rgba (picker in a
  `Popover`), Image and File editors (upload on click or drop, thumbnail,
  delete on hover) and the colour picker. `SegmentedControl` has `autoFocus`
  again, for the string-literal editor. Clicking the selected Off/On segment
  now does nothing (the old toggle flipped on any click).
- **Details:** 32px rows with a 4px gap, group headers with a count, nest
  guides through the chevron, and x/y/z vectors as a label plus mini chips
  (underlined on a keyframe). The head shows the object's path, its mark and
  an Object actions menu (and a close button when floating). Empty state,
  project details, props shown from other objects (`.sh-*`) and the GSAP
  read-only details are restyled too. Details no longer imports
  `studioTokens`.
- **Prop-state marks:** `PropStateMark` (in `propEditors/`) draws every mark
  from "Prop-state marks". `DefaultValueIndicator` and
  `NextPrevKeyframeCursors` keep their props but render it, so the compound
  rows and the GSAP indicator follow. Hovering a row shows the diamond that
  sequences it; on sequenced props the keyframe arrows grow into a pill on
  hover only. `SavedStateDiamondWrapper` and `propIndicatorIcons` are gone. A
  saved variant override has no mark, as the boards say (the old blue mark is
  gone).
- **`<Activity>`:** `UIRoot/RightPanes` keeps Details and Versions mounted
  when you switch between them; Versions mounts on its first opening, and
  only while remote versions are configured.
- **Checks:** on Node 22.18, typecheck, `lint:all`, `yarn cli build`, the
  playground build (no Studio CSS in a document stylesheet) and both compat
  fixtures pass. `yarn test` passes on Node 26 (745 tests); on 22.18 the two
  `packages/versions-server` Worker suites fail because `undici` 8 needs Node
  ≥ 22.19 (`removeAbortListener is not a function`). Phase 4 doesn't touch
  that package, and CI's `22.x` is newer. In the playground: the gallery,
  `/shared/dom/` docked and floating (toolbar tooltips, the outline and prop
  context menus, the select popup, the colour picker, sequencing a prop and
  adding a keyframe from its mark), `/shared/remote-versions/` (Save version,
  the Details/Versions switch) and `/shared/gsap-time-mode/`. No React
  warnings.
- **Left as they are:** the floating Details card has no grip (it was never
  draggable). Nested prop rows keep a mark gutter, which the board leaves
  out, because nested props can be sequenced. There's no unsaved-change count
  for the status, and the Save version summary has no per-prop list
  (`pendingProjectChanges` only gives counts). The "/" filter shortcut isn't
  wired. A translucent colour shows `#rrggbbaa` instead of `#rrggbb` plus a
  dim alpha, and the picker has no hex/alpha row (`.cp-row`). The legacy
  right-click menus still open at the row's left edge (slice 8).
- **Still on legacy tokens and styled-components:** 72 Studio files still
  import styled-components: the sequencer chrome (phase 5), `MergeDialog`,
  `VersionsPanel`, `uiComponents/Popover/*`, the simple context menu and a
  few leftovers. `uiComponents/studioTokens.ts` is still read by the
  sequencer, `MergeDialog` and `VersionsPanel`, so it stays.
- **`forwardRef`s left (8):** `BasicPopover`, `PopoverArrow`, `BaseMenu`,
  `EasingOption` (slice 8), `derive-utils` (slice 10), and the three sequencer
  connectors (phase 5).

### Phase 4b result (2026-12-20)

Phase 4b (slices 7–10) is done on branch `worktree-studio-ui-phase4b`,
stacked on phase 4a (not pushed). One commit per slice.

- **Merge dialog (7):** `MergeDialog` on module CSS and the version-side
  tokens. The side picker is a `SegmentedControl` with `allowEmpty`, so a row
  starts with no side; Apply stays disabled until every row has one, and
  "Restore auto-merge" brings the computed picks back. The bulk buttons are
  `Button`s with `tone`. The other UIRoot dialogs lost their fixed 360px width
  and follow `.dlg`.
- **Sequencer popovers (8):** `BasicPopover` and `PopoverArrow` sit on
  `PopoverSurface`, with `ref` as a prop. A `PopoverForm` (head, labelled
  field, help line) carries the marker, tween name, playhead position and
  length popovers; the marker and tween fields use `variant="field"`. The
  keyframe value popover has a head (prop, "at 2s", dim path). The easing
  editor follows Tray-Timeline: a mono range in the head, `SearchInput`, a
  4-column grid that scrolls, and plain-circle handles. `EasingOption` and the
  two connectors' curve popovers lost their `forwardRef`s.
- **Right-click menus (8):** the simple context menu renders a new
  `PointerMenu` primitive (a `Menu` opened by code, anchored to the pointer),
  so every legacy menu (outline, props, keyframes, connectors, tracks,
  playhead, markers) opens at the pointer. `BaseMenu` and `Item` are deleted.
  The old 20px pointer-leave auto-close is gone: menus close on a pick,
  Escape or an outside press. `ContextMenuItem` gained `danger`.
- **Stacking fix (8):** the portal layer was under the floating panes (z 51
  against `BasePanel`'s 1000), so popovers opened from the floating sequencer
  were invisible. It is now 1001. `BasicPopover` dropped its z-index 10000 to
  1, so a right-click menu opened over a popover draws on top.
- **Versions pane (9):** `VersionsPanel` on module CSS against Tray-Versions:
  a head with the count, Refresh and Show details; the tabs on
  `SegmentedControl`; rows whose actions (Preview, Rename, Delete, and in dev
  mode a More menu with Download JSON) show on hover or while previewing; the
  previewing row in accent; the "Based on" line; the changes pill (comparing,
  merges cleanly, conflicts); Merge… and Dismiss/Reopen; rename and delete
  cards; the undo bar; the footer; and the empty, loading (skeleton), access
  key and error states. Test ids are unchanged.
- **Wrap-up (10):** `derive-utils` lost its `forwardRef` (`ref` passes through
  as a prop). `RoomToClick`, the GSAP kind badges and
  `DomElementHighlightOverlay` moved to module CSS; the badges now follow the
  outline's `data-selected` (the old `.selected` class no longer existed).
  `SVGIcon` was unused and is deleted. Studio's `:host` font reads
  `--studio-font` instead of the legacy `--studio-font-ui`.
- **`<Activity>`:** none of the popovers use it. They read live state when
  they open, and a hidden easing editor would keep its temporary transaction
  alive. `RightPanes` (4a) stays the only use.
- **Checks:** each slice commit passed typecheck, `lint:all`, `yarn test`
  (Node 26, 748 tests), `yarn cli build` and the playground build (no CSS
  files). The full run, with both compat fixtures on Node 22.18, is at the end
  of the branch. In the playground: `/shared/dom/` with the floating sequencer
  (every popover above, the easing editor, right-click menus on the outline,
  props, keyframes, connectors, playhead and markers, the select popup,
  sequencing a prop and adding keyframes), `/shared/remote-versions/` in dev
  and normal mode (the merge dialog, and the Versions pane: preview, rename,
  delete and undo, the More menu, Forget key and the access key state, docked
  and floating), `/shared/gsap-time-mode/` (badges, the target highlight) and
  the gallery. No React warnings. The only console errors are Vite HMR's after
  edits (`focusRangeStripTheme` in a circular import, or a stale module),
  which a fresh load (or touching the file) clears.
- **Left as they are:** number fields in popovers keep the standalone
  right-aligned look and have no unit suffix, unlike the boards. The easing
  editor's single input is still both search and `cubic-bezier(…)` entry, and
  its handles stretch into ellipses with the curve's 0..1 viewBox (phase 5,
  with the curve rendering). Escape in the marker field only blurs it; the
  popover stays open until an outside press.
- **Still on styled-components (54 Studio files):** 51 are sequencer chrome
  (phase 5), plus `css.tsx` (the `:host` reset and `PortalLayer`),
  `BasePanel/common.tsx` and `propEditors/utils/propNameTextCSS.tsx` (read
  only by four sequencer rows now).
- **Who still reads `uiComponents/studioTokens.ts`:** `css.tsx`
  (`refreshStudioTokenSheet`, which also adopts the new token sheet),
  `Studio.ts` (`setStudioAccentHex`), the gallery's `GalleryShadow`, and the
  token tests. Legacy-only names are read by 15 sequencer files and nothing
  else: `--studio-legacy-radius`, `--studio-legacy-accent(-soft)`,
  `--studio-accent-{hover,secondary,soft-*,70,85,95,playhead*,sunblock*}`,
  `--studio-chip-bg-hover`, `--studio-panel-bg`, `--studio-surface-active`,
  `--studio-row-height` and `--studio-text-{label,muted}`. Deleting the file
  means moving the sheet refresh and the accent setter onto `styles/tokens.ts`
  once those names are gone.
- **`forwardRef`s left (1):** `ConnectorLine` (phase 5). The connectors' other
  two went with their popovers in slice 8.

### Phase 5a result (2026-12-20)

Branch `worktree-studio-ui-phase5`, stacked on phase 4b (`274f707b`). Ten
commits: slices 1–8 of the "Phase 5 slice plan", a playhead fix and this
wrap-up. Each slice passed typecheck, lint, tests, `yarn cli build` and the
playground build on Node 22 on its own. Not pushed.

- **Performance** (production build, `/shared/sequencer-stress/`, 240 tracks
  and 1,920 keyframes, panels docked; details under "Phase 5 slice plan"):

  | | Baseline | After 5a |
  |---|---|---|
  | React renders a second in playback | 133,000 | 199 |
  | React commits a second in playback | 85 | 2.4 |
  | Playback FPS, desktop / mid-range | 46.5 / 22.0 | 118 / 61 (the display's rate) |
  | Scrub, desktop: main-thread tasks | 6.9 s | 1.8 s |
  | Scrub, mid-range | 10.3 s of long tasks, 197 slow frames | 2.7 s of tasks, no long tasks, 3 slow frames |
  | Open the sequencer, desktop / mid-range | 460 / 1,030 ms | 37 / 71 ms |
  | Dock the panels, desktop / mid-range | 784 / 1,534 ms | 85 / 159 ms |
  | Elements in Studio's shadow root | 15,751 | 2,225 |
  | JS heap peak in playback, desktop | 1.2 GB | ~350 MB |

  What made the difference: the left rows stopped following the playhead
  (slice 2), rows are virtualised in-house (slice 3), each track has one
  gesture controller instead of ten hooks per dot (slice 6), and the playhead
  writes its position outside React (slice 8). What's left in playback is
  core's own interpolation and the rows' keyframe navigation when the
  playhead crosses a key.
- **Surfaces on module CSS:** the left rows (`.tr`), the tracks, keyframes,
  connectors, aggregates and clip bars, the time ruler, ticks and grid, the
  hovered-time stamp, markers, the focus range, the length indicator, the snap
  hit zones, the scrollbar and the playhead. `propNameTextCSS` and
  `ConnectorLine`'s `forwardRef` are gone, and so are `SingleKeyframeDot`,
  `BasicKeyframeConnector` and `SnapCursor.svg`.
- **Behaviour changes, all from the boards or the plan:** 26px track rows; a
  28px ruler, so rows start 10px lower; the playhead's time is in its head
  (the hover tooltip went); markers show their name inline in the ruler with
  a dashed line down the tracks; the focus range is a pill with slim thumbs
  (the gradient margins went); the length handle sits in the ruler.
- **Fixes on the way:** the tween name popover leaked a temporary transaction
  per keystroke, so the label stuck and undo skipped it; `BasicStringInput`'s
  deferred focus threw when its popover had closed; the
  `TopStrip`/`FocusRangeStrip` import cycle behind the HMR "Cannot access
  'focusRangeStripTheme' before initialization" error is gone.
- **Checked in the playground** (veamos, CDP input only): the stress page
  (every slice's surfaces, keyframe and connector drags, selection, menus,
  popovers, markers, the focus range, length, scrollbar, snapping, playback),
  `/shared/dom/` floating and docked (sequencing props, adding keyframes),
  `/shared/gsap-time-mode/` (clip rows and a clip drag), `/shared/three-vanilla/`
  (sequencing a prop) and the gallery. No React warnings or errors from these
  changes; one `prism.effect() does not run in cold prisms` warning appeared
  once while docking (`mousePositionD` read by `FrameStampPositionProvider`,
  not touched here).
- **Left for 5b:** 16 sequencer files still on styled-components (the panel
  shell, `DopeSheet`, `HorizontallyScrollableArea`,
  `VerticalScrollContainer`, playback controls, the graph editor and its
  toggle, the GSAP child and ScrollTrigger track rows, and
  `DeterminePropEditorForSingleKeyframe`), plus `css.tsx` and
  `BasePanel/common.tsx`. Legacy token names are now read by four files
  (`DopeSheet`, `DeterminePropEditorForSingleKeyframe`, `GraphEditorToggle`,
  `PlaybackControls`). `LeftRow` (in `AnyCompositeRow.tsx`) has a
  `forwardRef` that React 19 doesn't need. The panel's bottom-right resize
  corner covers the scrollbar's end handle by 4px, as before.

### Phase 5b result (2026-12-20)

Branch `worktree-studio-ui-phase5`, on top of 5a. Six commits: slices 10–14
of the "Phase 5 slice plan" and this wrap-up. Each slice passed typecheck,
lint, tests, `yarn cli build` and the playground build on Node 22 on its own;
slice 14 also passed the compat install and run. `yarn test` passes on
Node 26 (127 suites, 747 tests, 2 skipped). Not pushed.

- **Surfaces on module CSS:** the sequencer bar (`.sq-bar`: crumbs,
  transport, timecode `.tc`, zoom, the graph editor toggle and close), the
  panel shell, `DopeSheet`, `VerticalScrollContainer`,
  `HorizontallyScrollableArea`, the graph editor (`.ge-*`: curves, keys,
  handles, the value axis), the GSAP child and ScrollTrigger rows
  (`.clip.child`, `.clip.st`), the easing editor's curve (`.ez-cv`) and the
  keyframe value popover's rows. Studio has no styled-components file left:
  every style is an adopted sheet (62 on the stress page, no `<style>`).
- **Tokens:** `setStudioAccentHex`, `refreshStudioTokenSheet` and
  `getStudioDesignTokens` live in `styles/tokens.ts`;
  `uiComponents/studioTokens.ts`, its test and its 54 legacy names are gone
  (nothing read them). `css.tsx` registers the shadow root's base styles
  (`:host` and the `*` reset) as a sheet and draws the portal layer itself;
  its unused `theme`, `panelUtils` and `pointerEventsAutoInNormalMode` went,
  and so did `BasePanel/common.tsx`'s unused title bar. `styled-components`,
  `@types/styled-components` and `polished` left `backstage/package.json`
  (dev dependencies of a private package, bundled; consumers see no change).
  The playground keeps `styled-components` for its own home page and image
  demo. `LeftRow` takes `ref` as a prop; Studio has no `forwardRef` left.
- **Performance** (production builds of 5a's end, `6472b174`, and 5b's end,
  `482eba34`; the stress page with `?play`, panels docked, nothing selected;
  setup as in "Phase 5 slice plan"). The slices were visual and the numbers
  stay where 5a left them:

  | | 5a end | 5b end |
  |---|---|---|
  | Renders / commits a second in playback, desktop | 168 / 2.3 | 180–228 / 2.3–3.2 |
  | Playback, desktop: FPS, main thread per frame (p50) | 118.8, 1.4 ms | 118.6, 1.3 ms |
  | Playback, mid-range: FPS, main thread p50 / p95 | 61.1, 3.3 / 4.1 ms | 61.0, 3.1–3.4 / 4.4–5.1 ms |
  | Graph editor open (2 props): renders a second, main thread p50 | 140, 1.3 ms | 131–224, 1.4 ms |
  | Open the graph editor in playback, to the second frame (median of 6) | 22 ms | 20.5 ms |
  | Elements in Studio's shadow root (graph editor open) | 2,222 (2,025) | 2,230 (2,041) |

  The renders are the same components in both (the rows' keyframe
  navigation as the playhead crosses keys), so the range follows how many
  keys a 6 s window crosses; neither the bar's timecode nor the graph editor
  renders during playback. The JS heap is a sawtooth with the same floor
  (80–95 MB) in both; its peaks depend on when the collector runs.
- **Behaviour changes, from the boards or decided here:**
  - One 34px bar in both modes, like the other panes' bars (the docked
    board draws it at 38px), so rows start 8px lower. The floating bar keeps
    every control and drags the panel. The timecode uses the playhead's
    format. Play's tooltip shows its shortcut, Space.
  - The graph editor toggle is an icon button in the bar (Tray-Main), not a
    Keyframes / Graph segmented control as the plan said: the graph editor is
    a split under the dope sheet, not a view that replaces it.
  - Graph editor: tracks use the boards' curve colours (`--curve-a`,
    `--curve-b`, then four more); keys are dots ringed in the panel colour,
    white when selected, larger on hover; handles are hollow knobs that fill
    while dragged; a value axis shows the first scalar track's range in its
    colour, over rows at quarter heights. Handles still show on every bezier
    segment, and the board's dashed hold line past the last key isn't drawn.
  - GSAP: clips have the label at the start and the duration after it
    (`.gs-dot`, `1.20s`); timeline children are 12px `.clip.child` bars;
    ScrollTriggers are accent-tinted `.clip.st` (their tweens a lighter
    version the board doesn't draw).
  - Easing editor: round handles, square end keys, the curve in the
    keyframe colour, and dashed lines at 0 and 1 once a handle stretches the
    space; the dot grid, the gradient fill and the four named colours of
    other selected curves went (those draw in `--text-4`).
  - The sequence position and length popovers' fields start at the left
    with an `s` suffix (none in page mode); the keyframe value popover's
    rows use the board's chip.
- **Checked in the playground** (veamos, CDP input only): the stress page
  (the bar floating and docked, play, the timecode, the Play tooltip, the
  zoom, the graph editor: key and handle drags, hover, the axis, the curve's
  Delete menu and the keyframe popover; the easing editor's handles and
  stretching; the position popover; the keyframe value popover),
  `/shared/dom/` floating and docked (sequencing a prop, the graph editor
  docked), `/shared/gsap-time-mode/` (clips, a child clip drag and undo),
  `/shared/gsap-page-mode/` (ScrollTrigger rows), `/shared/three-vanilla/`
  (sequencing a prop) and the gallery. No React warnings or errors.
- **Left as they are:** under the graph editor the rows' column is empty, as
  before. The playground's chunk for Studio's shared code is named after
  `tokens.ts` now (`tokens-*.js`), which is only a file name.

### Phase 5 slice plan

Branch `worktree-studio-ui-phase5`, stacked on phase 4b. One commit per
slice, and each slice passes typecheck, lint, tests, `yarn cli build` and the
playground build on its own. Surfaces move to a `.module.css` beside them,
ported from `tray.css` (`var(--x)` → `var(--studio-x)`), with states on
`data-*`. New parts go through the gallery first where that helps, and are
compared against the matching `Tray-*` board. Performance slices are measured
before and after, on the page below, and their numbers go into this note.

**Where things stand:** 51 sequencer files import styled-components (about
10,000 lines), plus `css.tsx`, `BasePanel/common.tsx` and
`propEditors/utils/propNameTextCSS.tsx`. By surface:

| Surface | Files |
|---|---|
| Panel shell | `SequenceEditorPanel`, `DopeSheet`, `VerticalScrollContainer` |
| Left rows | `Left`, `AnyCompositeRow`, `PrimitivePropRow`, `sequencerLeftPanelLayout` (+ `propNameTextCSS`) |
| Tracks and keyframes | `Right`, `Row`, `DopeSheetBackground`, `HorizontallyScrollableArea`, `DopeSheetSelectionView`, `FocusRangeCurtains`, `KeyframeSnapTarget`, `BasicKeyframedTrack`, `SingleKeyframeDot`, `SingleKeyframeEditor`, `DeterminePropEditorForSingleKeyframe`, `ConnectorLine`, `sequencerClipBarStyles`, `sequencerTrackColors`, `sequencerTrackEmphasis`, `AggregatedKeyframeTrack`, `AggregateKeyframeEditor`, `AggregateKeyframeVisualDot` |
| Right overlay | `RightOverlay`, `TopStrip`, `FrameGrid`, `StampsGrid`, `FrameStamp`, `Playhead`, `Markers/MarkerDot`, `FocusRangeZone`, `FocusRangeStrip`, `FocusRangeThumb`, `LengthIndicator`, `DopeSnapHitZoneUI`, `HorizontalScrollbar` |
| Playback controls | `PlaybackControls`, `GraphEditorToggle` |
| Graph editor | `GraphEditor`, `KeyframeEditor`, `Curve`, `CurveHandle`, `GraphEditorDotScalar`, `GraphEditorDotNonScalar`, `GraphEditorNonScalarDash` |
| GSAP rows | `GsapChildClipRow`, `GsapScrollTriggerChildRow` (left), `GsapChildClipTrackRow`, `GsapScrollTriggerTrackRow` (right) |

Legacy token names are read by 15 of them (listed under "Phase 4b result").
`ConnectorLine` keeps the last `forwardRef`.

**Measuring.** `/shared/sequencer-stress/` (new, committed) builds a busy
sequence in code: 24 objects × 10 sequenced props (pos and rotation x/y/z,
scale, opacity, colour, a boolean), 8 keyframes per track, so 240 tracks and
1,920 keyframes. `?objects=` and `?keys=` scale it, `?play` loops playback,
and `?profile` counts React renders by component (a DevTools-style hook in
`reactProfile.ts`). Studio runs without persistent storage, so each load
starts the same; the measurements dock the panels first (the toolbar's Dock
button). Numbers come from the **production** playground build
(`yarn workspace playground build`, served by `vite preview`): the dev build is
dominated by React 19's dev-only work (`jsxDEV` owner stacks and component
performance marks took 2.7 s of a 4 s playback trace), which hides the real
costs. Two settings in veamos:

- **Desktop:** the `desktop` preset (1440×900, this machine, 120 Hz).
- **Mid-range:** the `laptop-budget` preset (integrated-GPU factor 6.56) with
  the CPU 2× slower (`cpuRate: 2`; the preset has no CPU calibration). Phone
  and tablet presets are too narrow for the sequencer.

What's measured: opening the sequencer (toggling it on, to the next frame),
playback (veamos `metrics`, 6 s, looping), scrubbing (dragging along the time
ruler for 96 steps of 4 pointer moves, `trace`), React renders (`?profile`)
and the shadow root's element count.

**Baseline** (2026-12-20, before any phase 5 change):

| | Desktop | Mid-range |
|---|---|---|
| Elements in Studio's shadow root | 15,751 | 15,751 |
| Open the sequencer | 460 ms | 1,030 ms |
| Dock the panels | 784 ms | 1,534 ms |
| Playback FPS | 46.5 (p50 24.8 ms, p95 25.1 ms) | 22.0 (p50 41.7 ms, p95 50.3 ms) |
| Playback main thread | 100% busy (4.0 s of tasks in 4.0 s; ~1.0 s of it paint) | — |
| Scrub: main thread | 6.9 s of tasks in 11 s; ~18 ms per pointer move | 10.3 s of long tasks in ~15 s |
| Scrub: frames over 2 vsyncs | 196 of 742 (p95 33 ms) | 197 of 520 (p95 58 ms) |
| Scrub: drag start / end | 86 ms each (1,920 snap targets mount, then unmount) | — |
| JS heap during playback | peaks at 1.2 GB; ~60 MB/s of garbage, ~560 MB after GC | peaks at 1.0 GB |

React renders during playback (production, `?profile`): **133,000 component
renders a second**, 85 commits a second. Every one of the 240 left prop rows
re-renders on every frame (`PrimitivePropRow` 10,214/s, with its
`KeyframeNav`, `PropStateMark` and two `KeyframeNavButton`s), because
`useEditingToolsForSimplePropInDetailsPanel` reads the sequence position and
the prop's current value. The playhead renders once per frame (and its
tooltip with it); the keyframe dots don't render during playback. While
scrubbing, each pointer move re-renders all 240 rows again.

So, in order of cost: the left rows following the playhead, then the 15,751
elements nothing virtualises (opening, scrolling, and paint on every frame),
then the dots' per-dot hooks (mount time and drag start), then the playhead.

(Traces start with one long task of 1–3 s that is the profiler starting up;
the scrub figures leave it out.)

**After each slice** (production build; the baseline is the first row):

| Slice | Renders/s in playback | Playback FPS, desktop / mid | Scrub, desktop | Scrub, mid | Open sequencer, desktop / mid |
|---|---|---|---|---|---|
| Baseline | 133,000 | 46.5 / 22.0 | 6.9 s of tasks | 10.3 s of long tasks; 197 frames over 2 vsyncs | 460 / 1,030 ms |
| 2 · rows off the playhead | 2,424 | 93.8 / 40.2 | 6.1 s of tasks | 3.1 s of long tasks; 182 frames over 2 vsyncs | 480 / 1,030 ms |
| 3 · virtualised rows | 1,387 | 118.8 / 58.3 (vsync) | 1.8 s of tasks | no long tasks; 2 frames over 2 vsyncs | 66 / 133 ms |
| 8 · playhead off React | 199 | 118.3 / 61.2 (vsync) | 1.8 s of tasks | 2.7 s of tasks, no long tasks; 3 frames over 2 vsyncs | — |

After slice 2 the left rows render only when the playhead crosses one of
their keyframes (about 200 times a second across all 240 rows during
playback). Desktop playback's main thread is no longer saturated (3.1 s of
tasks in 4 s); what's left is paint and layerization (1.8 s) and core's own
interpolation of 240 tracks (~0.9 s, outside Studio). Scrubbing is now
dominated by the browser, not React: hit testing takes 2.8 s (7.8 ms per
pointer move) and layerization 1.5 s, both proportional to the element count,
which is what slice 3 cuts.

After slice 3 the docked sequencer (300px tall) mounts about 30 rows
instead of 264, and Studio's shadow root holds 2,141 elements instead of
15,751. Docking takes 116 ms on desktop and 232 ms on the mid-range preset
(was 784 / 1,534). Desktop playback holds the display's 120 Hz with 1.5 s of
main-thread tasks in 4 s, most of it core's interpolation (0.8 s); paint is
0.5 s (was 1.8 s). The JS heap peaks at 437 MB on desktop and 267 MB on the
mid-range preset (was 1.2 GB and 1.0 GB). Scrubbing spends 0.4 s in hit
testing (was 2.8 s) and 0.3 s in layerization (was 1.5 s); the mid-range
preset keeps 60 fps through the scrub. What renders during playback is now
mostly the playhead and its tooltip (about 600 of the 1,387 renders a
second), which is slice 8.

Slice 6 doesn't change playback or scrubbing, so it is measured on what it
touches, against slice 5's build (same production setup, panels docked; the
drag moves one keyframe 59px in 14 pointer moves):

| Slice 6 | Desktop, before / after | Mid-range, before / after |
|---|---|---|
| Open the sequencer (median of 5) | 56 / 37 ms | 128 / 71 ms |
| Dock the panels | 120 / 85 ms | 300 / 159 ms |
| Scroll 600px, to the next frame (median of 12) | 34 / 19 ms | 61 / 37 ms |
| Drag start (snap targets mount) | 35 / 19 ms | 50 / 29 ms |
| Each drag move's React commit | 22–26 / 10–14 ms | 43–54 / 23–29 ms |
| Drag end (pointer up, commit) | 51 / 36 ms | 102 / 75 ms |

The element count is unchanged (2,225 with 216 keyframes mounted): the dot
was already two elements; what went is the ten hooks behind each one.

Slice 8, against slice 7's build (same setup; playback is 6 s of `metrics`
with `?play`, the scrub is the 96-step drag along the ruler, started below
the playhead's new head, which is wider than the old 5px thumb):

| Slice 8 | Desktop, before / after | Mid-range, before / after |
|---|---|---|
| Renders a second in playback | 1,363 / 199 | 799 / 200 |
| React commits a second in playback | 240 / 2.4 | 120 / 2.4 |
| Playback FPS | 123.9 / 118.3 (vsync either way) | 61.2 / 61.2 (vsync) |
| Playback main thread per frame (p50) | 1.6 / 1.4 ms | 3.5 / 2.7 ms |
| Scrub: main-thread tasks | 1.87 / 1.80 s | 2.86 / 2.67 s |
| Scrub: renders / commits | 5,883 / 4,613; 253 / 48 | — |

The playhead rendered on every frame, with five tooltip components around
it; now it renders when seeking starts or stops, and what's left in playback
is the left rows' keyframe navigation when the playhead crosses a key. The
frame rate was already at the display's rate, so this shows as main-thread
time per frame (a fifth less on the mid-range preset) and as React work that
no longer competes with input. Scrubbing barely moves: its cost is core's
interpolation and the rows, not the playhead.

**5a · Rows, tracks, playhead, virtualisation**

1. **Plan and baseline.** This section, and the stress page.
2. **Perf: left rows stop following the playhead.** The rows read a small
   prism (the keyframe under the playhead, the previous and next keyframe, the
   unsaved flag) that only changes when the playhead crosses a keyframe,
   instead of the Details pane's editing tools, which also carry the live
   value. `usePrism` skips the render while the result is unchanged. Details
   keeps its own hook. Measure.
3. **Perf: virtualised rows.** A row whose whole subtree (its `top` and
   `heightIncludingChildren` from the layout tree) lies outside the scrolled
   view plus a 600px overscan renders an empty `li` of the same height
   instead, so nothing it contains mounts. The nested `ul`/`li` DOM stays,
   so the hierarchy guides, selection, keys and test ids are unchanged; a
   flat list would have meant redrawing the guides per row for no further
   gain. The scroll position and the pane's height live in an atom that
   `VerticalScrollContainer` updates; the window snaps to 200px, so scrolling
   re-renders only when it crosses an edge, and only the rows that flip.
   Written in-house (`DopeSheet/rowWindow.tsx`): the tree already has every
   row's top and height, so a library adds nothing. Measure.
4. **Left rows** (Tray-Main, Tray-Timeline). `Left`, `AnyCompositeRow`,
   `PrimitivePropRow`, `sequencerLeftPanelLayout`, the sheet/object/
   namespace/compound rows and the sequencer title (`.sq-title`): `.tr` rows
   at `--studio-track-row` (26px, was 28), depth indent, the chevron slot,
   object rows in `--studio-text` at weight 500, the highlighted row
   (`.tr.hl`), and the prop mark, keyframe arrows and graph dot in `.acts`.
   `propNameTextCSS` is deleted.
   Done as: one `LeftRow` (in `AnyCompositeRow.tsx`, on `LeftRow.module.css`)
   draws every left row, the GSAP child rows included. The hierarchy guide
   lines go (the boards' `.tr` rows have none) and with them
   `sequencerLeftPanelLayout` and its test. The graph editor toggle is the
   board's `.gdot`: filled in the curve colour when the prop is in the graph
   editor (the row's text then brightens, `.tr.in`), an outline when not.
   `.tr.hl` marks an object whose keyframes are selected, which used to get
   the plain active surface. Row heights stay inline from the layout tree
   (now 26px), not from the `--studio-track-row` token, because the right
   column positions everything from the same numbers.
5. **Tracks and keyframes** (Tray-Main, Tray-Timeline, Tray-Selection).
   `Row`, `DopeSheetBackground`, `BasicKeyframedTrack`, `SingleKeyframeDot`
   (`.kf`: selected, popover open, hover, hold keyframes), the connectors and
   `ConnectorLine` (`.span`, its `forwardRef` becomes a prop), tween names
   (`.tween`), the parent rows' bars (`.pbar`, from `sequencerClipBarStyles`)
   and the aggregate tracks, `sequencerTrackColors` and
   `sequencerTrackEmphasis`, `KeyframeSnapTarget`, the marquee
   (`.marq`) and `FocusRangeCurtains` (`.curtain`).
   Done as: `Track.module.css` holds the rows, the marquee, the curtains and
   the keyframe colours each track hands down (`--sequencer-kf*`, quieter
   under `[data-emphasis='deemphasized']`), which replace
   `sequencerTrackColors`. The dot is the board's 9px `.kf` on
   `Keyframe.module.css` (hold keyframes stay squares). `ConnectorLine` takes `ref`
   as a prop and draws `.span` and `.tween`; a connector between two
   selected keyframes is now `.span.sel` (it never showed as selected).
   `sequencerClipBar.tsx` replaces `sequencerClipBarStyles` with the same
   component names: parent bars are `.pbar`, GSAP clips keep their colours
   until slice 12. A track whose menu is open is `.trk.hl`. Rows lose the
   zebra stripes and separators (the boards have neither).
   Also in this slice: `AggregateKeyframeEditor/` (six files) was unused
   since the bars replaced aggregate diamonds and is deleted; parent bars
   were missing for projects saved before sequence variants (tracks in
   `sequence`, not `sequencesById`), which the stress page is, so the
   aggregate tracks now read the legacy field as the rest of Studio does;
   and the sequencer title gets the panel background so rows don't show
   through it when scrolled (a slice 4 regression). `KeyframeSnapTarget`
   moves to slice 7, with the markers' snap hit zones it shares
   `DopeSnapHitZoneUI` with.
6. **Perf: keyframe dots without per-dot hooks.** Today each dot runs about
   ten hooks (drag, context menu, inline popover, presence, logger, frame
   stamp and cursor locks). The dot becomes a plain element with `data-*`
   attributes; one controller per track handles pointer down, drag, click,
   right-click and hover by delegation, and mounts the popover or menu only
   for the keyframe that opened it. Snap targets stop mounting a component per
   keyframe at drag start. Measure opening the sequencer and drag start.
   Done as: `useKeyframeTrackGestures` (beside the editor) is the track's
   one controller. Dots and connectors are plain elements found by
   `data-kf-index` and `data-conn-index`; one `useDrag` on the track
   dispatches to the keyframe drag (selection drag, snapping, the temporary
   `replaceKeyframes`, click opens the value popover) or the connector drag
   (`transformKeyframes`), both moved over unchanged, and lets a press
   anywhere else through to the dope sheet (seek, Shift-marquee). `useDrag`
   gets `keepTouchAction` so the track keeps scrolling by touch, with
   `touch-action: none` on `.hit` and `.spanHit` instead. One right-click
   menu per track picks Keyframe, Tween or Keyframe Track from what was
   clicked (same items and names as before); the value, easing and tween name
   popovers mount once per track, for the keyframe that opened them, and
   only that dot re-renders (`data-active`). Connector hover is CSS; the
   tooltip wraps only connectors with a tween name. `SingleKeyframeDot` and
   `BasicKeyframeConnector` are deleted. Presence is disabled in Studio, so
   the dots keep `data-pi-key` and drop the unreachable focus ring. Snap
   targets still mount per keyframe at drag start (one cheap element each);
   slice 7 takes them with the markers' hit zones. Two fixes on the way: the
   tween name popover leaked a temporary transaction per keystroke (its
   `targets` array is new on every render, which reset the memoised
   handlers), so the typed label stuck and undo skipped it; and
   `BasicStringInput`'s deferred focus no longer throws when its popover has
   closed.
7. **Right overlay** (Tray-Timeline). `TopStrip`, `FrameGrid` and
   `StampsGrid` (`.ruler`, `.tick`), `FrameStamp`, markers (`.mk`, `.mline`),
   the focus range (`.fr`, `.fth`), the length indicator (`.past`, `.lenh`),
   the snap hit zones and the horizontal scrollbar.
   Done as: the ruler is 28px, as on the board, so rows start 10px lower
   (`tree.ts` and the sequencer's title use it). Its sizes live in a leaf
   module, `RightOverlay/rulerConstants.ts`, which ends the import cycle
   between `TopStrip` and `FocusRangeStrip` behind the HMR "Cannot access
   'focusRangeStripTheme' before initialization" error; `topStripTheme`,
   `focusRangeStripTheme` and `stampsGridTheme` are gone. The ruler is on
   `--studio-panel` (it was 92% opaque), with `.tick` seconds and fainter
   sub-unit ticks; the canvas grid reads `--studio-grid`. The hovered-time
   stamp is a mono pill that turns accent when it snaps (`.snap-tag`). The
   focus range is the `.fr` pill drawn inside a taller hit band, laid out by
   width instead of `scaleX` so its ends stay round, with `.fth` thumbs; the
   gradient margins are gone, and Disable gives the `.off` outline. Markers
   are the `.mk` pentagon with the label inline and a dashed `.mline` down
   the tracks; the popover, menu, drag and tooltip are unchanged. The length
   indicator is a chevron handle in the ruler, a dashed line, a tip-style
   "Sequence length" pill and the `.past` shade. `DopeSnapHitZone` is now a
   component on `RightOverlay.module.css` (corners as a data URI;
   `SnapCursor.svg` deleted), used by keyframe snap targets and markers. The
   scrollbar uses `--line`/`--line-strong` and tip-style labels. Z-indexes
   still come from `zIndexes`, passed inline. Checked in the stress page:
   Shift-drag creates a range, the strip and thumbs drag, the menu disables
   it; markers place, drag with snapping to keyframes, take a label and are
   removed; the length drags and undoes; the scrollbar handles drag; docked
   layout; no console errors. The panel's bottom-right resize corner covers
   the right 4px of the scrollbar's end handle, as before.
8. **Perf: the playhead** (`.ph`, `.phh`). It subscribes to the sequence
   position and writes its transform and time label directly; React renders it
   only when visibility, seeking, the popover or focus-range attachment
   change. The head shows the time, as on the boards, so the hover tooltip
   goes. Measure.
   Done as: `Playhead` renders only for seeking, the popover and focus-range
   attachment; a prism on the sequence position and the clipped space writes
   the transform, visibility, `data-pos` (for snapping) and the time (one
   text node, only what changed) on the Studio ticker. The head is the
   board's `.phh` pill with the time in it, on `Playhead.module.css`; the
   hover tooltip, `RoomToClick` and the squinch are gone, and attachment to
   the focus range shows as a key-coloured ring. Near either end of the
   visible range the head slides along so it stays over the ruler instead of
   covering the rows' column. Dragging the head, clicking
   it for the position popover, its right-click "Place marker" and snapping
   other drags to it are unchanged. Numbers above.
9. **Wrap-up.** "Phase 5a result", with the numbers after each slice.

**5b · Controls, graph editor, GSAP, popovers, tokens**

10. **Playback controls and the panel shell** (`.sq-bar`, transport,
    timecode `.tc`, zoom, the graph editor toggle as a segmented Keyframes /
    Graph control), `SequenceEditorPanel`, `DopeSheet` and
    `VerticalScrollContainer`.

    Done as: one 34px `.sq-bar` in both modes; the toggle is an icon button
    (see "Phase 5b result"). `HorizontallyScrollableArea` moved too.
11. **Graph editor** (Tray-Graph-Editor, `.ge-*`): curves, handles, scalar
    and non-scalar dots, the value axis.

    Done as: `GraphEditor.module.css` and `KeyframeEditor.module.css`; the
    axis comes from the first scalar track (`graphAxis.ts`).
12. **GSAP rows** (Tray-GSAP): the left rows with badges, clip bars
    (`.clip`, `.clip.child`, `.clip.st`) and the ScrollTrigger row.

    Done as: new schemes on the shared clip bar (`gsapChild`,
    `scrollTrigger`, `scrollTriggerChild`); the left rows were already done.
13. **Easing editor curve and popover number fields.** The curve is drawn in
    pixel space so handles stay round (today the 0..1 viewBox stretches them
    into ellipses). Number fields in popovers get the field look from the
    boards: left-aligned, with a unit suffix (`s`, `%`…).

    Done as: `BasicNumberInput` takes `unit`; the position and length
    popovers pass `s` (no `%` field exists in the sequencer).
14. **Tokens.** `refreshStudioTokenSheet` and `setStudioAccentHex` move onto
    `styles/tokens.ts`; once no file reads a legacy name,
    `uiComponents/studioTokens.ts` and its test are deleted. `css.tsx` and
    `BasePanel/common.tsx` leave styled-components; if nothing else imports
    it, `styled-components` (and `@types/styled-components`) come out of
    `backstage/package.json`.

    Done as: so did `polished`; the playground keeps `styled-components`.
15. **Wrap-up.** "Phase 5b result".

**Decisions:**

- Phase 5 is split: 5a (slices 1–9), then a stop for review, then 5b.
- Measure the production build; the dev build's numbers are mostly React's
  dev-only work.
- Virtualisation is written in-house; no new dependency.
- Behaviour changes that come from the boards: 26px track rows; the playhead
  shows its time in the head instead of a hover tooltip; aggregate diamonds
  stay off parent rows (the `.pbar` bars, accepted in round 3 review).
- React Compiler stays skipped; Geist stays unloaded (both still the user's
  call).

**Not in phase 5:** the published API (`index.ts`, entry points, `IStudio` /
`IExtension`, peer ranges), React Compiler, bundling Geist, and the
`/shared/dom/` demo's own "Add" button.

### Phase 4 slice plan

Branch `worktree-studio-ui-phase4`, stacked on phase 3. One commit per slice,
and each slice passes typecheck, lint, tests, `yarn cli build` and the
playground build on its own. Each surface gets a `.module.css` beside it,
ported from `tray.css` (`var(--x)` → `var(--studio-x)`), with states as
pseudo-classes plus `data-*`, and leaves styled-components. New shared parts are
built in the gallery first and compared against the matching `Tray-*` board.

**Where things stand:** 125 files still import styled-components. 61 are
sequencer chrome (phase 5). About 65 belong to the phase 4 surfaces: Details
with the prop editors, colour picker and GSAP details (~30), the pane shell
(9), the outline (8), the toolbars (7), the sequencer popovers (~12),
`MergeDialog` (1,310 lines) and `VersionsPanel` (1,072 lines).

**4a · Main screen**

1. **Plan.** This section.
2. **App shell.** `DockedLayout` becomes the tray (`--studio-bg`) with pane
   cards (`--studio-pane-r`, `--studio-edge`, `--studio-gap` gutters). Floating
   panes too: `PanelWrapper` (its `forwardRef` becomes a `ref` prop),
   `ExtensionPaneWrapper`, `PanelDragZone`, and `PanelResizeHandle` with the
   quarter-arc corner handles. Also `DockResizeHandle`, `PreviewBar` and
   `BasePanel/common`. The sequencer pane gets only its card; what's inside it
   is phase 5.
3. **Toolbars.** `GlobalToolbar` as capsules: panel toggles, then breadcrumbs
   (new: project / sheet / object of the selection, in a full-height capsule),
   then Save version, then bell + Details/Versions + hide, then Publish as a
   full-height action button. In floating mode, "unsaved changes" moves into
   the Save version capsule. Also `ExtensionToolbar` and its tools, and
   `SaveVersionPopover` (`.sv-*`). Clear state's two items open a confirm
   popover instead of `window.confirm`. The `PinButton` and
   `ToolbarIconButton` `forwardRef`s become `ref` props.
4. **Outline.** `OutlinePanel`, `BaseItem` (28px tree rows, depth guides,
   hover, selected and disabled states, variants and the override dot), the
   project, sheet and object lists, `outlineSearch` on `SearchInput`, and
   `ObjectListObjectIcon`.
5. **Prop editor controls** (gallery first): `BasicNumberInput` (chip with the
   value fill and drag), `BasicStringInput`, `BasicToggle` (BooleanPropEditor),
   `form/BasicSelect`'s trigger, the Rgba / Image / File editors (thumbnail,
   upload on click or drop, `.cp` colour picker) and `colorPicker/*`.
   `SegmentedControl` gets `autoFocus` back for the string-literal editor.
6. **Details rows and prop-state marks** (gallery first, then Tray-Main and
   Tray-Prop-Editing). `DetailPanel`, `ObjectDetails`, `ProjectDetails`,
   `EmptyState`, `SingleRowPropEditor` and `DetailCompoundPropEditor`: 32px
   rows with a 4px gap, 32px group headers, and nest guides through the
   chevron. One `PropStateMark` replaces `DefaultValueIndicator`,
   `propIndicatorIcons`, `NextPrevKeyframeCursors`' gutter and
   `UnsavedChangesDot`, following "Prop-state marks". Hovering anywhere on a row
   shows the filled diamond, and clicking it sequences the prop. Keyframe arrows
   show on hover only. The GSAP read-only details (`gsap/details/*`) use the
   same rows. `<Activity>` keeps Details and Versions mounted when you switch
   between them. Details stops importing `studioTokens`.

**4b · Dialogs, popovers, versions**

7. **Merge dialog.** `MergeDialog` on module CSS (`.mg-*`). The side picker
   becomes a `SegmentedControl` that allows no selection. The `$tone` bulk
   buttons become `Button`s with a side tone. Also the keyframe conflict
   detail, the colour diff, and the loading and "Nothing to merge" states.
   Apply stays disabled until every row has a side, and "Restore auto-merge"
   brings back the computed picks. The other UIRoot dialogs are checked
   against `.dlg`.
8. **Sequencer popovers.** `BasicPopover` and `PopoverArrow` move onto
   `PopoverSurface` (both `forwardRef`s become props). Then the easing editor
   (`CurveEditorPopover`, `CurveSegmentEditor`, `EasingOption` and its
   `forwardRef`), the keyframe value, tween name, length, marker and playhead
   popovers, and the right-click menus (`BaseMenu`'s `forwardRef`).
   `<Activity>` goes where a popover should keep its state between openings.
   Shells only: what they sit on is phase 5.
9. **Versions pane.** `VersionsPanel` against Tray-Versions. It isn't on the
   phase 4 list, but it shares the slot with Details.
10. **Wrap-up.** The last non-sequencer `forwardRef`s (`PointerEventsHandler`,
    `derive-utils`), small leftovers if they come free (`RoomToClick`,
    `SVGIcon`, the GSAP badges), the React Compiler trial if approved, and the
    result note.

**4b adjustments (2026-12-20, before slice 7):**

- `SegmentedControl` gets `allowEmpty`: then `value` may be `null` and no
  option is pressed. A press picks an option; pressing the picked one still
  does nothing, so a merge row only goes back to unresolved through "Restore
  auto-merge". Options take a `className`, so the merge picker can colour each
  side.
- `Button` gets `tone` (`remote`, `local`, `published`): tray.css `.btn.tone`.
- The merge dialog moves to the version-side tokens (`--studio-side-*`), off
  the legacy `--studio-version-*` and `--studio-conflict*`.
- Slice 8 also moves the simple context menu (`BaseMenu`) onto the `Menu` /
  `ContextMenu` primitives, which open at the pointer, and passes
  `variant="field"` to `BasicStringInput` in the marker and tween name
  popovers.
- Slice 10: `PointerEventsHandler` already lost its `forwardRef` in 4a, so
  only `derive-utils` is left there.

**Not in phase 4:** deleting `uiComponents/studioTokens.ts`. The sequencer
chrome still reads the legacy names (`--studio-legacy-radius`,
`--studio-legacy-accent-soft`, `--studio-chip-bg`…), so the file goes at the end
of phase 5. The three sequencer `forwardRef`s (`AggregateKeyframeConnector`,
`BasicKeyframeConnector`, `ConnectorLine`) are chrome too and go in phase 5.

**Decisions (the user, 2026-12-20):**

- Phase 4 is split: 4a (slices 1–6) first, 4b (slices 7–10) after review.
- React Compiler is skipped for now. It would need `babel-plugin-react-compiler`
  (a new dev dependency) and a Babel pass in esbuild and Vite, since neither
  build runs Babel today.
- The Versions pane is restyled in 4b.

### Phase 3 slice plan

Branch `worktree-studio-ui-phase3`, stacked on phase 2. One commit per slice,
and each slice passes typecheck, lint, tests and the build on its own.

**How React gets into each build today:**

| Build | React | Where it comes from |
| --- | --- | --- |
| Studio esbuild bundles (`backstage/devEnv/createBundles.ts`) | bundled | `react` / `react-dom` are not in `external` (commented out), so `studio/dist` carries its own copy. Core is React-free. |
| `browser-bundles` (`core-and-studio.js`) | bundled | bundles Studio from source, so the same copy. |
| `@unseenco/backstage/react` (`packages/react`) | external | esbuild marks every bare import external; peer `react: *`; typed against its own nested `@types/react` 17. |
| Playground (Vite) | shared | Studio, the bindings and every demo resolve the playground's single `react` (hoisted to the root). |
| Jest | shared | one hoisted `react` for every test. |
| Compat fixtures | the fixture's | `vite-react18` installs React 18 and the published dist; `vite-backstage-full-stack` has no React of its own (Studio's copy is bundled). |

Host apps never share React with Studio: the extension API is
framework-agnostic (`mount(node)`, toolset configs). The one React type in it
is `ToolConfigFlyoutMenu.label: string | React.ReactElement`; Studio's own
toolbar uses the element form, the threejs extension passes a string.

**Decision: one React 19 for all dev-time builds; published code stays
version-agnostic.** Bump `react`, `react-dom` and `react-is` to 19 in the
`backstage` workspace and the playground. Studio, browser-bundles, the
playground and Jest then all run 19. Host apps keep whatever React they have:

- Studio's dist bundles its React, so a host on 18 gets two Reacts on the page,
  as it already does today (18 + 18). They never exchange elements, except a
  host-made `label` element, which React 19 refuses ("A React Element from an
  older version of React was rendered"). Studio will guard that: it renders
  strings and its own elements, and falls back to the flyout's `title` (with a
  one-time warning) for anything else. Narrowing the type to `string` is a
  published-API change, so it's a question for the user, not part of this
  phase.
- `@unseenco/backstage/react` keeps `react: *`, stays typed against
  `@types/react` 17 and only uses hooks plus `unstable_batchedUpdates` (still
  exported by React 19). The `vite-react18` fixture builds it against React 18;
  slice 5 makes that fixture actually import it.
- Rejected: installing React 19 under an alias for Studio alone. Every React
  dependency (Base UI, styled-components, react-dom) resolves `react` itself,
  so the alias would have to be repeated in esbuild, Vite (per importer) and
  Jest, and the playground would load two Reacts into Studio's tree.

**Types:** TypeScript stays 5.3.3. `@types/react` 19.2.17 and
`@types/react-dom` 19.2.3 are the newest that support it (later ones need 5.6),
so they're pinned exactly. `@types/styled-components` moves to 5.1.36 (uses
`React.JSX`), and root `resolutions` point its and
`@types/hoist-non-react-statics`'s nested `@types/react` at the same 19.2.17
so there's one copy.

**Dependencies (backstage workspace):**

| Package | React 19 | Action |
| --- | --- | --- |
| `@base-ui/react` 1.10 | peer `^17 \|\| ^18 \|\| ^19` | keep |
| `styled-components` 5.3.11 | peer `>= 16.8` | keep; check for warnings in the playground |
| `react-is` 17 | must match React (styled-components peer) | bump to 19 |
| `react-error-boundary` 3.1.3 | peer `>= 16.13.1`, class component | keep (one use) |
| `react-merge-refs` 2.0.2 | no peer, callback ref | keep |
| `react-use` 17.2.4 | peer stops at 17 | replace: only `useWindowSize` is used (4 files); Studio gets its own hook |
| `react-use-gesture` 9, `react-shadow` 20, `react-colorful` 5 | peers stop at 18 / unmaintained | remove: nothing imports them (the colour picker is a vendored copy) |
| `prop-types`, `@types/prop-types` | — | remove: nothing imports them |

**Slices:**

1. **Plan.** This section.
2. **Dependency cleanup (on React 18).** Remove the unused packages above;
   replace `react-use`'s `useWindowSize` with
   `utils/useWindowSize.ts` and drop `react-use` (and its Jest mapping); move
   `@types/styled-components` to 5.1.36.
3. **React-19-ready types (on React 18).** The sweep, written so it compiles
   against both type versions: `React.VFC` → `React.FC` (52 files), the global
   `JSX` → `React.JSX` (5), `useRef()` gets an argument (4), ref callbacks
   return nothing, `ReactElement` props typed where they're read
   (`PopoverPositioner`), `EasingOption`'s `forwardRef` typed (it also stops
   spreading `easing` onto the DOM).
4. **React 19.** Bump `react`, `react-dom`, `react-is` and the pinned types
   (backstage workspace and playground), add the root `resolutions`, move
   tests' `act` to `react`, guard the flyout `label`. Check the playground for
   warnings.
5. **Compat.** `vite-react18` imports `@unseenco/backstage/react` so its build
   covers the bindings on React 18; run both compat fixtures, and load the
   `vite-react18` build once to see Studio (React 19) mount in a React 18 host.
6. **Ref as a prop (optional).** The primitives' `forwardRef`s (8 in 5 files)
   become plain `ref` props, if that stays free.

Deferred to phase 4: `<Activity>`, React Compiler, the JSX automatic runtime
(`tsconfig.base.json` still uses `"jsx": "react"`), and `forwardRef` outside the
primitives.

### Then

1. Review phase 5b (see "Phase 5b result"); 5a's review is still open too.
2. Once both are approved: rebase the phase branches onto `main` and open the
   PRs (nothing is pushed yet).
3. Still the user's call: React Compiler (skipped) and bundling Geist (not
   loaded; Studio falls back to `system-ui`).
4. Candidates for later, none started: graph editor handles only on the
   selected key and the board's hold line past the last key; the empty rows'
   column under the graph editor.

### Phase 2 slice plan

Branch `worktree-studio-ui-phase2`, stacked on phase 1. One commit per slice,
and each slice passes typecheck, lint, tests and the build on its own.
Primitives live in `backstage/studio/src/primitives/` (one folder per primitive: the
component, its `.module.css`, a test where behaviour needs one). Styles port
`tray.css` with `var(--x)` → `var(--studio-x)`; states are real pseudo-classes
plus `data-*` attributes (`data-variant`, `data-size`, `data-selected`, Base
UI's own `data-highlighted`, `data-popup-open`, `data-disabled`…).

1. **Primitives: controls.** `Button` (primary, secondary, ghost, quiet,
   danger; `selected`; `icon` slot), `IconButton` (default and `sm`,
   `selected`, `play`, `badge`), `Kbd`, `SegmentedControl` (toolbar, row and
   bare sizes, on Base UI `ToggleGroup`), `Field` / `TextInput` / `SearchInput`
   and `Chip`. Motion comes from the tokens: 140 / 180 / 240ms
   (`--studio-t-fast/med/slow`), one curve (`--studio-ease`); reduced motion
   stops movement and keeps opacity fades capped at 100ms.
2. **Primitives: overlays.** `Tooltip` (Base UI, one shared delay group,
   optional `Kbd` shortcut), `Popover` (shell with head, body and foot),
   `Menu` and `ContextMenu` (items, header, separator, shortcut, selected,
   danger, disabled), `Dialog` and `AlertDialog`. All portal into
   `useStudioPortalContainer()` with `pointer-events: auto`. A shadow-DOM test
   per overlay family, like `studioPortal.test.ts`.
3. **Gallery.** `packages/playground/src/shared/studio-gallery/`: every
   primitive and state side by side (states pinned with the same `data-*`
   hooks the components use), inside its own shadow root with Studio's sheets
   adopted, plus a live token panel (the Tray-Tokens knobs) that feeds
   `deriveStudioTokens()`.
4. **Notifications store.** A small external store in `notify.tsx` (list,
   dedupe, dismiss, clear, `useSyncExternalStore`), so the panel no longer
   needs `react-hot-toast`. Remove the dependency.
5. **Tooltips.** Move the four systems (`useTooltip` + `BasicTooltip` /
   `MinimalTooltip` / `ErrorTooltip` / `TooltipWithIcon`, chordial's
   `TooltipOverlay`, popovers used as tooltips, and local styled tooltip divs)
   onto `Tooltip`; keep native `title=` only where nothing else fits (e.g.
   truncated text). Delete what they replace.
6. **Buttons, segmented controls, selects.** `ToolbarIconButton`,
   `DetailPanelButton`, the extension toolbar `IconButton`, `DialogButton`,
   `ToolbarSwitchSelect` + `BasicSwitch` + MergeDialog's `Segmented` onto the
   primitives; delete the unused `selects/BasicSelect` and `ProvideTheme`;
   remove the `ToolbarDropdownSelect` stub and its `index.ts` export (approved
   by the user on 2026-12-19).
7. **Menus, popovers, dialogs, reakit.** `ContextMenu` and `StudioDialog` onto
   the primitives' shells; `usePopover` and the remaining `PortalContext`
   users onto `useStudioPortalContainer()`; remove `reakit`.
8. **Icons.** Replace the `react-icons/all` imports (seven icons) with Studio's
   own SVG icons; remove `react-icons` and `@types/react-icons`.

Out of scope (later phases): restyling whole surfaces (phase 4), the
sequencer's imperative popovers beyond their shell and portal (phase 4–5),
React 19 (phase 3).

## How to work with the canvas

- Use the Design type's `.dc.html` format. Tweaks are `data-props` editors
  (`color`, `range`, `enum`…), and `{{ hole }}` binds a value from
  `renderVals()`. The colour roles return an object of CSS variables bound as
  `style="{{ appStyle }}"`.
- **Publish one artboard per `publish_files` call**, in patch mode, passing the
  last result's version as `base_version`.
- **Re-read the live file before changing it** (`read_file` with `paths`). The
  user edits on the page and changes Tweaks defaults. Build each change from
  the live copy, and keep edits made on the page.
- If a publish is refused because it would undo page edits, re-read and merge.
  Override with `!` only for text you wrote yourself and are deliberately
  replacing, and say so.
- Only change `canvas.json` when the layout changes, and read the live copy
  first.

## Screenshots

- Reconnect veamos via `/mcp` and use it with the `desktop` preset (`overrides:
  { maxFps: 10, animations: 'paused' }` for static checks). It dropped out
  ("Session not found") after the worktree switch.
- Fall back to Chrome DevTools only if veamos fails. Its background pages get
  throttled, so the first `take_screenshot` times out. Run it so that the page
  isn't paused: open the page in the foreground of a window that sits off-screen
  or behind the user's work, not as a background tab.
- To render an artboard outside the canvas, extract its `<helmet>` and body into
  plain HTML. Run the component's `renderVals()` in Node to fill the
  `{{ appStyle }}` hole. The previous session's `mkprev3.js` did this; it lived
  in that session's scratchpad.
