# Theming

Status: Ash accepted the recommendations below on 2026-12-29. Steps 1 to 3 of
the build order are built: Studio themes (`docs/guide/extend/themes.md`), the
core APIs for visitors' controls (`docs/guide/build/visitor-controls.md`) and
the kit (`docs/guide/build/visitor-panel.md`). Next is step 4, layout.
Todo-board ticket `n004`.

**In short.** "Theming" covers two different jobs, and they need different
answers:

1. **Studio in your colours and shape,** for the people who edit. Studio's
   design tokens are nearly ready for this: one `theme` option does it.
2. **A control panel for visitors,** on a public page. This shouldn't be a
   themed Studio. Studio is about 675 KiB gzipped (Lite about 590) and AGPL, and
   anyone can open the rest of it. It should be a small kit on core, which is
   Apache.

I recommend building 1 first, then 2 in two steps. The decisions are at the end.

## The levels

| Level              | What changes                                                           | For      | How                                    |
| ------------------ | ---------------------------------------------------------------------- | -------- | -------------------------------------- |
| 1. Colours         | Accent, surfaces, text, status, curves, on dark and light              | Editors  | `theme` option                         |
| 2. Density, shape  | Row and control height, corner radius, fonts, text size, motion        | Editors  | `theme` option                         |
| 3. Layout          | Which panes and buttons there are, docked or floating, starting widths | Editors  | `layout` option                        |
| 4. Fully custom UI | Everything: your markup, your CSS                                      | Visitors | Core APIs, with an optional kit on top |

## What a theme looks like

Levels 1 and 2 are a plain object. Light mode left the tokens ready for it:
every token derives from about 40 "knobs", there is one set for dark and one for
light, and a set only has to say what differs.

```ts
import studio from '@unseenco/backstage/studio'
import type {StudioTheme} from '@unseenco/backstage/studio'

const theme: StudioTheme = {
  // For both colour modes
  accent: '#5b6cff',
  radius: 4,
  rowHeight: 28,
  uiFont: 'Inter',
  // Only where a mode needs its own
  dark: {panel: '#10131c', tray: '#07080d'},
  light: {panel: '#fbfaf7', tray: '#ebe8e0'},
}

studio.initialize({theme})
```

- **Knobs, not variables.** A theme sets knobs, and Studio works out hover
  states, soft fills, lines and the text on a button. Setting the 100 or so
  `--studio-*` variables directly would break with every Studio change.
- **Few and stable.** Publish about 20 knobs under plain names and keep the rest
  internal. Each published one is a promise.
- **Checked.** In development, Studio warns when a theme's text can't be read
  (WCAG AA), with the numbers. The light-mode tests already measure this.
- **People keep their settings.** Colour mode, UI scale and motion still win
  over a theme. `accentHex` becomes shorthand for `theme: { accent }`.
- **A theme can come from a file.** It's plain JSON, so it can also go in
  `backstage.config.json` for everyone on the project.

Level 3 is a second option, because it's about what's there rather than how it
looks:

```ts
studio.initialize({
  layout: {
    mode: 'floating',
    hide: ['outline', 'publish', 'versions'],
    detailsWidth: 280,
  },
})
```

Today none of this can be set from code. Another session is adding a single-pane
mode for Lite; `layout` should be how you ask for it, so agree its shape with
what that session builds.

## A UI for visitors

### Why not Studio

- **Licence.** Studio, Studio Lite and the Three.js, GSAP and Anime.js packages
  are AGPL. A public page that ships them has to follow it. Core is Apache.
- **Size.** 590 to 675 KiB for a few sliders, against 55 KiB for core.
- **It's an editor.** `studio.ui.hide()` hides it, but Alt+\ brings it back.

### What core can't do yet

Without Studio, code can read and watch values, and play sequences. It can't
**change** a value: `obj.initialValue` only fills in props that the saved state
doesn't set, and keyframes beat it too. So the first thing to build is a layer
for a visitor's values, on top of saved ones and never written to the state
file:

```ts
import {controls} from '@unseenco/backstage/controls'

const panel = controls([orb.props.color, orb.props.size])

panel.fields // [{ label: 'color', type: 'rgba', … }, { label: 'size', type: 'number', range: [0, 2], … }]
panel.set(orb.props.size, 1.4)
panel.reset()
panel.toJSON() // to keep in the URL or localStorage; panel.load(json) puts it back
```

### What a custom UI needs

"Studio" means it exists only with Studio loaded.

| Need                                              | Today                                                                | To add                             |
| ------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------- |
| Read and watch values                             | Public: `obj.value`, `onValuesChange`, `onChange`                    |                                    |
| Play, pause, scrub                                | Public: `sheet.sequence`                                             |                                    |
| Switch variants                                   | Public: `setActiveSequenceVariant`                                   | List them                          |
| List sheets and objects                           | Public: `project.getSheets()`, `sheet.getObjects()`                  | List projects; hear about new ones |
| **A prop's type, label, range, options, default** | Internal                                                             | **`describeProps()` in core**      |
| **Change a value without Studio**                 | Nothing                                                              | **The layer above, in core**       |
| Change a value, as an edit                        | Studio: `transaction`, `scrub`                                       |                                    |
| Is it overridden, or sequenced?                   | Internal                                                             | Part of `describeProps()`          |
| Undo, redo                                        | Internal, shortcuts only                                             | `studio.undo()`, `studio.redo()`   |
| Edit keyframes, easing, sequence length           | Internal (`set` on a sequenced prop adds a keyframe at the playhead) | Later, if someone needs it         |
| Publish                                           | Internal; `createContentOfSaveFile` is public                        | `studio.publish()`                 |
| Select                                            | Studio: `selection`, `setSelection`                                  |                                    |
| A ready-made prop row                             | Studio: `ui.renderProp`; its own CSS can't be changed                | Follows `theme`                    |
| Studio's APIs without its UI                      | Nothing: `initialize` always draws it                                | `studio.initialize({ ui: false })` |

The bold rows are what visitors' UIs wait on. The rows that say Studio, and what
they need adding, are for a custom **editor**, such as a client's own admin
page.

### Ship a kit, or only the APIs?

Both, in that order. The APIs alone are enough to build anything, and an agent
can write the markup. But number dragging, a colour picker and keyboard support
are slow to get right, and everyone would need them.

The kit is a small set of **custom elements** on those APIs: `<bs-number>`,
`<bs-color>`, `<bs-toggle>`, `<bs-select>`, `<bs-text>`, and `<bs-panel>`, which
builds itself from a list of props. They work in any framework. They are styled
with the same variables and take the same theme object as Studio, and each part
can be styled with `::part()`. Not Studio's own controls: those are React, tied
to Studio's store, and AGPL.

## Lite and production

- **Lite:** `theme` and `layout` work the same, since it's the same source.
  Options for the sequencer do nothing there. The controls work with core and
  core-lite.
- **Production:** themes only affect Studio, so they cost a site without Studio
  nothing. Controls are a separate entry point; aim for under 15 KiB gzipped,
  with a check in CI.
- **Safety:** a visitor's values stay in their page. Nothing in `controls` can
  write a state file or publish.

## How agents learn it

- **Guide pages,** which already ship in the npm package: `extend/themes.md`
  (every knob, with a picture of what it changes) and `build/controls.md`.
- **A new skill, `backstage-theme`,** in `packages/backstage/skills/`, listed in
  `docs/agents/header.md`. It asks who the UI is for first, because that decides
  between a theme and controls. Then: start from brand colours, set as few knobs
  as possible, look at both colour modes, fix the contrast warnings.
- **Types carry the docs.** Every knob has a comment, so an agent in an editor
  needs no page.
- **Something to look at.** The `studio-gallery` playground already shows every
  control with live knobs. Give it an "Export theme" button.
- **An eval** in `devEnv/evals`: "make Studio match this brand".

## Build order

1. **Themes (smallest useful version).** The `theme` option with about 20 knobs
   for dark and light, the contrast warning, the gallery's export, the page and
   the skill. Most of this is naming and docs: the tokens already work this way.
2. **Core APIs for controls.** `describeProps()` and the visitor's layer, with
   one playground demo of a hand-written public panel.
3. **The kit,** built from what that demo needed.
4. **Layout options,** once single-pane mode has landed.
5. **A custom editor:** `ui: false`, `undo`, `publish`. Only when a project
   wants it.

### Step 1 as built

- 17 values. Colours can differ between modes; sizes and fonts can't, because
  the sequencer lays out its rows in code.
- `tray`, `control`, `field` and `popover` keep their distance from `panel` when
  only `panel` is set, and `radius`, `textSize` and `rowHeight` move what goes
  with them. So a theme of two or three values already looks finished.
- The values and their ranges are in `devServerProtocol.ts`, since the dev
  server checks them too. `styles/theme.ts` turns them into knobs.
- A theme in code replaces the config file's instead of merging with it.
- Left for step 4 with the rest of the layout: `toolbarHeight`, `paneGap` and
  the starting widths.
- No eval yet: `devEnv/evals` gives an agent Studio's MCP tools and nothing
  else, and a theme is a change to code. It needs a harness that hands over a
  small project.

### Step 2 as built

- `controls()` and `describeProps()` are in `backstage/core/src/controls.ts`, a
  bundle of its own (3.3 KiB gzipped; CI fails over 5). It imports neither core
  nor core-lite: a prop pointer's root is the internal object, which has the
  methods it needs. So one build serves both.
- The visitor's layer is `_visitorValues` in `SheetObject`, over keyframes and
  under a remote editor's values.
- Editing a prop in Studio drops the visitor's value for it. Otherwise the edit
  would have no visible effect.
- `field.set()` takes an `<input>`'s text, and `load()` takes JSON text from a
  URL as it is. The demo needed both everywhere.
- The kit can copy `panel.ts` of the demo
  (`packages/playground/src/shared/visitor-controls/`). What was slow to write
  there: styling range and colour inputs in every browser, a choice of options
  with arrow keys, and an undo button per row. Missing: alpha for colours, a
  number to type, and headings from `group`.
- Not built from the table above: listing projects, and hearing about new sheets
  and objects. Nothing needed them.

### Step 3 as built

- In `backstage/core/src/controlsElements/`, an entry point of its own
  (`/controls/elements`), so a page that writes its own inputs doesn't pay for
  it. It takes only types from `controls.ts`. The two are 12.6 KiB gzipped; CI
  fails over 15.
- It has its own variables, `--controls-*`, not Studio's: those change between
  versions. A Studio theme can be given to it as it is; the values only Studio
  has are ignored.
- The colour mode follows the page's `color-scheme`, not the system: most pages
  have one look. Text is light or dark by the panel's own colour.
- On a touch screen a slider ignores a touch that turns out to be a scroll. The
  browser's own slider doesn't, so dragging is ours; keys and screen readers
  still use an `<input type="range">`.
- Dragging a slider near the original value gets back to it, so the reset button
  goes away.
- No control for images, files, paths and custom types: the panel leaves them
  out and says so in the console.

## Decisions

Accepted as recommended.

1. **Are visitors' panels separate from Studio, or a themed Studio Lite?**
   Recommend separate, on core, for the licence and size. This decides most of
   the rest.
2. **Which comes first?** Recommend Studio themes: it's small and nearly there.
   If your next experiment needs a public panel, swap 1 and 2.
3. **Knobs only, or raw CSS as well?** Recommend knobs only for Studio. Raw CSS
   would tie Studio's markup to people's themes. The kit is where CSS is open.
4. **Kit or only APIs?** Recommend APIs first, then a small kit.
5. **What is the kit made of?** Recommend custom elements, so it works without
   React. React components would be quicker for you if all your experiments use
   React.
6. **Where do themes live?** Recommend code and `backstage.config.json`, as
   project settings do now. No theme picker in Studio for now.
7. **Can a theme lock the colour mode?** For example, a brand with only a dark
   look. Recommend yes: a theme with only `dark` shows dark, and the setting is
   hidden.
8. **Should visitors' values have undo?** Recommend no, only `reset()`.
9. **What is it called?** Recommend `@unseenco/backstage/controls`, with "theme"
   kept for how Studio looks.
