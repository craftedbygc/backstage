# Extension panes: plan

Status: proposal, nothing built (2026-12-23). Ticket: "Rethink extension panes".
Based on `main` at 111d48f0 and the uncommitted work in
`.claude/worktrees/threejs-improvements` (called "the Three.js branch" below).

## Recommendation

Keep the model (an extension registers a pane type with a `mount` function that
gets a DOM node) and build it out. Don't replace it with a React component API
or iframes. `mount(node)` is why every framework works at all, and the Three.js
branch's inspector (958 lines plus helpers) shows it can carry a serious pane.

Four changes make it robust:

1. **A pane is described by its definition**: title, icon, one or many, default
   and minimum size, position. One of each type by default.
2. **`studio.panes` controls panes from code**: open, close, toggle, focus,
   list and watch. `mount` gets a handle to its own pane.
3. **One lifecycle rule**: a pane is mounted only while it's on screen, in a
   fresh node each time. Anything that must survive goes in `pane.state`, which
   Studio saves.
4. **Panes look like Studio without copying it**: documented tokens, a small set
   of CSS classes, and Studio's own prop rows rendered into a pane.

Fix two bugs first, whatever we decide about the API (both reproduced with a
throwaway test):

- **A pane that throws in `mount` removes the whole Studio UI.** `mount` runs in
  `Content`'s effect, but the error boundary is inside `Content`, so it can't
  catch it. There is no boundary above, so React unmounts everything. The open
  pane is saved, so by the code it should happen again on every reload until
  the stored state is cleared (that part I didn't run).
- **Hot reload leaves the old content behind.** `extend(…, {reconfigure: true})`
  mounts the new version into the same node. A pane whose cleanup doesn't empty
  its node shows both. The playground's `pattern-map` is written that way.

## Where we are

### Who uses panes

| User | What it had to work around |
| --- | --- |
| `pattern-map` in `packages/playground/src/shared/studio-api/index.ts` | Each click on "Open the pattern map" adds another pane. Its title is `pattern-map #1`. Hard-codes its colours instead of using Studio's. |
| Scene inspector (Three.js branch) | See below |
| The example in `authoring-extensions.md` | None, but it opens a new pane per click |

`docs/guide/manual/authoring-extensions.md` and the `backstage-extension` skill
both teach `createPane`, and both call panes "docked". They float, even in
docked mode.

The inspector is the best evidence of what's missing. It had to:

- use its display name as its class (`'Scene inspector'`), because the title
  bar shows the class. Renaming it later would lose saved panes;
- count its own mounts to know whether it's open, so its toolbar button can
  close it and stop a second one opening;
- call `destroyPane`, which exists on the class but not on the `IStudio` type,
  so it declares its own type for it;
- write about 110 lines of CSS that mirror Studio's rows, fields, buttons and
  segmented control, using undocumented `--studio-*` tokens;
- stop key events by hand so typing doesn't trigger Studio's shortcuts;
- poll every 500 ms, and lose its search, expanded rows and view on remount.

### What the Three.js branch already changes (our starting point)

- `defaultSize: {width, height}` in pixels. The pane opens beside the outline
  and keeps its size when the window resizes. Without it, a pane still covers
  the middle 40% of the window and scales with it.
- A new pane opens on top (`paneStackAtom.ts`).
- The title drops `#1`.
- Flyout items get `checked` and `separatorBefore`.

All four stay. This plan adds to them and renames nothing from that branch.

### What a pane can reach today

| Need | Public API today | Gap |
| --- | --- | --- |
| Selection | `studio.selection`, `setSelection`, `onSelectionChange` | None that matters (projects are left out) |
| Playhead | `sheet.sequence.position`, `.pointer` with `onChange`, `play`, `pause` | No way to ask which sheet the sequencer is showing |
| Undoable edits | `studio.transaction`, `scrub`, `debouncedScrub` | No undo or redo call. No keyframe or easing edits beyond setting a value at the playhead |
| Sheets and objects | `project.getSheets()`, `sheet.getObjects()` | No list of projects |
| Notifications | `notify` from core | None |
| Docked mode | `ui.isDocked`, `dockedViewport`, `onDockedToggle`, `onDockedResize` | None |
| Hidden Studio | `ui.isHidden`, `hide`, `restore` | No listener (not needed under the lifecycle rule) |
| Remote editor window | `isRemoteEditorWindow` (core), `isRemoteEditorOpen`, `onRemoteEditorOpenChange` | Undocumented for panes |
| Theme tokens | They work, since the node is in Studio's shadow root | Undocumented, so we could break people without noticing |
| Studio's components | Nothing | Not published |
| Everything else | `getStudio()` returns Studio's private instance | It's an escape hatch with no promises. The Three.js extension uses it for the unsaved dots |

### Limits in the pane system itself

- Always many instances, capped only by the user's patience.
- Minimum size fixed at 300×300. No position choice.
- Opening and closing a pane are undo steps, so Ctrl+Z after opening one closes
  it instead of undoing your last animation edit.
- Docking, undocking and hiding Studio all remount panes and lose their state.
- In docked mode a pane floats over the viewport and covers the page you're
  editing.
- `extend()` can't be undone, so an extension can't clean up after itself.

## Proposed API

### Definition

```ts
interface PaneClassDefinition<State extends SerializableMap = {}> {
  /** Permanent id. Saved in people's layouts, so don't rename it. */
  class: string
  /** Shown in the title bar. Defaults to `class`. */
  title?: string
  /** SVG source, for the title bar and toolbar button. */
  icon?: string
  /** Allow several at once. Default: false, so opening again focuses it. */
  multiple?: boolean
  /** Pixels. `height: 'auto'` follows the content. */
  defaultSize?: {width: number; height: number | 'auto'}
  /** Default {width: 220, height: 120}. */
  minSize?: {width: number; height: number}
  /** Beside the outline, beside Details, or centred. Default 'left'. */
  defaultPosition?: 'left' | 'right' | 'center'
  /** What `pane.state` starts as. */
  defaultState?: State
  /** Whose CSS applies: Studio's (default) or your page's. See Frameworks. */
  styles?: 'studio' | 'page'

  mount(ctx: PaneContext<State>): void | (() => void) | Promise<void | (() => void)>
}

interface PaneContext<State> {
  paneId: string // as today
  node: HTMLElement // as today, but always empty and new
  studio: IStudio
  pane: IPane<State>
  /** Aborted on unmount: addEventListener(…, {signal}). */
  signal: AbortSignal
}
```

`definePane({...})` returns its argument. It only exists so TypeScript infers
`State` from `defaultState` inside a `panes: [...]` array.

### Control

```ts
interface IPane<State = {}> {
  readonly id: string
  readonly class: string
  title: string // settable, e.g. to add a file name
  readonly state: State
  setState(partial: Partial<State>): void // saved, not an undo step
  onStateChange(fn: (state: State) => void): VoidFn
  focus(): void // bring to front and move keyboard focus in
  close(): void
}

interface IStudioPanes {
  /** Opens a pane, or focuses it if it's open and not `multiple`. */
  open(paneClass: string, opts?: {state?: object; title?: string}): IPane
  close(paneClassOrId: string): void
  toggle(paneClass: string): void
  /** Open panes, of one class or all. */
  list(paneClass?: string): IPane[]
  /** Called now and whenever a pane opens or closes. */
  onChange(fn: (panes: IPane[]) => void): VoidFn
}
```

Also:

- `studio.extend()` returns a function that removes the extension, for
  `import.meta.hot.dispose` and React effects.
- A toolbar item `{type: 'Pane', pane: 'my-pane'}` draws the pane's icon and
  title, shows as selected while it's open, and toggles it.

### Example 1: a small tool, plain DOM

```ts
studio.extend({
  id: 'pattern-tools',
  toolbars: {
    global(set) {
      set([{type: 'Pane', pane: 'pattern-map'}])
      return () => {}
    },
  },
  panes: [
    {
      class: 'pattern-map',
      title: 'Pattern map',
      icon: mapIcon,
      defaultSize: {width: 280, height: 'auto'},
      mount({node, signal}) {
        const button = document.createElement('button')
        button.className = 'bs-button'
        button.textContent = 'Shuffle'
        button.addEventListener('click', shuffle, {signal})
        node.append(button)
      },
    },
  ],
})
```

### Example 2: the scene inspector

```ts
definePane({
  class: 'threejs-inspector',
  title: 'Scene inspector',
  icon: sceneInspectorIcon,
  defaultSize: {width: 340, height: 560},
  defaultState: {view: 'objects', query: ''},
  mount({node, pane}) {
    const inspector = createInspector(node, pane.state)
    inspector.onViewChange((view) => pane.setState({view}))
    return () => inspector.dispose()
  },
})
```

This removes its mount counting, `onOpenChange`, the hand-made toggle button,
its own `destroyPane` type and most of its button, field and segmented CSS. The
tree's rows stay its own.

### Example 3: your app's React, several at once

```tsx
definePane({
  class: 'curve-notes',
  title: 'Notes',
  multiple: true,
  styles: 'page', // Tailwind, CSS modules, styled-components
  defaultState: {objectKey: ''},
  async mount({node, pane, studio}) {
    const {createRoot} = await import('react-dom/client')
    const root = createRoot(node)
    root.render(<Notes pane={pane} studio={studio} />)
    return () => root.unmount()
  },
})

studio.panes.open('curve-notes', {state: {objectKey: 'Box'}})
```

If the pane closes before an async `mount` finishes, Studio runs the cleanup as
soon as it arrives.

## How it behaves

- **Lifecycle.** Mounted means on screen. Closing, hiding Studio, docking,
  undocking and hot reload all unmount. The pane mounts again in a new node with
  its saved `state`. This is VS Code's default too; it warns that keeping hidden
  panels alive is expensive.
- **Saved layout.** Which panes are open and their `state` move from the undo
  history to `ahistoric`, where Studio already keeps whether Outline and Details
  show. Positions stay where they are, so dragging a pane is still undoable
  like Studio's own panes. A single pane keeps its position and state after
  closing. A `multiple` pane drops both when closed.
- **State.** JSON, in this browser only, never in the project file. To share or
  animate a value, use a sheet object, as now.
- **Errors.** `mount` and cleanup run in a try/catch. A failure shows an error
  card in that pane with Reload and Close, and logs the original error.
- **Hot reload.** `extend(…, {reconfigure: true})` stays. Open panes remount
  with their state. If the new version drops a pane, it comes back when the
  definition does (as now).
- **Position.** New panes offset by 24px when they would cover another
  extension pane exactly. A saved position is still kept in the window.
- **Minimum size** applies to floating panes. A docked slot may be narrower.
- **Keyboard.** Studio already ignores keys typed in fields and events with
  `preventDefault()` called. We document that instead of adding an option.
- **UI scale.** The node is inside Studio's zoom. We document that
  `getBoundingClientRect()` is in screen pixels and `offsetWidth` isn't.
- **Remote editor window.** The popup runs its own copy of the page, so a pane
  there works on the popup's copy. An inspector lists the popup's scene. Values
  set through `studio.transaction` reach the main window; changes made straight
  to an object don't. Layout changes made in the popup are lost when it closes,
  as they are for Studio's own panes. We document this and don't sync panes.

### Docked mode

Today a pane covers the viewport. I propose a **side column between the viewport
and Details**, shown only while a pane is docked in it. Several panes become
tabs. The viewport shrinks through the same insets the other columns use, so
`onDockedResize` and canvas fitting keep working. Each pane's bar gets a button
to float or dock it, and the choice is saved.

The column is separate from Details because the inspector is most useful beside
Details, and that area already swaps between Details, Versions and Settings.

This is the largest visual change, so it needs a board on the "Studio UI
refresh" canvas before it's built, and it ships after the API.

### Looking like Studio

Three layers, each useful without the next:

1. **Tokens.** Document about 25 `--studio-*` names (surfaces, text, lines,
   accent, danger, radii, type, control height) as supported, with a test that
   fails if one disappears. The rest stay private.
2. **Classes.** `bs-button`, `bs-icon-button`, `bs-input`, `bs-segmented`,
   `bs-row`, `bs-section`, `bs-scroll`. Plain CSS on those tokens, so any
   framework can use them, and no React version to match.
3. **Prop rows.** `studio.ui.renderProp(pointer, node)` draws Studio's own editor
   for a prop (keyframe mark, drag, undo, context menu) and returns a cleanup
   function. It follows the existing `ui.renderToolset(id, node)`. Blender's
   `layout.prop` is the model: it's why Blender add-ons look native.

We don't publish the React primitives. They need our React 19 and Base UI, and
Microsoft's equivalent for VS Code was archived in January 2025.

### Fitting with details-panel buttons

The details-panel buttons work (session `details-buttons`) adds custom buttons
to Details. The two should meet in one place: a button's `onClick`
opens a pane with context, for example
`studio.panes.open('curve-notes', {state: {objectKey}})`. To make them feel like
one API, both should use the same field names (`title`, `icon` as SVG source)
and pass `studio` to the callback. Neither needs the other to ship.

## Frameworks

| | Today | After |
| --- | --- | --- |
| Plain DOM | Works. You write all the CSS | Classes, `signal`, no cleanup function needed for simple panes |
| Your app's React | Rendering and events work. React's version doesn't matter, since Studio bundles its own | Same, plus `styles: 'page'` |
| Vue, Svelte, Solid | Mounting works | Same, plus `styles: 'page'` |
| Tailwind, CSS modules, styled-components, Vue or Svelte styles | **Broken.** They add CSS to the page's `<head>`, which can't reach into Studio's shadow root. Theatre.js has the same bug open ([#381](https://github.com/theatre-js/theatre/issues/381)) | `styles: 'page'` |

`styles: 'page'` puts the node in the page's own DOM (a child of Studio's host
element) and shows it in the pane through a `<slot>`. The page's CSS then
applies, and `--studio-*` tokens still inherit. The catch is that the page's
global rules (`button {…}`) apply too, which is why it isn't the default.
Pop-ups that a library adds to `document.body` would sit under Studio; people
should point the library's container option at `node`, or use the browser's
popover or `<dialog>`.

## Decisions for Ash

1. **One pane per type by default?** _Recommend yes_, with `multiple: true` to
   opt out. Every pane in the repo wants one. It changes what calling
   `createPane` twice does.
2. **New `studio.panes`, or grow `createPane`?** _Recommend `studio.panes`_, and
   keep `createPane` and `destroyPane` working as deprecated aliases until 1.0.
3. **Should opening and closing panes stop being undo steps?** _Recommend yes._
   It matches Studio's own Outline and Details buttons.
4. **Where do panes go in docked mode?** _Recommend the side column with tabs_,
   as a later step with a board first. The alternatives are to keep floating
   over the viewport, or to share the Details area.
5. **How much of Studio's look do we support publicly?** _Recommend tokens and
   classes first, then prop rows._ Each is a promise to keep, so start small.
6. **Add `styles: 'page'`?** _Recommend yes._ Without it, most React and Vue
   projects can't style a pane.
7. **Is it still "experimental" after this?** _Recommend_ calling definitions and
   `studio.panes` stable once the inspector has used them in one release, and
   keeping `renderProp` experimental for longer.
8. **Ship the two bug fixes now, before the rest?** _Recommend yes._ They need no
   API change.

## What breaks, and how people migrate

| Change | Who notices | What to do |
| --- | --- | --- |
| A second `createPane('x')` focuses the first | Anyone opening several | Add `multiple: true` |
| Opening a pane isn't undoable | Nobody on purpose | Nothing |
| `node` is new on each mount | Panes that kept things in the old node | Use `pane.state` |
| Minimum size drops from 300×300 | Panes that relied on it | Set `minSize` |
| Extra copies of a single-type pane already saved | Anyone with `x #2` open | Studio keeps the lowest-numbered one and drops the rest on load |

Everything else is an addition: `{class, mount({paneId, node})}` still works
unchanged. Saved open panes are read once from the old
`panelInstanceDesceriptors` record (misspelt on purpose, some users read it),
which is then left alone. Position keys (`pane-<class> #1`) don't change, so
layouts survive. Going back to an older version shows the panes that were open
before the upgrade.

## Build steps

Small is one or two files. Medium is several files plus tests and docs. Large
also needs design or touches layout.

| # | Step | Size | Wait for the Three.js branch? |
| --- | --- | --- | --- |
| 1 | Bug fixes: catch `mount` errors, new node per mount, regression tests | Small | **Best before it.** It touches `Content` in `ExtensionPaneWrapper.tsx`, away from that branch's lines, so the merge should be simple |
| 2 | Definition fields: `title`, `icon`, `multiple`, `minSize`, `defaultPosition`, auto height, cascade | Medium | **Yes.** Same lines as its `defaultSize` and title change |
| 3 | `studio.panes`, `ctx.pane`, `signal`, async mount, saved state, move out of undo, `extend()` cleanup, aliases | Medium | **Yes.** Same `PaneManager.createPane` and `BackstageStudio.ts` |
| 4 | `Pane` toolbar item | Small | **Yes.** Same toolbar types |
| 5 | Move the inspector and `pattern-map` to the new API, rewrite the guide page and the skill | Medium | **Yes.** The inspector lives there. This is the test of steps 2 to 4: if it still needs a workaround, fix the API before release |
| 6 | Tokens and classes, documented, with a gallery section | Medium | No, but step 5's inspector is the check |
| 7 | `styles: 'page'` | Medium | After step 3 |
| 8 | Docked side column | Large | After step 3, and after a board |
| 9 | `ui.renderProp` | Large | No. Coordinate with details-buttons, since both touch Details' rows |

Steps 2 to 5 make one release. 6 to 9 can each ship alone, in any order after
that. If the Three.js branch is slow to land, do 1, 6 and the board for 8 first.

Each step needs unit tests in `backstage/studio/src`, a line in `CHANGELOG.md`,
and a check in the playground floating, docked, hidden and shown, and at a UI
scale other than 100%. Steps 2 and 3 also need new cases in the published types
fixture (`compat-tests/fixtures/vite-backstage-full-stack`).

## Risks

- **Merging with the Three.js branch.** It has about 75 changed files, all
  uncommitted, so its pane code may still move. Re-read its diff before step 2.
- **Public CSS is easy to break by accident.** Keep the token list short and
  tested, and put the classes in the gallery so a restyle shows up.
- **`styles: 'page'` has unknowns:** focus order through a slot, drag blocking
  while Studio is dragging, and the `contain: strict` on Studio's host element.
  Try it on a React and Tailwind page before promising it in docs.
- **`renderProp` could tie us to how Details works today.** Detail rows read
  hover, filter and context-menu state from the Details panel. Limit the first
  version to one prop per call.
- **Moving open panes in storage** is a one-way change to saved state. Test it
  with real saved state from 0.8.
- **State size.** It shares `localStorage` with project data, and a full store
  stops Studio saving. Warn in the console above 100 KB per pane.

## Leave out

- **Iframes or sandboxing.** Extensions are code the project already trusts.
- **Keeping hidden panes alive.** Add an opt-in only if a real pane needs it.
- **Maximum size, and `resize()` or `moveTo()` from code.** Nothing here needs
  them, and the user should own the layout.
- **Rules for when a pane is available** (VS Code's `when`, Blender's `poll`).
  An extension can add or remove its toolbar button instead.
- **A Studio menu listing every pane.** Worth it once a project has more than a
  few.
- **Syncing panes with the remote editor window.**
- **A wider editing API** (keyframes, easing, undo, the visible sequence). It's a
  real gap, but it's about Studio's API as a whole and deserves its own ticket.
- **A React wrapper package.** Example 3 is short enough.

## Ideas taken from other tools

- **Unity:** `GetWindow` returns the open window and `CreateWindow` makes another.
  Minimum size applies only when floating.
- **VS Code:** a pane type separate from its instances, a handle to control one,
  and small saved state instead of keeping panels alive.
- **Figma:** size, title and position as plain options, positions pulled back into
  view, and theme colours as CSS variables.
- **Blender:** add-ons draw the host's own prop rows. (From general knowledge and
  search extracts; its docs page wouldn't load.)
- **Theatre.js:** the API we inherited. Its open issues
  [#380](https://github.com/theatre-js/theatre/issues/380) and
  [#381](https://github.com/theatre-js/theatre/issues/381) are both about the
  shadow root, so we should say plainly in the docs where `node` lives.
