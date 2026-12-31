---
title: 'studio.initialize() options'
order: 3
---

# studio.initialize() options

**Studio** (`@unseenco/backstage/studio`) is the visual editor. It appears only
when you call `studio.initialize()`, so keep that behind a development check, or
[load it on request](../ship/studio-on-a-live-site.md) on a review site:

```ts
if (import.meta.env.DEV) {
  const { default: studio } = await import('@unseenco/backstage/studio')
  studio.initialize()
}
```

Studio bundles its own React 19, separate from your app's, so it works whatever
React your app uses (or none).

## Options

All are optional.

| Option                   | Type                                         | Default             | Does                                                                                                                                                               |
| ------------------------ | -------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `accentHex`              | `string`                                     | cream               | Studio's accent colour; every other accent colour comes from it. Short for `theme: { accent }`. Also a [project setting](./config-file.md#project-settings).       |
| `theme`                  | `StudioTheme`                                | Studio's own look   | Colours, corners, fonts and sizes ([Themes](../extend/themes.md)). Also a [project setting](./config-file.md#project-settings), which one here replaces.           |
| `collapseOutlineFolders` | `boolean`                                    | `false`             | Start outline folders collapsed, unless [opened or closed](../build/lifecycle.md#outline-folders). Also a [project setting](./config-file.md#project-settings).    |
| `easePresets`            | `Record<string, Ease>`                       | none                | Your own eases for the easing popover, by name ([Your own presets](../studio/easing.md#your-own-presets)). One here hides one of the same name in the config file. |
| `devServer`              | `boolean \| { url?, token? }`                | look on local pages | Where Publish writes state files ([Dev server](../ship/dev-server.md#studio-options)).                                                                             |
| `persistenceKey`         | `string`                                     | `'backstage-0.4'`   | Prefix of the `localStorage` keys Studio keeps edits under.                                                                                                        |
| `usePersistentStorage`   | `boolean`                                    | `true`              | `false` keeps nothing in `localStorage`, for tests and debugging.                                                                                                  |
| `rafDriver`              | `IRafDriver`                                 | core's              | A driver from `createRafDriver()`, shared with `@unseenco/backstage` ([Advanced](../build/advanced.md)).                                                           |
| `mode`                   | `'full' \| 'lite'`                           | `'full'`            | `'lite'` hides sequencing and can't change sequences. Always on in [`studio-lite`](../lite/index.md).                                                              |
| `layout`                 | `'panes' \| 'single-pane' \| 'details-only'` | `'panes'`           | One pane instead of Outline and Details, or only that pane for visitors ([One pane instead of many](../lite/single-pane.md)).                                      |
| `paneAnchor`             | corner or `{ left?, right?, top?, bottom? }` | `'top-right'`       | Where that pane starts ([Where it starts](../lite/single-pane.md#where-it-starts)).                                                                                |
| `tour`                   | `boolean`                                    | `true`              | `false` stops Studio offering its [tour](../studio/index.md#take-the-tour) on someone's first visit. `?backstage-tour` and **Settings** still start it.            |

An `Ease` is a bezier `[x1, y1, x2, y2]`, a spring or a bounce, as in
[`backstage.config.json`](./config-file.md#project-settings).

## API

[Studio API](/api/backstage-studio)
