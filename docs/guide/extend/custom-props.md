---
title: Custom prop types
order: 4
---

# Custom prop types

Give a prop its own control in Studio, or make a prop that holds a new kind of
value: a dial, a menu of your brand's fonts, a gradient, a focal point on a
photo. There are two halves, joined by a name:

- **`types.custom()`** says what the value is. It runs on your site, with or
  without Studio.
- **`definePropEditor()`** says how to edit it. Load it where you load Studio,
  so none of it reaches production.

<Shot name="custom-props" alt="A focal point control in Studio's Details pane: a photo with a dot on it, and two crops of the photo" />

## Give a type its own control

`extends` takes one of the built-in [prop types](../build/prop-types.md). The
value, its options, its keyframes and what's already saved stay as they are:

```ts
// props.ts
import { types } from '@unseenco/backstage'

export const dial = (value: number) =>
  types.custom('acme/dial', {
    extends: types.number(value, { range: [0, 360] }),
  })
```

```ts
// studio.ts, only loaded with Studio
import studio, { definePropEditor } from '@unseenco/backstage/studio'

studio.extend({
  id: 'acme',
  propEditors: [
    definePropEditor<number>({
      type: 'acme/dial',
      mount({ node, prop, signal }) {
        const input = document.createElement('input')
        input.type = 'range'
        input.max = '360'
        node.append(input)

        input.oninput = () => prop.scrub(input.valueAsNumber)
        input.onchange = () => prop.set(input.valueAsNumber)
        prop.onChange(({ value }) => (input.value = String(value)), { signal })
      },
    }),
  ],
})
```

Use it like any other type: `sheet.object('Lamp', { angle: dial(90) })`.

You can extend every type but a compound, because each prop in a compound has
keyframes of its own. Extending another custom type works too.

## Make a new kind of value

Leave `extends` out, and give a `default` and a `sanitize` function. The value
can be any JSON:

```ts
import { types } from '@unseenco/backstage'

type Point = { x: number; y: number }

export const focalPoint = (value: Point) =>
  types.custom('acme/focal-point', {
    default: value,
    sanitize: (json: any): Point | undefined =>
      typeof json?.x === 'number' && typeof json?.y === 'number'
        ? { x: json.x, y: json.y }
        : undefined,
    interpolate: (a, b, t) => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    }),
  })
```

`sanitize` gets whatever was saved, which can be from an older version of your
code. Return the value if it's valid, or `undefined` to use the default. A saved
value that isn't valid is ignored, not deleted.

The value is always replaced whole: setting `{ x: 1 }` doesn't keep the old `y`.
The exception is merging two versions of a project: changes to different keys of
one value are combined, and `sanitize` checks the result.

## Options

| Option          | What it does                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `extends`       | The type to extend.                                                                                                             |
| `default`       | The default of a new kind of value.                                                                                             |
| `sanitize`      | Checks a saved value. Needed for a new kind of value. With `extends`, it's a further check on values the type itself accepts.   |
| `interpolate`   | The value between two keyframes, from `(left, right, progression)`. Without it, a new kind of value holds until the next one.   |
| `keyframes`     | `false`: the prop can't have keyframes.                                                                                         |
| `label`         | The name in Studio.                                                                                                             |
| `editorOptions` | JSON for the control, which gets it as `options`.                                                                               |
| `format`        | What a value looks like, in a few words. [Agents](../agents/index.md) read it before they write one: `'{ x, y }, from 0 to 1'`. |

The name needs 3 or more characters. Start it with a prefix of your own, as in
`acme/dial`, so it can't clash with another extension's.

## The control

`mount` gets an empty `node` to render into, with plain DOM or any framework. It
may return a cleanup function, and can be async. `signal` aborts when the
control goes away. The `node` is inside Studio, so use
[Studio's classes and tokens](./panes.md#looking-like-studio) or a `<style>`
element, not your page's CSS.

`prop` reads and writes the prop:

| Member                                    |                                                                                                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`, `label`                          | The value now, and the prop's name.                                                                                                             |
| `mixed`                                   | Several objects are selected and their values differ. `value` is the first one's. Setting one sets them all.                                    |
| `onChange(fn, { signal })`                | Calls `fn` with `{ value, mixed }` now and on every change: this control, undo, the playhead or an agent.                                       |
| `scrub(value)`                            | Shows a value during a drag. Not an undo step.                                                                                                  |
| `set(value)`                              | Sets the value as one undo step, and ends a scrub.                                                                                              |
| `discard()`                               | Ends a scrub, back to the value from before it.                                                                                                 |
| `uploadAsset(file)`, `getAssetUrl(value)` | For types that extend `types.file()` or `types.image()`. `uploadAsset` gives the id to set, or `null`. There is no URL while the project loads. |

Keyframes at the playhead, page sizes, linked props, the right-click menu and
**Undo** work as they do for the built-in controls, with nothing to do in yours.

`layout` says where the control goes. The default, `'row'`, is right of the
prop's label, 32 pixels high. `'block'` is under the label, as wide as the pane
and as tall as you like.

Studio mounts the control wherever the prop shows: in Details, in a keyframe's
popover, and in a pane that calls
[`studio.ui.renderProp()`](./panes.md#showing-props).

## Without its control

If no extension has a control for the type, or its `mount` throws, an extended
type shows the control of the type it extends. A new kind of value shows as text
that can't be edited, though it can still be keyframed and reset. The control
appears as soon as an extension adds it.

## Files

To take one kind of file, extend `types.file()` with
[`accept`](../build/prop-types.md#images-and-files):

```ts
types.custom('acme/font-file', {
  extends: types.file('', { accept: ['.woff2'] }),
  keyframes: false,
})
```

The Three.js package has one for `.hdr` files, with a preview:
[Environment maps](../integrations/three-js.md#environment-maps).

## Example

<DemoLink name="custom-props">
  A focal point, a gradient, a font menu that previews on the page, and swatches with only the brand's colours.
</DemoLink>

## API

[`types.custom`](/api/backstage-core), and in the
[Studio API](/api/backstage-studio): `definePropEditor`, `PropEditorDefinition`,
`PropEditorContext` and `IEditedProp`.
