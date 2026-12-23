# AGENTS.md — `@unseenco/backstage/animejs`

Bridge Anime.js animations, timelines, timers and `waapi.animate()` animations
to Backstage.js **sequence time mode**. Same pipeline as `packages/gsap`; the
only library-specific code is `src/animeAdapter.ts`, which implements
`AnimationLibraryAdapter` (`backstage/shared/src/animationLibraries/types.ts`)
and travels on the registry entry.

## Layout

| File                                   | Purpose                                                                                                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/animeAdapter.ts`                  | Reads and drives Anime.js instances (v4 and v5), in seconds                                                                                                                        |
| `src/nameEase.ts`                      | Names an ease function for the details panel by comparing its curve with the ones in `eases`                                                                                       |
| `src/waapiDetails.ts`                  | Reads timing, keyframes and eases from the native animations behind `waapi.animate()`                                                                                              |
| `src/registerAnimeAnimation.ts`        | Pauses the animation, creates the `Anime.js/<label>` outline object, registers it                                                                                                  |
| `src/autoRegisterAnimeAnimations.ts`   | Opt-in auto-registration: sets `globals.editor` (v4 and v5), registers paused animations on a microtask; shared naming and release code is in `backstage/shared/src/autoRegister/` |
| `src/unregisterAnimeAnimation.ts`      | Removes one registration                                                                                                                                                           |
| `src/config.ts`                        | `configureBackstageAnime` (outline namespace, `pageScroll` via core's `configureBackstagePageScroll`)                                                                              |
| `src/attachAnimeSequenceBridge.ts`     | Core's bridge under an Anime.js name                                                                                                                                               |
| `src/bindAnimeEngineToRafDriver.ts`    | Runs `engine.update()` from a Backstage rAF driver                                                                                                                                 |
| `src/registerAnimeScrollObserver.ts`   | Registers an `onScroll()` observer as a read-only page-mode bar                                                                                                                    |
| `src/unregisterAnimeScrollObserver.ts` | Removes one scroll observer and restores its `onResize`                                                                                                                            |
| `src/scrollObserverSurface.ts`         | Live facade giving an observer the shape of a ScrollTrigger (`start`, `end`, `scroller`, `trigger`, `animation`, `vars`)                                                           |

Peers: `animejs` (`>=4.2.0 <6`), `@unseenco/backstage`. `animejs` stays external
in the build.

## Things to know

- Anime.js has no public API for a child's position, so the adapter reads
  `_offset`, `_delay`, `_head`/`_next` and writes `_offset` plus `stretch()`. v5
  stores milliseconds in `_`-fields; v4 stores the current time unit
  (`engine.timeUnit`). Check both before touching it.
- Tests run every adapter test against both majors: `animejs` (v5) and the
  `animejs-v4` alias (`npm:animejs@^4.5.0`), through
  `createAnimeAdapter(engine)`.
- Anime.js reads start values at creation. Two clips on one property need
  explicit `from` values or one timeline; v4 also needs `composition: 'none'`
  for separate animations on one property. Both are covered by tests.
- Scroll observers reuse the ScrollTrigger registry and Studio rows. The
  registry entry holds the facade as `scrollTrigger`, plus
  `scrollObserver: true` (animation optional, unmeasured start/end gives a
  placeholder) and `remeasure` (called before layouts are re-read). Anime.js
  measures an observer a frame after creation, so registration retries per frame
  and also hooks `observer.onResize`. `updateBounds()` seeks the linked
  animation to 0 and back, so only call it through `remeasure`.
- Studio: `GsapScrollTriggerLayoutSync` refreshes layouts; the badge reads `SO`
  for Anime.js.
- Auto-registration swaps `globals.editor` for a hook with `addAnimation`,
  `addTimeline`, `addTimelineSync` and a pass-through `createTweak` (v5's
  `makeTweakable` calls it unconditionally). Each hook call nulls the slot, runs
  the real `animate()` / `createTimeline()`, and puts the slot back. Other hooks
  stay absent on purpose: Anime.js checks them for existence.
- A newer animation on the same property sets `_cancelled` on the older one, as
  `cancel()` does. Only a takeover also flags its tweens (`_isOverridden` in v5,
  `_isOverlapped` in v4); `isTakenOver()` uses that to keep it registered.
- Don't pass the `animejs` namespace object to anything at module level: it
  keeps all of Anime.js in every app's bundle.
- Not supported: Draggable and Animatable (they react to input).

## Commands

| Task               | Command                                                |
| ------------------ | ------------------------------------------------------ |
| Build package      | `yarn workspace @unseenco/backstage-animejs run build` |
| Unit tests         | `yarn test packages/animejs`                           |
| Monorepo typecheck | `yarn typecheck`                                       |

Registered in root `devEnv/cli.ts`, `tsconfig.base.json`,
`devEnv/typecheck-all-projects/tsconfig.all.json`, `packages/backstage`
(exports, peers, `devEnv/assemble.ts`) and the docs API scripts.
