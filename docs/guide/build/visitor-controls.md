---
title: Visitor controls
order: 15
---

# Visitor controls

Let the people who visit your page play with it: sliders, colour pickers and
switches, on any props you choose. It needs no Studio, so it's fine to ship.

This page is about inputs you make yourself. For a finished panel, use the
[ready-made one](./visitor-panel.md): it takes what `controls()` returns.

## Which to use

| For visitors                                        | Use                                                                                       | Adds to your page     |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------- |
| A panel, in your colours and fonts                  | [`<bs-panel>`](./visitor-panel.md)                                                        | About 15 KB           |
| Inputs of your own design, or controls in the scene | `controls()`, on this page                                                                | About 3 KB            |
| Undo, or a switch for [variants](./variants.md)     | Studio with [`layout: 'details-only'`](../lite/single-pane.md#let-visitors-change-things) | Studio, which is AGPL |

For the people who edit, it's always Studio: in
[one pane](../lite/single-pane.md) if you want it simple, or with
[panes of your own](../extend/panes.md).

## Set it up

<DemoLink name="visitor-controls">
  Grow a flower with a panel made from plain inputs, then copy a link to it.
</DemoLink>

```ts
import { getProject, types } from '@unseenco/backstage'
import { controls } from '@unseenco/backstage/controls'
import state from './state.json'

const sheet = getProject('My project', { state }).sheet('Hero')
const orb = sheet.object('Orb', {
  size: types.number(1, { range: [0, 2] }),
  color: types.rgba({ r: 1, g: 0.35, b: 0.2, a: 1 }),
})

const panel = controls([orb.props.size, orb.props.color])
panel.set(orb.props.size, 1.4)
```

A visitor's values go on top of what you saved, and on top of keyframes. They
reach your page the way every value does, through
[`onValuesChange`](./objects.md#onvalueschange). They stay in that visitor's
page: nothing here can write to your state file, and props you don't list can't
be changed.

`controls` works with core and [core-lite](../lite/index.md), and adds about 3
KB.

## Make the inputs

`panel.fields` has what a control needs to know about each prop, so you can
build the panel in a loop. `field.set()` takes an input's text as it is.

```ts
for (const field of panel.fields) {
  const input = document.createElement('input')

  if (field.type === 'number') {
    input.type = 'range'
    input.min = String(field.range?.[0] ?? 0)
    input.max = String(field.range?.[1] ?? 100)
    input.step = String(field.step)
    field.onChange((value) => (input.value = String(value)))
  } else if (field.type === 'rgba') {
    input.type = 'color'
    field.onChange((value) => (input.value = String(value).slice(0, 7)))
  }
  input.oninput = () => field.set(input.value)

  const label = document.createElement('label')
  label.append(field.label, input)
  document.body.append(label)
}
```

`field.onChange` calls back at once with the current value, and again whenever
it changes. So the input also follows keyframes, edits in Studio and `reset()`.

| Field                   | What it is                                                             |
| ----------------------- | ---------------------------------------------------------------------- |
| `label`, `name`, `path` | The prop's label, its key, and its keys from the object down           |
| `group`                 | Label of the compound or prop group it's in, if any                    |
| `object`, `sheet`       | Where the prop is                                                      |
| `type`                  | `'number'`, `'rgba'`, `'gradient'`, `'boolean'`, `'string'`, …         |
| `custom`                | For a [custom type](../extend/custom-props.md): its name               |
| `default`               | The value in code                                                      |
| `range`, `step`         | For a number: its limits, and a good step for a slider                 |
| `precision`, `display`  | For a number: decimals to show, and `'degrees'` if it's in radians     |
| `options`, `as`         | For a `stringLiteral`: `{ value, label }` for each, and menu or switch |
| `value`                 | What the page shows now                                                |
| `isSet`                 | Whether the visitor has changed it, so there's something to reset      |
| `isSequenced`           | Whether keyframes or a clip play it                                    |
| `isOverridden`          | Whether your saved state sets it                                       |
| `set(value)`            | Changes it. Returns `false` if the prop can't have that value          |
| `reset()`               | Takes the visitor's value away                                         |
| `onChange(fn)`          | Follows the value. Returns a function that stops it                    |

Give `controls()` one prop or a whole object, `orb.props`. A prop with others in
it, such as `position`, becomes one field for each.

- **Numbers** outside `range` are moved into it.
- **Colours** are `{ r, g, b, a }`, from 0 to 1. `String(value)` gives a hex
  colour, and `set()` takes one. `<input type="color">` has no alpha, so the
  prop keeps its own.
- **Gradients** are a list of `{ color, at }`. `String(value)` goes in a CSS
  gradient, and `set()` takes hex colours in the list.
- **Setting the original value** is the same as `reset()`, so an undo button can
  go by `isSet`.
- **A prop that is sequenced** stops following its keyframes once it's set,
  until it's reset.

## Reset, save and share

```ts
panel.reset(orb.props.size) // one prop
panel.reset() // all of them

panel.load(localStorage.getItem('orb'))
panel.onChange((values) => {
  localStorage.setItem('orb', JSON.stringify(values))
})
```

`toJSON()` has only what the visitor changed, such as
`{ Hero: { Orb: { size: 1.4 } } }`, so `JSON.stringify(panel)` is short enough
for a link:

```ts
const url = new URL(location.href)
url.searchParams.set('orb', JSON.stringify(panel))

// On the page that opens it
panel.load(new URLSearchParams(location.search).get('orb'))
```

`load()` ignores anything that isn't a value one of the panel's props can have.
A text prop can have any text, though, and a link can come from anyone: show it
with `textContent`, not `innerHTML`.

## Only the description

`describeProps(orb.props)` gives the same facts as plain data, without letting
anyone change anything.

## With Studio open

Both work on the same page while you develop. Studio shows the visitor's values,
and when you edit a prop there, your edit takes over from the visitor's value.

To restyle Studio itself, for the people who edit, use a
[theme](../extend/themes.md).
