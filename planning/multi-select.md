# Selecting several objects

Ticket: "select multiple objects and view them in multiple details panes",
"maybe through ctrl + click or right click + select multiple". Explored
2026-12-23 on `main` at 111d48f0. Ash agreed the recommendation and
decisions the same day.

**Status: built, both parts, 2026-12-23.** All eight steps are done, on the
branch `worktree-epic-brahmagupta-945819`. See [As built](#as-built) for what
differs from the plan and where the code is.

## Recommendation: ship, in two parts

1. **First, the ticket's version**, as one Details pane with a section per
   selected object. Most of it already exists.
2. **Then a "Shared props" section** at the top of that pane, which edits the
   props the objects have in common, together, as one undo step.

The second part is worth more: seeing three objects at once saves clicks, but
changing them together isn't possible today. The first part comes first because
the second needs all of its selection work, and it's useful alone. Don't build
separate floating panes per object.

![Prototype: three objects ctrl-selected, stacked in Details](./explorations/multi-select-stacked-prototype.png)

## What's already there

- Studio stores the selection as a list, and `studio.selection`,
  `setSelection()`, `onSelectionChange()` and the agent `select` tool all take
  or return several objects. **The public API doesn't change.**
- The outline highlights every selected row, and the sequencer works with a
  multi-selection as long as the objects share a sheet.
- You can already get one: selecting keyframes across objects in the dope sheet
  selects all of them, and Details silently shows the first.

What assumes one object: outline clicks (always replace), Details
(`selection.find`; `ObjectDetails` has a TODO for this), every prop editor
(tied to one object), the three.js box and gizmo (first object only), and the
remote editor sync (sends one object per message, so the last one wins).

## What I tested

A throwaway patch of about 25 lines, since reverted, on a page with three
objects: Title and Card share `x` and `opacity`; Knot has `x`, `turn` and
`scale`.

- **Ctrl + click** built up a three-object selection and all three rows lit up.
- **Stacked:** rendering `ObjectDetails` once per object just worked, in the
  screenshot above. Each section keeps its own filter box, menu and close
  button, which is too much; the real version needs one of each.
- **Shared:** dragging Title's `opacity` slider with all three selected set
  Title and Card to 0.416 live. Knot, with no `opacity`, was untouched. **One
  undo restored both and one redo reapplied both**, because a Studio scrub can
  already write to several objects.
- Not tested: sequenced props, compound props, docked mode, several sheets.

## Ways to show it

| | For | Against |
| --- | --- | --- |
| Several panes side by side | Compare two far-apart props; can sit anywhere | Docked mode has one Details slot; covers the page; needs pane ids, positions and closing rules per object |
| **One stacked pane** | Works docked and floating with no layout work; small change | Long with many objects; edits are one at a time |
| **One merged pane** | Edit many at once, the thing you can't do now | Needs mixed values and rules for keyframes; useless for objects with nothing in common |

Stacked plus a shared section on top gives both benefits in one pane:

```
 ⋮⋮  3 objects                    ⋯  ×
 [ Filter properties               / ]
 ▾ Shared props
     x          Mixed
     opacity    1
 ▸ Title
 ▸ Card
 ▸ Knot
```

With one object selected, Details stays as it is now.

## How it should behave

**Selecting**

- `Ctrl`/`Cmd` + click adds or removes an object. `Shift` + click selects the
  visible object rows between the last click and this one. Plain click replaces.
- `Shift` + click on a *folder* keeps expanding everything in it, as documented.
  `Ctrl` + click on a folder selects the objects inside it.
- Objects only: a sheet, project or GSAP row always replaces the selection.
- The selection belongs to one variant. `Ctrl` + click under a different
  variant starts again there.
- `Ctrl`/`Shift` + click in a three.js scene does the same.

**Right-click.** On a selected row, keep the selection and show only what works
for all: reset, paste values, override in variant. On an unselected row, select
just that row, as other tools do. Skip a "Select multiple" menu item: it needs a
mode with a way out, and copy values already has tick boxes for that job.

**Shared props**

- A prop is shared when every selected object has it at the same path with the
  same type. For numbers, the range must match too, or show a plain field.
- Differing values show **Mixed**. Typing sets them all to that value; dragging
  moves each by the same amount.
- Where a prop is sequenced on some objects, an edit writes a keyframe on those
  and a static value on the rest, as single edits do now. The keyframe diamond
  adds or removes for all.

**Undo.** One gesture is one undo step for every object. Selecting is already
part of the undo history, and stays so.

## Decisions (agreed by Ash, 2026-12-23)

1. **Stacked first, then shared?** Yes.
2. **Dragging a mixed number: offset each, or set all the same?** Offset. It
   keeps a layout's spacing, and typing covers the other case. My prototype set
   all the same, and objects jumped together.
3. **Pin a pane to an object?** Not now. Pinning is the one real reason for a
   second pane: keep A in view while clicking around. Look at it again once
   extension panes are settled, since it would use the same dynamic pane ids,
   and floating only.
4. **How many sections open at once?** Open up to three, collapse the rest, and
   stop at 20 with "and N more". Shared props still edits them all.
5. **three.js gizmo with several selected?** Box all of them, gizmo on the last
   one clicked only. Moving a group is a separate job.

## Build steps

| # | Step | Size |
| --- | --- | --- |
| 1 | Selection: ctrl and shift click, folders, right-click rules, one variant at a time | M |
| 2 | Remote sync: send the whole selection in one message (protocol version bump) | S |
| 3 | Stacked Details: one head and filter, collapsible sections, limits | M |
| 4 | three.js: ctrl click, a box per object | S |
| | *Ship part one here* | |
| 5 | Find shared props (path matching exists for copy and paste) | S |
| 6 | Prop editors that write to a list: value, scrub and commit, Mixed state, in the gallery first | L |
| 7 | Shared keyframe diamond, make static, reset | M |
| 8 | Tests and docs, both parts | S |

Step 6 is the hard one: the editing tools (`useEditingToolsForSimpleProp`) are
built and cached per object. Wrap them with a list version rather than changing
them, so single-object editing stays as fast as it is.

## Risks

- **Merge conflicts.** `threejs-improvements` has uncommitted changes in
  `ObjectItem`, `ObjectDetails`, `DetailHead` and `selectionSync`. Start after
  it merges.
- **Edits that go nowhere (existing bug).** With a non-default variant active,
  editing an object that isn't overridden in it saves a value that nothing
  reads, and the prop springs back. I reproduced it on `main` with
  `setSelection()` and a drag in Details. Multi-select would hit it more, so fix
  it first.
- **Extensions that read `studio.selection[0]`** will see the first of several
  more often. Mention it in the changelog.
- **Speed.** Details follows the playhead, so each open section adds renders
  during playback. That's why sections collapse; measure on
  `/shared/sequencer-stress/`.

## Leave out

Separate panes per object, pinning, box-select in the scene, group transforms,
selections across projects, saved selections, maths in fields (`+10`), and
running object actions on several objects.

## As built

Try it in `/shared/prop-types/`: `Ctrl` + click the three cards.

**Where the code is**

- `panels/OutlinePanel/outlineMultiSelect.ts`: what a click selects.
  `objectMenuItems.ts` has the menu of several objects.
- `panels/DetailPanel/SelectionDetails.tsx`: the sections.
- `propEditors/commonProps/`: "Shared props". In code they are *common* props,
  because `sharedProps.ts` is about shared objects. `findCommonProps` merges the
  configs, `editEach` writes to every object, and `createCommonProps` makes the
  tools. The rows are those of the first object inside a `CommonPropsContext`;
  outside one, a single object's tools are as they were.
- Editors take `mixed`, and `IEditingTools` has `temporarilyChangeEach()` for
  changing each value from what it was when the edit started.

**Decided while building**

- An offset starts from the values before the drag, so one that is held at the
  end of its range returns to its place when you drag back.
- Objects that share a value (`shared`), and instances of one sheet, are written
  once. Otherwise a drag would move the value twice.
- Props that a "replace" clip drives are left out, and the tooltip names their
  objects. When clips drive all of them, the row is locked as usual.
- Numbers with different ranges get a plain field, and each value still stays in
  its own range. String literals need the same options.
- The arrows to the previous and next keyframe are only there when the sequenced
  objects are on one sheet, since each sheet has its own playhead.
- Objects of several projects get sections, but no Shared props.
- The remote editor and the preview get the selection as one message, so the
  sync protocol is at version 2.

**Speed.** `/shared/sequencer-stress/?play` (every prop sequenced, development
build, 120 Hz screen): 100 fps with one object selected, 59 with three and
Shared props open, 76 with all 24 selected and only Shared props open, and 21
with 20 sections open. Opening that many takes a deliberate `Shift` + click.
