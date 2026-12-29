---
title: Themes
order: 5
---

# Themes

A theme gives Studio your colours, corners, fonts and sizes. Set only what
differs from Studio's own look:

```ts
import studio from '@unseenco/backstage/studio'
import type { StudioTheme } from '@unseenco/backstage/studio'

const theme: StudioTheme = {
  accent: '#5b6cff',
  radius: 4,
  rowHeight: 28,
  dark: { panel: '#10131c' },
  light: { panel: '#fbfaf7' },
}

studio.initialize({ theme })
```

<Shot name="theme" alt="Studio with blue-black panes, an indigo accent, square corners and tighter rows" />

A theme changes Studio only, never your page, and works the same in
[Lite](../lite/index.md). It's for the people who edit. For a site's visitors,
use the [visitor panel](../build/visitor-panel.md), which takes the same theme
object and is far smaller than Studio
([which to use](../build/visitor-controls.md#which-to-use)).

## Colours

`#rgb` or `#rrggbb`. Studio works out hover states, soft fills, lines and the
text on buttons from them.

| Value      | Colours                                                       | Unless you set it                    |
| ---------- | ------------------------------------------------------------- | ------------------------------------ |
| `accent`   | buttons, selection, the playhead, focus                       | cream; dark brown in light mode      |
| `keyframe` | keyframes, curves, the fill of number fields                  | `accent`                             |
| `panel`    | the panes                                                     | near-black; white in light mode      |
| `tray`     | behind the panes                                              | a step from `panel`                  |
| `control`  | buttons and number fields                                     | a step from `panel`                  |
| `field`    | text fields and the troughs of switches                       | a step from `panel`                  |
| `popover`  | menus, popovers and dialogs                                   | a step from `panel`                  |
| `unsaved`  | the mark on a value that [isn't saved](../ship/saving.md) yet | yellow; dark amber in light mode     |
| `danger`   | errors, and actions that delete                               | soft red; dark red in light mode     |
| `success`  | something that worked                                         | soft green; dark green in light mode |

Start with `accent` and `panel`. They change most of Studio.

## Dark and light

Colours at the top level are for both modes. `dark` and `light` set them for one
mode, and win. Backgrounds usually belong there, since a dark `panel` can't be
read in light mode.

A theme with only `dark`, or only `light`, keeps Studio in that mode and takes
**Colour mode** out of its
[settings](../studio/settings-and-layout.md#colour-mode). To change one mode and
keep both, add the other one empty:

```ts
studio.initialize({
  theme: { dark: { panel: '#10131c' }, light: {} },
})
```

In light mode, an accent or status colour that is too pale to read on `panel` is
darkened, except on buttons.

## Shape and size

These are the same in both modes.

| Value           | Sets                                                                               | Range    | Default         |
| --------------- | ---------------------------------------------------------------------------------- | -------- | --------------- |
| `radius`        | corners of buttons and fields, in px; panes and menus follow                       | 0 to 16  | 8               |
| `uiFont`        | the font: one your page has loaded, or `'System UI'`                               |          | Geist           |
| `monoFont`      | the font for numbers and code, or `'System mono'`                                  |          | Geist Mono      |
| `textSize`      | text, in px                                                                        | 11 to 14 | 12              |
| `rowHeight`     | rows in Details, in px; the outline (4px less) and the sequencer (6px less) follow | 26 to 40 | 32              |
| `controlHeight` | buttons and fields, in px, at most a row                                           | 22 to 36 | `rowHeight` − 4 |
| `durationScale` | how long Studio's animations take, times the usual                                 | 0 to 3   | 1               |

Geist comes with Studio. It doesn't load other fonts, so load yours in the page,
or the system's font shows.

## For everyone on the project

A theme is plain JSON, so it can go in
[`backstage.config.json`](../reference/config-file.md#project-settings) as
`settings.theme`. Studio gets it from the dev server, so it shows a moment after
the page loads, and not on deployed sites. A theme in code replaces it, and
shows from the start everywhere.

`accentHex` is short for a theme with only `accent`. An accent in a theme from
code wins over it; it wins over one from the config file.

People keep their own [settings](../studio/settings-and-layout.md#settings) for
colour mode, UI scale and motion.

## Check it

On a local page, Studio warns in the console about values it can't use, and
about text that is hard to read (WCAG AA) with the numbers:

```text
Backstage: parts of Studio's theme are hard to read (WCAG AA).
Small text on `panel` is 2.2:1 in dark mode, not 4.5:1.
```

Move the colour it names away from the text: a darker `panel` in dark mode, a
lighter one in light mode. Look at Studio in both modes before you're done.

Your own [panes](./panes.md#looking-like-studio) follow the theme when they use
Studio's classes and `--studio-*` properties.

To make a theme by eye, open the
[Studio gallery](https://backstage.unseen.co/playground/shared/studio-gallery/).
It shows every control with the theme you're making, and copies it as JSON.
