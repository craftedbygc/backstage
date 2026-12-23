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

| Package | Unminified | Minified (published `dist`) | vs full studio |
| --- | ---: | ---: | ---: |
| `@unseenco/backstage/studio` | ~4477 KiB | ~1910 KiB | — |
| `@unseenco/backstage/studio-lite` | ~3719 KiB | **~1610 KiB** | **~16% smaller (~300 KiB)** |

### Excluded from the lite import graph (esbuild stubs)

The lite bundle replaces full-only modules with stubs (`backstage/devEnv/studioLiteEsbuildStubs.ts`):

- **Sequence editor UI** — entire `panels/SequenceEditorPanel/` tree except `sequenceEditLimits`, `whatPropIsHighlighted`, and `graphEditorColors` (dope sheet, graph editor, playback controls, GSAP sequencer rows, playhead, markers, etc.)
- **Sequenced prop UI** — `getNearbyKeyframesOfTrack`, `NextPrevKeyframeCursors`, `GsapClipSequenceIndicator`
- **Playback shortcuts** — `sequencePlayback` (space-to-play)
- **GSAP authoring UI** — `gsapOutlineMenuItems`, `GsapReadOnlyDetailsPanel`

Runtime behavior still uses `isBackstageLiteStudio()` to block sequencing state edits and hide timeline toolbar controls.
