---
title: Scripting Studio
order: 1
---

# Scripting Studio

Your code can do much of what a person does in Studio: set values as undo steps,
read and change the selection, export a project and control the UI. All of it is
on the `studio` object, so keep it where you load Studio and it never reaches
production. To add your own UI, see [Details buttons](./details-buttons.md) and
[Panes and toolbars](./panes.md).

The examples assume this, after `studio.initialize()`:

```ts
import { getProject } from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'

const sheet = getProject('Homepage').sheet('Main')
const box = sheet.object('Box', { x: 0, y: 0, opacity: 1 })
```

<DemoLink name="studio-api">
  Transactions, the selection, notifications and outline folders, all run from code.
</DemoLink>

## Transactions

`studio.transaction()` changes values as one undo step:

```ts
studio.transaction(({ set, unset }) => {
  set(box.props.x, 100)
  set(box.props, { y: 50 }) // only the props you give
  unset(box.props.opacity) // back to its default
})
```

On a sequenced prop, `set` and `unset` add and remove the keyframe at the
playhead, as editing it in Studio does. If your callback throws, nothing
changes. With variants, an edit goes to the active variant only if the object is
[overridden there](../studio/variants.md#overriding-an-object), and to `default`
otherwise.

The callback also gets `forgetObject` and `forgetSheet`, which drop saved state
altogether. They're experimental: see
[Forgetting state](../build/lifecycle.md#forgetting-state).

### Without an undo step

For values that should survive a reload but not fill the undo stack, such as
where an editor camera was left:

```ts
studio.transaction(({ set }) => set(box.props.x, 10), { undoable: false })
```

## Scrubs

A scrub is for values that change many times but should undo in one step, such
as a drag or a short tween:

```ts
const scrub = studio.scrub()

window.onpointermove = (event) => {
  scrub.capture(({ set }) => set(box.props.x, event.clientX))
}
window.onpointerup = () => {
  window.onpointermove = window.onpointerup = null
  scrub.commit()
}
```

Each `capture()` replaces what the one before set, so set everything the scrub
changes every time. A scrub only has `set`, on the props of sheet objects.

| Method      | Does                                                |
| ----------- | --------------------------------------------------- |
| `capture()` | shows these changes, in place of the last capture's |
| `commit()`  | keeps them, as one undo step                        |
| `reset()`   | takes them back; the scrub can capture again        |
| `discard()` | takes them back and ends the scrub                  |

After `commit()` or `discard()`, start a new scrub. If a `capture()` callback
throws, the scrub's changes are undone and it's discarded.

`studio.debouncedScrub(ms)` commits by itself once `capture()` hasn't been
called for that long, which suits a wheel or a key that repeats:

```ts
const nudge = studio.debouncedScrub(500)

window.addEventListener('wheel', (event) => {
  nudge.capture(({ set }) => set(box.props.y, box.value.y + event.deltaY))
})
```

## Selection

```ts
studio.setSelection([box]) // objects and sheets
console.log(studio.selection)

const stop = studio.onSelectionChange((selection) => {
  // show a gizmo for the selected object, say
})
```

`onSelectionChange` also calls your function with the current selection, and
returns a function that stops it. People can select several objects; the one
they clicked last comes last.

## Export

`studio.createContentOfSaveFile(projectId)` returns a project's state as the
JSON you pass to `getProject()`, for
[saving it yourself](../ship/saving.md#export).
`studio.createContentOfSaveFileTyped(projectId)` is the same, typed.

```ts
const json = studio.createContentOfSaveFile('Homepage')
await fetch('/state', { method: 'POST', body: JSON.stringify(json) })
```

## Unsaved changes

`studioHasDivergedFromSavedState()`, imported from `@unseenco/backstage/studio`,
says whether any loaded project differs from the state file it was given. Its
relatives `projectHasDivergedFromSavedState`, `objectHasDivergedFromSavedState`
and `sheetObjectDivergesFromSavedState` take Studio's internal objects, and
exist for Backstage's own extensions.

## Studio's own project

`studio.getStudioProject()` returns a project for things that exist only while
Studio does, such as the settings of a tool. Make sheets and objects in it as in
any project. Its values are kept in this browser and never published.

## Clearing what's stored

Studio keeps unsaved changes and its layout in `localStorage`. Each of these
takes the `persistenceKey` you passed to `initialize()`, if any.

| Method                            | Clears                                                                                 |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `studio.clearStudioState()`       | layout and preferences; animation data stays                                           |
| `studio.clearProjectState()`      | **unsaved changes**: projects go back to their state files. Returns a promise          |
| `studio.clearPersistentStorage()` | what's in storage, and it isn't saved again on unload; later changes are still written |

## Keyboard

If your page takes the keyboard, such as a game, turn off all of Studio's
shortcuts, and back on when you're done:

```ts
studio.disableKeyboardShortcuts()
studio.enableKeyboardShortcuts()
```

That includes the sequencer's and the
[3D view's](../studio/shortcuts.md#_3d-view). `Escape` still cancels and closes
things in Studio. An extension with keys of its own can check
`studio.keyboardShortcutsEnabled`.

If your page only uses Space, turn off just play and pause:

```ts
studio.disablePlayPauseKeyboardShortcut()
studio.enablePlayPauseKeyboardShortcut()
```

## The UI

`studio.ui` shows, hides and measures Studio.

| Member                             | Does                                                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `hide()`, `restore()`, `isHidden`  | hides Studio and brings it back                                                                           |
| `isDocked`, `onDockedToggle(fn)`   | whether Studio is in [docked mode](../studio/settings-and-layout.md#docked-and-floating), the default     |
| `dockedViewport`                   | the rectangle left for your page when docked (`top`, `left`, `width`, `height`), or `null`                |
| `onDockedResize(fn)`               | calls `fn` with that rectangle when it changes                                                            |
| `isPageCovered`                    | whether the [phone and tablet preview](../studio/page-sizes.md#phone-and-tablet-preview) covers your page |
| `onPageCoveredToggle(fn)`          | calls `fn` when that changes                                                                              |
| `fitDockedCanvas(canvas, options)` | keeps a full-window canvas matching the docked viewport                                                   |
| `renderToolset(id, node)`          | renders an [extension's toolbar](./panes.md#toolbar-items) into your own element                          |
| `renderProp(pointer, node)`        | renders a prop's row from the Details pane into your element ([Showing props](./panes.md#showing-props))  |

The `on…` listeners are called with the current value straight away
(`onDockedResize` only if docked), and return a function that stops them.

Pause your render loop while the preview covers the page:

```ts
function loop() {
  requestAnimationFrame(loop)
  if (studio.ui.isPageCovered) return
  renderer.render(scene, camera)
}
```

A canvas that is `position: fixed`, sized with `100vw`, or sized from
`window.innerWidth` doesn't shrink when Studio docks. Fit it, and resize your
renderer in `onResize`:

```ts
const stopFitting = studio.ui.fitDockedCanvas(canvas, {
  onResize({ width, height }) {
    renderer.setSize(width, height, false)
  },
})
```

The [Three.js extension](../integrations/three-js-rendering.md#docked-mode) does
this for you.

## API

[Studio API](/api/backstage-studio): `IStudio`, `IStudioUI`, `IScrub` and
`ITransactionAPI`.
