# Backstage Lite

**Backstage Lite** is a smaller Backstage.js stack for apps that ship **static prop values** and **sheet-level variants**, without timelines, keyframes, or sequence playback in production.

Use it when you author layout and design tokens in Studio, export JSON, and drive the page from `onValuesChange`—not when you need scrubbable timelines or GSAP/scroll sequences.

## Packages

| Entry point (in `@unseenco/backstage`) | License | Role |
| --- | --- | --- |
| [`@unseenco/backstage/core-lite`](https://www.npmjs.com/package/@unseenco/backstage) | Apache-2.0 | Production runtime: projects, sheets, objects, prop types, static + variant value resolution, `onValuesChange` / `val`. |
| [`@unseenco/backstage/studio-lite`](https://www.npmjs.com/package/@unseenco/backstage) | AGPL-3.0-only | Dev-time editor: outline, details, variants, export. Peers `core-lite`. |

[`@unseenco/backstage/threejs`](/guide/extensions/threejs.md) works with Lite too, with [two aliases](./three-js.md#alias-core-and-studio) in your bundler.

Quick API notes live in the package READMEs under `backstage/core-lite/` and `backstage/studio-lite/` in the monorepo. This guide is the narrative walkthrough.

## Bundle size

Sizes are measured with esbuild (dataverse external). Reproduce from the monorepo after `yarn workspace backstage build:js`:

```bash
BACKSTAGE_LITE_LOG_BUNDLE_SIZES=1 yarn workspace backstage build:js
```

| Package | Unminified | Minified | Minified + gzipped | vs full (gzipped) |
| --- | ---: | ---: | ---: | ---: |
| `@unseenco/backstage` | ~358 KiB | ~159 KiB | ~50 KiB | — |
| `@unseenco/backstage/core-lite` | ~235 KiB | ~105 KiB | ~32 KiB | ~36% smaller |
| `@unseenco/backstage/studio` | ~4463 KiB | ~1906 KiB | ~678 KiB | — |
| `@unseenco/backstage/studio-lite` | ~3519 KiB | ~1521 KiB | ~564 KiB | ~17% smaller |

Lite builds **exclude** sequence interpolation, easing, playback controllers, animation clips, GSAP/scroll drivers, and the full sequence editor UI from the bundle—not merely disabled at runtime. CI fails if any of it comes back.

## What lite does

- Same project id, object keys, prop schemas, and **`OnDiskState`** JSON shape as full Backstage (lite state is a valid subset).
- **Static overrides** on objects and [sheet-level props](../manual/sheets.md#sheet-level-props).
- **Sheet variants** via `declareSequenceVariants` / `setActiveSequenceVariant`—static override layers only ([Variants](./variants.md)).
- [Shared objects](../manual/shared-objects.md) and [objects made in Studio](../manual/created-objects.md).
- Studio-lite: outline, details, transactions, extensions, export (`createContentOfSaveFile`). Sequence data already in a project is kept, untouched, in what you export.
- Upgrade later by swapping packages; same `{ state }` loads in full Studio ([Upgrading to full](./upgrading-to-full.md)).

## What lite does not do

- Keyframes, sequenced props, or the Sequence Editor ([Sequences](../manual/sequences.md)).
- `sheet.sequence.play()`, scrubbing, [animation clips](../manual/animation-clips.md), GSAP and Anime.js clips, or [sheet sequence modes](../manual/sheet-modes.md) (page scroll, etc.).
- Persisting the variant **manifest** in JSON—apps must call `declareSequenceVariants([...])` with the same ids after deploy (variant static data *is* in JSON).

`sheet.sequence` exists for API compatibility but is an inert stub (`position` 0, `play()` no-op).

## Next steps

- [Choosing lite or full](./choosing-lite-or-full.md)
- [Getting started](./getting-started.md)
- [Variants](./variants.md)
- [Three.js](./three-js.md)

## API reference

[@unseenco/backstage/core-lite API](/api/backstage-core-lite)
