---
title: Visitor panel
order: 16
---

# Visitor panel

Put a finished panel on your page for its visitors: `<bs-panel>` makes a slider,
colour picker, switch, menu or text field for each prop you give it. It works in
any framework, needs no Studio, and takes your colours and fonts.

<DemoLink name="visitor-panel">
  Design a poster with the panel, and see it in three looks.
</DemoLink>

```html
<bs-panel heading="Your orb"></bs-panel>
```

```ts
import { getProject, types } from '@unseenco/backstage'
import { controls } from '@unseenco/backstage/controls'
import '@unseenco/backstage/controls/elements'
import state from './state.json'

const sheet = getProject('My project', { state }).sheet('Hero')
const orb = sheet.object('Orb', {
  size: types.number(1, { range: [0, 2] }),
  color: types.rgba({ r: 1, g: 0.35, b: 0.2, a: 1 }),
})

const element = document.querySelector('bs-panel')!
element.controls = controls([orb.props])
```

The panel only shows the controls. Which props visitors can change, saving their
values and links to them are up to `controls()`: see
[Visitor controls](./visitor-controls.md).

If visitors need undo or a switch for [variants](./variants.md), Studio can
[show them a single pane](../lite/single-pane.md#let-visitors-change-things)
instead. It's much larger, and AGPL.

## What each prop gets

| Prop                                         | Control                                                        |
| -------------------------------------------- | -------------------------------------------------------------- |
| `types.number` with a `range`                | A slider, and the number to type                               |
| `types.number` without one                   | A number to drag or type                                       |
| `types.rgba`                                 | A swatch that opens a picker, with opacity and hex             |
| `types.gradient`                             | A bar to add, move and remove colours on, with the same picker |
| `types.boolean`                              | A switch                                                       |
| `types.stringLiteral`                        | A menu, or buttons in a row with `as: 'switch'`                |
| `types.string`                               | A text field                                                   |
| `types.image`, `file`, `path`, custom values | None. The panel leaves them out, with a warning in the console |

- **Labels** are the props' own. Without one, `petalCount` reads "Petal count".
- **Headings** come from compounds and prop groups, as in Studio.
- **A reset button** shows on what the visitor has changed.
- **Arrow keys** move a slider by a step, and ten steps with Shift.

`heading` adds a header that folds the panel and resets all of it. Without it
there is only the list. Add `collapsed` to start folded.

What you put inside `<bs-panel>` comes after the controls. Buttons there match
the rest:

```html
<bs-panel heading="Your orb" collapsed>
  <button id="share">Copy a link</button>
</bs-panel>
```

The panel fills the width of its parent and scrolls when it has a `max-height`.
Place it with your own CSS.

## Your look

```ts
element.theme = {
  accent: '#5b6cff',
  radius: 4,
  uiFont: 'Inter',
  dark: { panel: '#10131c' },
  light: { panel: '#fbfaf7' },
}
```

Set only what differs. `accent` and `panel` are often enough: the other
backgrounds follow `panel`, and text turns light or dark to suit it. Studio's
[theme](../extend/themes.md) fits here too, so both can share one object.

The panel is light or dark by your page's CSS `color-scheme`. With only one of
`dark` and `light` in the theme, it stays in that mode.

The same values are CSS variables, which you can set on the panel or anything
around it:

```css
bs-panel {
  --controls-accent: var(--brand);
  --controls-radius: 0px;
}
```

| Theme           | CSS variable                | What it is                                                |
| --------------- | --------------------------- | --------------------------------------------------------- |
| `accent`        | `--controls-accent`         | Slider fills, switches that are on, focus rings           |
| `panel`         | `--controls-panel`          | Behind the controls                                       |
| `text`          | `--controls-text`           | Text and icons                                            |
| `control`       | `--controls-control`        | The controls themselves                                   |
| `field`         | `--controls-field`          | Troughs, such as behind the buttons of a choice           |
| `radius`        | `--controls-radius`         | Corners. `8px`                                            |
| `uiFont`        | `--controls-font`           | Your page's font, unless set. It has to be loaded already |
| `monoFont`      | `--controls-number-font`    | Numbers. As `uiFont`, unless set                          |
| `textSize`      | `--controls-text-size`      | `13px`, or `15px` on a touch screen                       |
| `rowHeight`     | `--controls-row-height`     | `36px`, or `44px` on a touch screen                       |
| `durationScale` | `--controls-duration-scale` | `0.5` makes animations twice as fast, `0` turns them off  |

For anything else, style the parts:

```css
bs-panel::part(control) {
  border: 1px solid currentColor;
}
bs-panel::part(group-heading) {
  text-transform: uppercase;
}
```

- **The panel:** `header`, `heading`, `reset-all`, `body`, `group` and
  `group-heading`.
- **Every control:** `control` (the row), `label`, `value` and `reset`.
- **In some:** `fill` and `number`; `switch`; `options` and `option`; `swatch`,
  `picker`, `area`, `hue`, `alpha` and `hex`; `stops`, `stop`, `add` and
  `remove`.

## Your own layout

`createControl(field)` makes one control, to put where you like. It returns
`undefined` for a prop without one.

```ts
import { createControl } from '@unseenco/backstage/controls/elements'

const panel = controls([orb.props])

for (const field of panel.fields) {
  const control = createControl(field)
  if (control) document.querySelector('form')!.append(control)
}
```

Or write the tags yourself, and give each its field: `<bs-number>`,
`<bs-color>`, `<bs-gradient>`, `<bs-toggle>`, `<bs-select>` and `<bs-text>`.

```ts
document.querySelector('bs-number')!.field = panel.fields[0]
```

All of them take a `theme`, the CSS variables and `::part()`.

## In React

Set `controls` through a ref, which works in every version of React. TypeScript
needs to hear about the tag once.

```tsx
import type { Controls } from '@unseenco/backstage/controls'
import type { BsPanel } from '@unseenco/backstage/controls/elements'
import type { DetailedHTMLProps, HTMLAttributes } from 'react'
import '@unseenco/backstage/controls/elements'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'bs-panel': DetailedHTMLProps<HTMLAttributes<BsPanel>, BsPanel> & {
        heading?: string
      }
    }
  }
}

export function Panel({ controls }: { controls: Controls }) {
  return (
    <bs-panel
      heading="Your orb"
      ref={(element) => {
        if (element) element.controls = controls
      }}
    />
  )
}
```

## Size and browsers

Visitors download about 15 KB, `controls()` included. It works with core and
[core-lite](../lite/index.md), and can be imported on a server, where it does
nothing. It needs Chrome 123, Safari 17.5 or Firefox 120, or newer.
