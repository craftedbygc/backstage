# `@unseenco/backstage/studio-lite`

AGPL dev-time editor for static prop authoring and export. No sequence editor, keyframes, or “Sequence this prop”.

Built from `backstage/studio/src` with `__BACKSTAGE_LITE__` and published from `dist/` (copied from `backstage/studio/dist/index-lite.*` during `yarn workspace backstage build`).

Peers `@unseenco/backstage/core-lite`.

```ts
import studio from '@unseenco/backstage/studio-lite'

studio.initialize()
```

Optional on full studio for dogfooding: `studio.initialize({ mode: 'lite' })`.

## Bundle size

Run from the monorepo root after `yarn workspace backstage build:js`:

```bash
BACKSTAGE_LITE_LOG_BUNDLE_SIZES=1 yarn workspace backstage build:js
```

Published `dist/index.js` is **minified** (same as full studio). Esbuild also prints unminified/minified comparison for `index.js`:

| Package | Unminified | Minified (published `dist`) | Minified + gzipped | vs full studio (gzipped) |
| --- | ---: | ---: | ---: | ---: |
| `@unseenco/backstage/studio` | ~4463 KiB | ~1906 KiB | ~678 KiB | — |
| `@unseenco/backstage/studio-lite` | ~3519 KiB | **~1521 KiB** | ~564 KiB | **~17% smaller** |

### What the lite bundle leaves out

The build replaces each `isBackstageLiteStudio()` call with `true` (`backstage/devEnv/foldLiteChecks.ts`), so esbuild drops the full-only branches and what they import:

- **Sequence editor UI**: `panels/SequenceEditorPanel/`, with playback controls and shortcuts
- **Sequenced prop UI**: keyframe cursors, "Sequence this prop", animation clips
- **Sequence state editors**: `store/sequenceEditors/` (`stateEditors…sequence` is `undefined` in Lite)
- **GSAP and Anime.js UI**, easing and ease presets
- **Agent tools** that animate (their definitions stay, to say why they don't work here)

esbuild only drops the branch of an `if`, `?:`, `&&` or `||`, not the code after an early `return`. `backstage/devEnv/checkLiteBundles.ts` runs in CI and fails if sequencing code gets back in.

Sequence data already in a project is kept as it is, in Studio and in exports.
