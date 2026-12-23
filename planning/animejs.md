# Anime.js support

Goal: `@unseenco/backstage/animejs`, on par with `@unseenco/backstage/gsap`,
plus the improvements to GSAP that turned up on the way. Researched against
animejs 5.1.0 (released December 2026) and 4.5.0 by reading the source and
running both.

## How the libraries differ

|                        | GSAP                           | Anime.js                                                | What we do                                                 |
| ---------------------- | ------------------------------ | ------------------------------------------------------- | ---------------------------------------------------------- |
| Time unit              | seconds                        | ms, or seconds with `engine.timeUnit = 's'`             | adapters speak seconds                                     |
| Drive to a time        | `totalTime(t, suppressEvents)` | `seek(t, muteCallbacks)`                                | `adapter.seek`                                             |
| Infinite repeat        | total duration of 1e10 s       | total duration of 1e12 ms                               | one cycle                                                  |
| Child position         | `startTime()` read and write   | no public API; `_offset`                                | write `_offset`, then recompute the length                 |
| Child length           | `duration(d)`                  | read-only in v5; `stretch(d)` in both                   | `stretch`, which also scales the delay                     |
| Child delay            | folded into `startTime()`      | separate `_delay`                                       | the bar starts after the delay                             |
| Tween params           | kept on `vars`                 | not kept; only the parsed tweens                        | describe from tweens (`x: 0 → 100`)                        |
| Timeline children      | tweens, timelines              | animations, timers, calls, sets, synced animations      | show those with a length                                   |
| Start values           | read at first render           | read at creation                                        | document it                                                |
| Two tweens on one prop | no conflict unless `overwrite` | the newer one takes the prop (`composition: 'replace'`) | v5 hands it back on `seek`; v4 needs `composition: 'none'` |
| Native (WAAPI)         | none                           | `waapi.animate()`, same control API                     | supported by the same adapter                              |
| Scroll                 | ScrollTrigger                  | `onScroll()` ScrollObserver                             | read-only bars in page mode                                |
| Clock                  | `gsap.ticker` drives Backstage | `engine.update(time)` can be driven                     | Backstage drives the engine                                |

## Design

One clip pipeline, one adapter per library
(`backstage/shared/src/animationLibraries/types.ts`).

- The adapter travels on the registry entry, so core and Studio gain no Anime.js
  code. No adapter means GSAP, which keeps older `@unseenco/backstage/gsap`
  builds working.
- The saved track type stays `GsapClipTrack`, so existing `state.json` files
  need no migration. Anime.js clips add `library: 'animejs'`.
- Internal `Gsap*` names stay for now. Renaming ~2,300 mentions would bury this
  change.
- Peer range `animejs >=4.2.0 <6`, unit-tested on both majors.

## Work

All four are built.

1. **Adapter layer** (shared, core, Studio): GSAP adapter, registry, sync, clip
   creation, details panel, badges and labels, several namespaces, `library` in
   the state schema, AI tools and merge text.
2. **`packages/animejs`**: adapter, `registerAnimeAnimation`,
   `unregisterAnimeAnimation`, `attachAnimeSequenceBridge`,
   `configureBackstageAnime`, `bindAnimeEngineToRafDriver`, packaging.
3. **`registerAnimeScrollObserver`**: `onScroll()` as read-only bars in page
   mode.
4. **Docs and playground demo**, compat fixture.

## GSAP improvements that come with it

- **Clips sharing a target.** A clip that hasn't started no longer writes its
  start value over the clip that is playing. Reproduced: two chained tweens on
  one prop showed 0 through the whole first clip.
- **Repeats.** `repeat: 2` played one cycle over the whole clip (`progress()`
  covers one cycle, the clip length covers all). `repeat: -1` made a clip 1e10
  seconds long. Both fixed.
- **Nested timelines** show as a child bar. A timeline containing only timelines
  was treated as a tween.
- **Callbacks.** `callbacks: true` at registration lets `onUpdate`, `onComplete`
  and `.call()` run as the playhead moves. They have always been suppressed.

- **Start values.** Before a clip's first play, each target shows the start of
  its earliest clip, whatever order the animations were created in.

## Second round

Decided 23 December 2026: items 1, 2, 3, 5 and 6 below, plus the known gaps.
Item 4 is dropped. All of it is built.

- **Auto-registration** is opt-in and only takes animations created paused
  (`autoplay: false` / `paused: true`), because registering an animation pauses
  it. It also has to run on the live site, or placed clips would not play there.
  Clips are found again by id, so an animation without its own `id` can lose its
  clip when the code around it changes.
- **Labels and inner parts** are read from the live animation (`readLabels`,
  `readParts`), never saved.
- **Clip easing** is saved on the track as `ease: [x1, y1, x2, y2]`, a CSS cubic
  bezier with both `y` values between 0 and 1. It bends the clip's time, so it
  can't play past its start or end and always has an inverse. Child bars, labels
  and parts go through that inverse and stay where things really happen.

- **Infinite loops** repeat when resized. The clip saves `cycleDuration`, the
  length of one cycle in sequence units, and new clips get it when they are
  added. While dragging, the edge snaps to whole cycles, and the bar has a mark
  at each repeat. The speed is changed with a "cycle length" field. A clip saved
  without `cycleDuration` still stretches; the first resize sets it to the
  clip's length at that point, so its speed doesn't jump. Animations with a set
  number of repeats keep stretching.

## Known gaps

- The details panel shows an Anime.js spring without its settings, and
  `cubicBezier()`, `linear()` and `irregular()` as "custom": Anime.js keeps only
  the function.
- Children of a ScrollTrigger or scroll observer can't be unfolded to their
  inner timing, and neither can a timeline nested in another one.
- Resetting a child shrinks the clip in proportion. A clip that was already
  stretched before the child made its timeline longer ends up shorter than it
  was, since its old length isn't saved.
- In a stretched, eased or looping clip the other bars can shift when a retimed
  child is dropped, because the timeline's new length is only applied then.
- Clips are left out of remote version merges, as they already were for GSAP.
  Fixed separately on `worktree-adoring-goldberg-b7c021`.

## To discuss

My pick for each is in italics.

Items 1, 2, 3, 5a and 6 are decided; see "Second round". The numbers are kept.

- **4. Convert to keyframes.** _Dropped by Ash._ The keyframes would replace the
  GSAP or Anime.js code, which then has to be swapped out by hand.
- **5b. Springs as a Backstage keyframe easing.** Needs a new keyframe type, as
  springs are not beziers. _Pick: a separate change._
- **7. Editing values, not only timing.** Backstage would store overrides and
  apply them to the live animation on load, so the code stays in charge of
  everything that isn't overridden. _Open again now that 4 is dropped; no pick._
- **8. Animating Backstage props with Anime.js.** `registerAdapter()` lets
  Anime.js animate non-DOM targets, so a sheet object could be a target. _Pick:
  wait for a use case._
- **9. Public adapter API.** The same contract would fit Motion, Lottie, native
  `Animation` and `<video>`. _Pick: keep it private until a third library proves
  the shape._
- **10. Draggable, Animatable, Layout.** Draggable and Animatable react to
  input, so they have no place on a timeline. `createLayout()` returns a
  timeline, which may already register. _Pick: test Layout, leave the others._
