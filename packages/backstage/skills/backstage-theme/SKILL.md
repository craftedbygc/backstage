---
name: backstage-theme
description: Restyle Backstage Studio (@unseenco/backstage) to match a brand - accent and pane colours for dark and light mode, corners, fonts, row heights and text size. Use when someone wants Studio themed, rebranded, denser or in their own colours.
---

# Theme Backstage Studio

Read `node_modules/@unseenco/backstage/dist/docs/guide/extend/themes.md` first: it lists every value with its range and default. The type is `StudioTheme` from `@unseenco/backstage/studio`, and its comments say the same. There are no other values, and Studio's `--studio-*` CSS variables and class names aren't a way to theme it: they change between versions.

## Who is it for?

- **People who edit the project:** a theme, as below.
- **Visitors of a public page** (say, sliders to play with an experiment): not a theme. Studio is an AGPL editor and hundreds of kilobytes; don't ship it as a public UI, unless visitors need undo or a switch for variants (`layout: 'details-only'`, `dist/docs/guide/lite/single-pane.md`). Tell the person why, and use `<bs-panel>` from `@unseenco/backstage/controls/elements`, which takes the same theme object: see `dist/docs/guide/build/visitor-panel.md`. For a design it can't reach, write the inputs in the page's own markup on `controls()`: see `dist/docs/guide/build/visitor-controls.md`.

## Steps

1. **Find the brand.** Look in the project for its colours, font and corner radius: CSS custom properties, a Tailwind theme, design tokens. Ask only if there is nothing.

2. **Set as little as possible.** Start with `accent` and `panel`. The other backgrounds follow `panel`, and `keyframe` follows `accent`. Add `radius` and `uiFont` if the brand has a clear one. Leave `danger`, `unsaved` and `success` alone unless they clash with the accent.

   ```ts
   studio.initialize({
     theme: {
       accent: '#5b6cff',
       radius: 4,
       dark: {panel: '#10131c'},
       light: {panel: '#fbfaf7'},
     },
   })
   ```

   - Put backgrounds in `dark` and `light`, not at the top level: `panel` needs to be dark in one and light in the other.
   - With only one of `dark` and `light`, Studio stays in that mode. Do that only for a brand with one look; otherwise add the other, even as `{}`.
   - An accent the same colour as `danger`, `unsaved` or `success` makes them hard to tell apart. Set `keyframe` to another brand colour, or move the clashing one.
   - Studio doesn't load `uiFont`. Use one the page loads already.

3. **Put it in one place.** In `studio.initialize({theme})` it shows from the start and on deployed sites. In `backstage.config.json`, as `settings.theme`, it needs the dev server. One in code replaces the file's. If the project sets `accentHex`, move it into the theme.

4. **Look at it.** Open the page on localhost and read the console: Studio lists values it ignored and text below WCAG AA, with the numbers. Fix each by moving the colour it names, not by leaving the mode out. Then look at both modes (**Settings** → **You** → **Colour mode**), with an object selected and the sequencer open.

## Check

- No theme warnings in the console, in either mode.
- Selected rows, keyframes and the Publish button are easy to find, in dark and in light.
- The theme sits with `studio.initialize()`, so none of it is in the production bundle.
