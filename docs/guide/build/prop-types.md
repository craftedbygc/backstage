---
title: Prop types
order: 4
---

# Prop types

A prop's type decides what value your code gets, which control Studio shows and
how the value animates. Props are declared in `sheet.object()` and
`sheet.props()`, with the factories in `types`:

```ts
import { types } from '@unseenco/backstage'
```

<DemoLink name="prop-types">
  Every type in one page, each with its control in Studio.
</DemoLink>

## Shorthand vs explicit

Plain values are enough when you need no options:

| You write                      | You get                          |
| ------------------------------ | -------------------------------- |
| `{ x: 0 }`                     | `types.number(0)`                |
| `{ visible: true }`            | `types.boolean(true)`            |
| `{ title: 'Hello' }`           | `types.string('Hello')`          |
| `{ position: { x: 0, y: 0 } }` | `types.compound({ x: 0, y: 0 })` |

A plain `{ r, g, b, a }` object becomes four number props, so use `types.rgba()`
for a colour. Prop names may contain letters, digits and `_`.

## Common types

| Type                                          | Value your code gets     | In Studio                      |
| --------------------------------------------- | ------------------------ | ------------------------------ |
| `types.number(default, opts?)`                | `number`                 | a draggable number             |
| `types.boolean(default, opts?)`               | `boolean`                | a toggle                       |
| `types.string(default, opts?)`                | `string`                 | a text field                   |
| `types.stringLiteral(default, labels, opts?)` | one of the keys          | a menu or a switch             |
| `types.rgba(default?, opts?)`                 | `{ r, g, b, a }`, 0 to 1 | a colour picker                |
| `types.compound(props, opts?)`                | an object of its props   | a group                        |
| `types.image(default, opts?)`                 | `{ type: 'image', id }`  | an image upload                |
| `types.file(default, opts?)`                  | `{ type: 'file', id }`   | a file upload                  |
| `types.path(default, opts?)`                  | a path                   | points you edit in the 3D view |

To give a type a control of your own in Studio, or to make a new kind of value,
use `types.custom()`: see [Custom prop types](../extend/custom-props.md).

Every type takes a **`label`** option, the name Studio shows in place of the
prop name. It can't be empty or start or end with a space.

## Number

```ts
types.number(1, { label: 'Scale', range: [0, 4], nudgeMultiplier: 0.05 })
```

| Option            | What it does                                                                  |
| ----------------- | ----------------------------------------------------------------------------- |
| `range`           | `[min, max]`. [Limits the value](#range) and turns the control into a slider. |
| `nudgeMultiplier` | How much one pixel of dragging changes the value.                             |
| `nudgeFn`         | Replaces the drag behaviour.                                                  |
| `precision`       | [Decimal places](#number-precision) in Studio.                                |
| `display`         | `'degrees'` for an [angle in radians](#angles-in-degrees).                    |

Without `nudgeMultiplier`, dragging across a slider covers its whole range, and
a number with no range changes by 1 per pixel.

`nudgeFn` gets `{ deltaX, deltaFraction, magnitude, config }` and returns how
much to add. `deltaX` is the pointer movement in pixels, `deltaFraction` the
same as a fraction of the control's width.

```ts
types.number(1, {
  nudgeFn: ({ deltaX, magnitude }) => deltaX * magnitude * 0.001,
})
```

### Range

Saved values and keyframe values outside the range are **clamped** to it when
they are read, and dragging in Studio stops at its ends. An ease that
overshoots, such as a spring, can still carry the value past them between two
keyframes. Values set from code with [`initialValue`](./objects.md#initialvalue)
aren't clamped.

An end can be `Infinity` or `-Infinity` to limit one side only; there is no
slider then.

### Number precision

Studio rounds and formats numbers to a number of decimal places:

1. the prop's `precision`, else
2. the project's [`numberPrecision`](./projects.md#options), else
3. **Number precision** in Studio's
   [Settings](../studio/settings-and-layout.md#project-settings), 3 at first.

```ts
const project = getProject('My Project', { numberPrecision: 2 })

project.sheet('Scene').object('Fine', {
  coarse: types.number(0), // 2 places
  exact: types.number(0, { precision: 4 }),
})
```

### Angles in degrees

```ts
types.number(Math.PI / 2, { display: 'degrees' }) // shown as 90°
```

Studio shows and edits the value in degrees. The value your code gets, the saved
state, `range` and `nudgeMultiplier` stay in radians.

## Boolean and string

```ts
types.boolean(true, { label: 'Enabled' })
types.string('Hello', { label: 'Title' })
```

Both take `label` and [`interpolate`](#interpolate).

## String literals and switches

One of a fixed set of values, given as `{ value: label }`:

```ts
types.stringLiteral('a', { a: 'Option A', b: 'Option B' })

types.stringLiteral(
  'a',
  { a: 'Option A', b: 'Option B' },
  { as: 'switch', label: 'Mode' },
)
```

| Option        | What it does                      |
| ------------- | --------------------------------- |
| `as`          | `'menu'` (default) or `'switch'`. |
| `label`       | The name in Studio.               |
| `interpolate` | [How it animates](#interpolate).  |

A saved value that is no longer one of the keys falls back to the default.

## Colours

```ts
const material = sheet.object('Paint', {
  color: types.rgba({ r: 1, g: 0.5, b: 0, a: 1 }, { label: 'Tint' }),
})

material.onValuesChange(({ color }) => {
  element.style.color = color.toString() // '#ff8000'
})
```

The default is opaque black. Components are clamped to 0 to 1. `toString()`
gives a hex string, with an alpha pair when it isn't opaque. Keyframed colours
blend in the Oklab colour space.

## Compounds

A compound nests props. Call `types.compound()` when you want a label or groups:

```ts
types.compound({ x: 0, y: 0 }, { label: 'Position' })
```

### Grouping a long list

`groups` puts a compound's props under collapsible headings in the Details pane:

```ts
types.compound(
  { color: types.rgba(), opacity: 1, sheen: 0, sheenRoughness: 1 },
  {
    groups: [
      { label: 'Surface', props: ['color', 'opacity'] },
      { label: 'Sheen', props: ['sheen', 'sheenRoughness'], collapsed: true },
    ],
  },
)
```

It only changes how the list looks. Values and prop paths stay the same, so you
can regroup props that already have saved values. Props in no group come first.

## Images and files

```ts
types.image('', { label: 'Texture' })
types.file('', { label: 'Model', accept: ['.glb', '.gltf'] })
```

| Option        | For            | What it does                                                                                                          |
| ------------- | -------------- | --------------------------------------------------------------------------------------------------------------------- |
| `label`       | image and file | The name in Studio.                                                                                                   |
| `interpolate` | image and file | How the asset **id** changes between keyframes.                                                                       |
| `accept`      | file           | The file extensions people can pick or drop. Default: any file.                                                       |
| `persist`     | image          | `false` keeps what's picked in Studio for this page load only: it isn't saved and can't be sequenced. Default `true`. |

The value is a reference, not a URL: see [Assets](./assets.md).

## Paths

A line through space for a camera or an object to move along. See
[Camera paths](./camera-paths.md). Its only option is `label`, and it can't be
keyframed.

## Interpolate

Numbers and colours blend between keyframes. Booleans, strings, string literals,
images and files hold the left keyframe's value until the next one. To change
that, pass `interpolate(left, right, progression)`:

```ts
types.boolean(false, {
  interpolate: (left, right, progression) => (progression < 0.5 ? left : right),
})
```

`progression` runs from 0 to 1, after easing, so it can overshoot.

## Sequencing

Props start **static**: one value. To animate one, right-click it in the Details
pane and choose **Sequence**, or **Sequence all** for a compound. See
[Sequencer](../studio/sequencer.md). To stop a prop being sequenced, mark it
[`static`](./objects.md#transient-and-static-props).

## API

[`types`](/api/backstage-core)
