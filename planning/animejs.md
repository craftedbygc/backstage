# Anime.js and GSAP clips

Read this before GSAP or Anime.js work. `@unseenco/backstage/animejs` is on par
with `@unseenco/backstage/gsap`; everything here is built except "To discuss".
Researched against animejs 5.1.0 and 4.5.0.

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

## Rules

- **Suppressed callbacks.** `onUpdate`, `onComplete` and `.call()` run as the
  playhead moves only with `callbacks: true` at registration.
- **Clips sharing a target.** A clip that hasn't started must not write its
  start value over the one playing. Before a clip's first play, each target
  shows the start of its earliest clip, whatever the creation order.
- **Auto-registration** is opt-in and only takes animations created paused
  (`autoplay: false` / `paused: true`), because registering pauses them. It has
  to run on the live site too, or placed clips would not play there. Clips are
  found again by id, so an animation without its own `id` can lose its clip when
  the code around it changes.
- **Labels and inner parts** are read from the live animation (`readLabels`,
  `readParts`), never saved.
- **Clip easing** is saved on the track as `ease: [x1, y1, x2, y2]`, with both
  `y` values between 0 and 1. It bends the clip's time, so it can't play past
  its start or end and always has an inverse. Child bars, labels and parts go
  through that inverse.
- **Infinite loops** repeat when resized; the clip saves `cycleDuration`, one
  cycle in sequence units. A clip saved without it still stretches, and its
  first resize sets it to the clip's length at that point. Animations with a set
  number of repeats always stretch.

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

## To discuss

Claude's pick for each is in italics; Ash hasn't decided.

- **Editing values, not only timing.** Backstage would store overrides and apply
  them to the live animation on load, so the code stays in charge of everything
  that isn't overridden. _No pick._
- **Animating Backstage props with Anime.js.** `registerAdapter()` lets Anime.js
  animate non-DOM targets, so a sheet object could be a target. _Pick: wait for
  a use case._
- **Public adapter API.** The same contract would fit Motion, Lottie, native
  `Animation` and `<video>`. _Pick: keep it private until a third library proves
  the shape._
- **Draggable, Animatable, Layout.** Draggable and Animatable react to input, so
  they have no place on a timeline. `createLayout()` returns a timeline, which
  may already register. _Pick: test Layout, leave the others._

Rejected by Ash: converting clips to Backstage keyframes, because the GSAP or
Anime.js code would then have to be swapped out by hand.
