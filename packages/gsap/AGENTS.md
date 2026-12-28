# AGENTS.md — `@unseenco/backstage/gsap`

Bridge GSAP tweens to Backstage.js **sequence time mode** and, for sheets with `sequenceMode: 'page'`, read-only ScrollTrigger bars. Route modes are still planned — see notes at the end.

## Package layout

| Entry | Purpose |
| --- | --- |
| `@unseenco/backstage/gsap` | Runtime: `registerGsapAnimation`, `attachGsapSequenceBridge`, `configureBackstageGsap`, registry helpers |

Peers: `gsap`, `@unseenco/backstage`; optional `@unseenco/backstage/studio` for authoring.

Studio GSAP UI lives in **`backstage/studio/src/gsap/`** (outline menus, details, highlight) and `backstage/studio/src/panels/SequenceEditorPanel/DopeSheet/` (`Gsap*` clip rows) — not a separate `studio.extend()` package export.

## Typical integration

```ts
import {getProject, onChange, types} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import gsap from 'gsap'
import {
  attachGsapSequenceBridge,
  configureBackstageGsap,
  registerGsapAnimation,
} from '@unseenco/backstage/gsap'

configureBackstageGsap({
  namespace: 'GSAP',
  outlineNamespace: {defaultCollapsed: true},
})

const project = getProject('My Project')
const sheet = project.sheet('Scene')
const tween = gsap.to('.box', {x: 100, duration: 2, paused: true})

registerGsapAnimation(tween, sheet, {label: 'Box move'})
attachGsapSequenceBridge(sheet)
```

Clips are stored as `GsapClipTrack` rows on the outline proxy object (`GSAP/<label>`). Runtime reads them via `sheet.sequence.getGsapClips()` and seeks each animation through its adapter (`adapter.seek()` in `backstage/shared/src/gsap/prepareGsapClipSync.ts`), muted unless `callbacks` is set. A clip's `ease` and `cycleDuration` change what `localProgress` is: convert between a clip's own time and the sequence only with `backstage/shared/src/gsap/gsapClipTime.ts`.

`autoRegisterGsapAnimations()` (`src/autoRegisterGsapAnimations.ts`) picks up paused animations by itself; naming and release code is shared with Anime.js in `backstage/shared/src/autoRegister/`.

User-facing docs: `docs/guide/integrations/gsap.md`.

The pipeline is shared with `packages/animejs` (`backstage/shared/src/animationLibraries/`): registry entries may carry an `adapter`; no adapter means GSAP. Keep GSAP behaviour unchanged when editing shared code. `registerGsapAnimation({callbacks})` runs the animation's own callbacks during sequence playback (off by default).

## Commands

| Task | Command |
| --- | --- |
| Build package | `yarn workspace @unseenco/backstage-gsap run build` |
| Monorepo typecheck | `yarn typecheck` |
| Unit tests | `yarn test packages/gsap backstage/shared/src/gsap backstage/shared/src/animationLibraries backstage/shared/src/autoRegister backstage/studio/src/gsap backstage/shared/src/sequence/trackData.test.ts` |

Register in root `devEnv/cli.ts`, `tsconfig.base.json`, and `devEnv/typecheck-all-projects/tsconfig.all.json` when adding exports.

## v2 notes (partial)

- **Page mode (sequencer):** `project.sheet(id, { sequenceMode: 'page', gsap: true })` — see `docs/guide/integrations/gsap.md`. Playground: `/shared/gsap-page-mode/` (`?scroll=horizontal` or `?scroll=lenis` for the other scrollers).
- **ScrollTrigger (page mode):** `registerGsapScrollTrigger()` / `registerAllGsapScrollTriggers()` — read-only sequencer bars, for triggers on the configured page scroller and axis (`configureBackstageGsap({pageScroll})`; default: document, vertical). Backstage resolves the plugin from `gsap/ScrollTrigger` (or `bindGsapScrollTriggerPlugin()` / `globalThis.ScrollTrigger`).
- **Page / route modes (later):** multiple sequences per route; variant-aware binding.
- Time mode playground: `/shared/gsap-tweens/`
