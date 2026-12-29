---
title: Backstage Lite
order: 1
---

# Backstage Lite

**Backstage Lite** is a smaller Backstage.js for apps that ship **static
values** and **per-sheet variants**, with no timelines or playback. You edit
layout and design values in Studio, export JSON, and apply the values from
`onValuesChange`. To use it, [set it up](./setup.md). Studio can also be
[one small pane](./single-pane.md), for you or for your visitors.

This page runs on Lite, with `studio-lite` around it. Change the card, or click
**night** in the outline to see its other variant:

<Demo name="backstage-lite" panes="outline,details" select="Card page::Card" />

## Packages

| Entry point                       | Licence       | Role                                                                           |
| --------------------------------- | ------------- | ------------------------------------------------------------------------------ |
| `@unseenco/backstage/core-lite`   | Apache-2.0    | Production runtime: projects, sheets, objects, prop types, values and variants |
| `@unseenco/backstage/studio-lite` | AGPL-3.0-only | Development editor: outline, details, variants, export. Uses `core-lite`.      |

Both are subpaths of the one `@unseenco/backstage` package.
[Three.js](./three-js.md) works with them too, with two aliases in your bundler.

## Choosing lite or full

| Need                                                                                                 | Full                                    | Lite                     |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------ |
| Keyframes, `sheet.sequence.play()`, scrubbing                                                        | Yes                                     | No                       |
| [Animation clips](../studio/animation-clips.md), GSAP and Anime.js                                   | Yes                                     | No                       |
| [Camera paths](../studio/camera-paths.md)                                                            | Yes                                     | No                       |
| Page scroll and other [sequence modes](../build/scroll.md)                                           | Yes                                     | No                       |
| Static values and JSON export                                                                        | Yes                                     | Yes                      |
| [Variants](../build/variants.md) per sheet                                                           | Static values and timelines per variant | Static values only       |
| [Shared objects](../build/shared-objects.md), [objects made in Studio](../build/object-factories.md) | Yes                                     | Yes                      |
| [Coding agents](../agents/index.md) editing values in Studio                                         | Yes                                     | Yes (static values only) |

Lite suits interfaces where you tune spacing, colours, copy and layout per
breakpoint, and Three.js scenes where transforms and materials are set, not
animated. Use full Backstage for timelines and scroll-driven work. You can
[move from Lite to full](./upgrading.md) later: the state file stays the same.

## Bundle size

Lite leaves sequence interpolation, easing, playback, clips, scroll drivers and
the sequence editor out of the bundle, not just switched off, and CI fails if
any of it comes back. In version 0.8.1-dev.3, the published `core-lite` file is
about 45 KiB minified and gzipped against 55 KiB for core, and `studio-lite`
about 590 KiB against 675 KiB.

## What works the same

- Project ids, object keys, prop types and the state JSON. Lite state is a
  subset of full state.
- Static values on objects and
  [sheet props](../build/sheets.md#sheet-level-props).
- Studio's outline, details, transactions, extensions and export
  (`createContentOfSaveFile`). Sequence data already in a project is kept
  untouched in what you export.

## What to watch for

- `sheet.sequence` exists so that code type-checks, but does nothing: `position`
  is 0 and `play()` is a no-op.
- The list of variants isn't stored in the JSON. Call
  `declareSequenceVariants([...])` with the same ids in your app, then
  `setActiveSequenceVariant()` when the breakpoint or setting changes. The
  variants' values are in the JSON.

## API reference

[@unseenco/backstage/core-lite API](/api/backstage-core-lite)
