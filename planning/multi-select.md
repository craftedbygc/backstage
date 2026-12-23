# Selecting several objects

**Status:** built and merged into `main` (both parts, 2026-12-23). One naming
question is open. How it behaves:
[Select several objects](../docs/guide/manual/studio.md#select-several-objects).

## Decisions (agreed by Ash, 2026-12-23)

- One Details pane: a section per selected object, with a "Shared props" section
  on top that edits common props together, as one undo step. Not a pane per
  object: docked mode has one Details slot, and floating ones cover the page.
- Dragging a mixed number offsets each value, keeping a layout's spacing. Typing
  sets them all to the same value.
- Up to three sections open, the rest collapse, and it stops at 20 with "and N
  more". "Shared props" still edits them all. Collapsing is for speed: every
  open section renders during playback.
- Three.js: a box on every selected object, the gizmo on the last one clicked.
- No "Select multiple" menu item: it needs a mode with a way out, and copy
  values already has tick boxes.

## Open question

- Keep the name "Shared props" or change it to "Common props"? It merged with
  the old name. The code says _common_, because `sharedProps.ts` is about shared
  objects.

## As built

Try it in `/shared/prop-types/`: `Ctrl` + click the three cards. The public API
didn't change, so extensions that read `studio.selection[0]` get the first of
several.

- `panels/OutlinePanel/outlineMultiSelect.ts`: what a click selects.
  `objectMenuItems.ts`: the menu of several objects.
- `panels/DetailPanel/SelectionDetails.tsx`: the sections.
- `propEditors/commonProps/`: `findCommonProps` merges the configs, `editEach`
  writes to every object, `createCommonProps` makes the tools. The rows are
  those of the first object inside a `CommonPropsContext`, so single-object
  editing is as it was.
- Editors take `mixed`, and `IEditingTools` has `temporarilyChangeEach()`.
- A selection belongs to one sequence variant.
- An offset starts from the values before the drag, so one held at the end of
  its range returns to its place when you drag back.
- Objects that share a value (`shared`), and instances of one sheet, are written
  once, or a drag would move the value twice.
- Props that a "replace" clip drives are left out, and the tooltip names their
  objects. When clips drive all of them, the row is locked.
- Numbers with different ranges get a plain field, and each value still stays in
  its own range. String literals need the same options.
- The previous and next keyframe arrows only show when the sequenced objects are
  on one sheet, since each sheet has its own playhead.
- Objects of several projects get sections, but no "Shared props".
- The remote editor and preview get the selection as one message (sync protocol
  version 2).

**Speed** on `/shared/sequencer-stress/?play` (development build, 120 Hz): 100
fps with one object selected, 59 with three and "Shared props" open, 76 with all
24 and only "Shared props" open, 21 with 20 sections open.

## Untested

- The last round of review fixes, in a browser.

## Left out

- Pinning a pane to an object, the one real reason for a second pane. Deferred:
  it would use dynamic pane ids (now in
  [`extension-panes.md`](./extension-panes.md)), floating only.
- Separate panes per object, box-select in the scene, group transforms,
  selections across projects, saved selections, maths in fields (`+10`), and
  running object actions on several objects.
