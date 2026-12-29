---
title: One pane instead of many
order: 3
---

# One pane instead of many

Give Studio a single floating pane, in the style of lil-gui: every object is a
folder with its props in it. Use it for a simpler Studio while you build, or
leave it on a live site so that visitors can change what you let them.

```ts
import studio from '@unseenco/backstage/studio-lite'

studio.initialize({ layout: 'single-pane', paneAnchor: 'bottom-left' })
```

<Shot name="single-pane" alt="One pane with the objects of a page as folders, and the props of the open one" />

| `layout`         | Shows                                                            |
| ---------------- | ---------------------------------------------------------------- |
| `'panes'`        | The toolbar, Outline, Details and, in full Studio, the sequencer |
| `'single-pane'`  | The same toolbar, and one pane instead of Outline and Details    |
| `'details-only'` | Only that pane, for [visitors](#let-visitors-change-things)      |

Both options also work in full Studio (`@unseenco/backstage/studio`), where
`'single-pane'` keeps the sequencer as a pane of its own.

## The pane

- `/` in an object's key makes folders, as in the outline. A sheet or project
  gets a folder only if there are several.
- Opening an object also selects it. One that's selected elsewhere, such as in a
  Three.js scene, opens by itself.
- A sheet with [variants](../build/variants.md) has a switch for them at the
  top.
- Drag the title bar to put the pane anywhere. It sticks to the edges of the
  window, and at the bottom it grows upwards. Drag its side to make it wider.
- **Pane options** (**⋯**) opens or closes all folders, puts the pane back where
  it was, and exports the project to JSON.

Studio floats over the page in this layout: there is no docked mode, and no
device preview, which needs it.

## Where it starts

`paneAnchor` is a corner (`'top-left'`, `'top-right'`, `'bottom-left'` or
`'bottom-right'`), or the distance in pixels from the sides of the window:

```ts
import studio from '@unseenco/backstage/studio-lite'

studio.initialize({
  layout: 'single-pane',
  paneAnchor: { right: 40, top: 120 },
})
```

It's `'top-right'` without the option. Once someone has dragged the pane, their
browser remembers where to.

## Let visitors change things

`layout: 'details-only'` is for the people who visit your site. They get the
pane and nothing else: no toolbar, no export or publishing, no prop paths in
tooltips.

::: tip For most public pages, use the visitor panel

[`<bs-panel>`](../build/visitor-panel.md) is a small fraction of the size, isn't
AGPL, and shows only the props you list. Use this layout when visitors need undo
or a switch for variants.

:::

```ts
import { getProject, types } from '@unseenco/backstage/core-lite'
import studio from '@unseenco/backstage/studio-lite'
import state from './state.json'

studio.initialize({
  layout: 'details-only',
  persistenceKey: 'my-site-visitors',
})

const sheet = getProject('My Site', { state }).sheet('Page')
const theme = sheet.object('Theme', {
  accent: types.rgba({ r: 1, g: 0.4, b: 0.2, a: 1 }),
  spacing: types.number(16, { range: [8, 32] }),
})
```

- **They see every object that the outline would show.** Pass
  `{ visible: false }` for those that aren't for them
  ([Hiding from the outline](../build/lifecycle.md#hiding-from-the-outline)).
- **Changes stay in their browser.** **Reset** in the title bar puts everything
  back. When you deploy a new state, it replaces their changes.
- **Use another `persistenceKey`** than your own Studio on the same address, so
  that you don't see your own unsaved edits as a visitor.
- **`Alt`/`Option` + `\`** hides the pane and shows it again. Undo and redo work
  while the focus is in the pane.
- **It always has the Lite interface**, in full Studio too.
- **Studio is AGPL**, and here it is part of what your site ships. It also adds
  its [size](./index.md#bundle-size) to the page, so load it with `import()`
  when a visitor asks for it. See
  [Studio on a live site](../ship/studio-on-a-live-site.md).

<DemoLink name="backstage-lite" query="layout=details-only">
  A page as its visitors get it, with only the pane. The buttons at the bottom show the other layouts.
</DemoLink>
