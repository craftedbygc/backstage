---
title: Details buttons
order: 2
---

# Details buttons

`studio.addDetailsButtons()` adds your own buttons to Studio's Details pane, at
the bottom or next to a prop: reset an object, play an animation on it, load a
preset, respawn a scene. They belong to Studio, so register them where you load
it and nothing ships to production.

```ts
if (import.meta.env.DEV) {
  const { default: studio } = await import('@unseenco/backstage/studio')
  studio.initialize()

  studio.addDetailsButtons(box, [
    {
      label: 'Reset',
      title: 'Sets every prop back to its default',
      onClick: ({ object, studio }) =>
        studio.transaction(({ unset }) => unset(object.props)),
    },
    {
      label: 'Wobble',
      onClick: () => {
        gsap.fromTo(mesh.rotation, { z: 0.3 }, { z: 0, ease: 'elastic.out' })
      },
    },
  ])
}
```

<Shot name="details-buttons" alt="Studio's Details pane with custom buttons under two props and at the bottom" />

## Where they show

The first argument picks the pane:

| Pass       | Buttons show on                                                                              |
| ---------- | -------------------------------------------------------------------------------------------- |
| an object  | that object                                                                                  |
| a sheet    | the sheet's own Details, with or without [sheet props](../build/sheets.md#sheet-level-props) |
| a function | every object it returns `true` for, including objects created later                          |

```ts
studio.addDetailsButtons(
  (object) => object.address.objectKey.startsWith('Enemies / '),
  [{ label: 'Respawn', onClick: ({ object }) => respawn(object) }],
)
```

You can call it several times for the same object. A button with the same
`label` replaces the earlier one.

## Next to a prop

A button goes at the bottom of the pane, which stays in view while the props
scroll. Give it a prop in `before` or `after` to put it above or below that
prop:

```ts
studio.addDetailsButtons(lamp, [
  {
    label: 'Random colour',
    after: lamp.props.material.color,
    onClick: ({ studio }) =>
      studio.transaction(({ set }) =>
        set(lamp.props.material.color, randomColor()),
      ),
  },
])
```

- Any prop of the object works, nested ones included. After a compound means
  below everything in it. `object.props` itself is the top or the end of the
  list.
- Buttons for the same place share a row, in the order you added them.
- The button hides with its prop, in a collapsed compound or when the filter
  leaves the prop out. While `x`, `y` and `z` are on one row, their buttons are
  above or below that row.
- If the object doesn't have the prop, the button is at the bottom, with a
  warning in the console.
- With several objects selected, the buttons are in each object's own section,
  not under **Shared props**.

When the first argument is a function, take the prop from the object it gives
you. A sheet's buttons can go next to its
[sheet props](../build/sheets.md#sheet-level-props).

```ts
studio.addDetailsButtons(
  (object) => object.address.objectKey.startsWith('Enemies / '),
  ({ object, studio }) => [
    {
      label: 'Heal',
      after: object.props.health,
      onClick: () =>
        studio.transaction(({ unset }) => unset(object.props.health)),
    },
  ],
)
```

## Button options

| Field              |                                                   |
| ------------------ | ------------------------------------------------- |
| `label`            | the text                                          |
| `title`            | tooltip                                           |
| `svgSource`        | an icon, as an SVG string                         |
| `disabled`         | greys the button out                              |
| `before`, `after`  | the prop to [go next to](#next-to-a-prop)         |
| `onClick(context)` | runs on click                                     |
| `runInPage`        | see [Remote editor window](#remote-editor-window) |

`context` has `object` (not for a sheet's buttons), `sheet`, `project` and
`studio`. The selection is `studio.selection`.

**Undo:** value changes inside one `studio.transaction()` are one undo step. To
animate a value and keep one undo step, use
[`studio.scrub()`](./scripting.md#scrubs): `capture()` on each frame, then
`commit()`. Anything else your callback does isn't undone. On a sequenced prop,
`set` and `unset` add and remove the keyframe at the playhead, as they do in
Studio.

**Async:** return a promise and the button is disabled until it settles. A GSAP
tween counts as one, so an endless tween would disable it for good: wrap the
body in `{}` to return nothing.

**Errors** (thrown or rejected) show as a Studio notification, with details in
the console.

## Buttons that change

Pass a function instead of an array to build the buttons from the current
values. It runs again when a Backstage value it read changes, and after one of
its buttons ran.

```ts
studio.addDetailsButtons(door, ({ object, studio }) => [
  {
    label: object.value.open > 0 ? 'Close' : 'Open',
    disabled: object.value.locked,
    onClick: () =>
      studio.transaction(({ set }) =>
        set(object.props.open, object.value.open > 0 ? 0 : 1),
      ),
  },
])
```

## Removing them

`addDetailsButtons()` returns a function that removes the buttons. Call it when
the thing they control goes away, or on hot reload:

```ts
const remove = studio.addDetailsButtons(box, buttons)
import.meta.hot?.dispose(remove)
```

## Remote editor window

The
[remote editor window](../studio/settings-and-layout.md#remote-editor-window)
runs its own copy of your page. A click runs the callback there, and the values
it changes sync to your page as usual.

Effects that aren't Backstage values, such as a tween or a physics reset, would
only happen in the editor's hidden copy. Set `runInPage: true` on those buttons
to run them in your page's window instead. Don't edit values in them: edits only
sync from the editor to the page. Your page's button is found by its `label`, so
a button made by a function needs the same label in both windows. The setting
does nothing outside the remote editor window.

```ts
{ label: 'Wobble', runInPage: true, onClick: () => wobble(mesh) }
```

## API

[Studio API](/api/backstage-studio): `IStudio`, `DetailsButton` and
`DetailsButtonContext`.
