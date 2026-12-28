---
title: 'Anime.js'
order: 8
---

# Anime.js

`@unseenco/backstage/animejs` puts **Anime.js** animations, timelines, timers
and `waapi.animate()` animations on a Backstage sheet. Register them at runtime,
then place them on the sequence like keyframed props. It works with Anime.js
**v4 (4.2 and later) and v5**. In **page mode**, `onScroll()` observers show as
read-only bars.

It works like the [GSAP extension](./gsap.md). Studio support is **built into**
`@unseenco/backstage/studio`: you do not call `studio.extend()`. Editing the
clips is covered in [Animation clips](../studio/animation-clips.md).

<Demo name="animejs-timelines" panes="sequencer" />

## Install

```bash
npm install @unseenco/backstage animejs
```

Peer dependencies: `animejs` (`>=4.2.0 <6`) and `@unseenco/backstage`.
`@unseenco/backstage/studio` is optional at runtime but required for authoring.

## Quick start (time mode)

1. **`configureBackstageAnime()`**: outline namespace for the proxy objects
   (default `Anime.js`).
2. **`registerAnimeAnimation()`**: bind an animation or timeline to a sheet. It
   is paused, and gets an outline entry under `Anime.js / …`.
3. **`attachAnimeSequenceBridge(sheet)`**: drive registered animations from the
   sequence playhead. `animejs: true` on the sheet does this for you.
4. In Studio: **Add to sequence at playhead** on an Anime.js outline object.

```ts
import { animate, createTimeline } from 'animejs'
import { getProject } from '@unseenco/backstage'
import {
  configureBackstageAnime,
  registerAnimeAnimation,
} from '@unseenco/backstage/animejs'

configureBackstageAnime({ outlineNamespace: { defaultCollapsed: false } })

const sheet = getProject('My project').sheet('Main', { animejs: true })

const move = animate('.box', { x: 100, duration: 1000, autoplay: false })
registerAnimeAnimation(move, sheet, { label: 'Box move' })

const intro = createTimeline({ autoplay: false })
  .add('.title', { opacity: [0, 1], duration: 400 })
  .add('.box', { y: [20, 0], duration: 600 }, 200)
registerAnimeAnimation(intro, sheet, { label: 'Intro' })
```

Durations in Studio are in **seconds**, whichever time unit Anime.js uses
(`engine.timeUnit`).

### Anime.js as the master clock

Anime.js runs its own loop. To drive it from the Backstage rAF driver instead,
call `bindAnimeEngineToRafDriver()` after `setCoreRafDriver()`:

```ts
import { createRafDriver, setCoreRafDriver } from '@unseenco/backstage'
import { bindAnimeEngineToRafDriver } from '@unseenco/backstage/animejs'

const rafDriver = createRafDriver({ name: 'main' })
setCoreRafDriver(rafDriver)
const unbind = bindAnimeEngineToRafDriver(rafDriver)
// later: unbind() hands the loop back to Anime.js
```

Something still has to call `rafDriver.tick()` each frame. Each tick then also
calls `engine.update()`. A binding replaces the previous one.

## What can be registered

| Kind               | Notes                                                                               |
| ------------------ | ----------------------------------------------------------------------------------- |
| `animate()`        | One row. A property tweened on several targets shows as "varies by target".         |
| `createTimeline()` | Children show as rows you can move and resize. Timelines added with `.sync()` nest. |
| `createTimer()`    | A time span with no properties.                                                     |
| `waapi.animate()`  | Seekable like the others. Infinite loops show as one cycle.                         |

Animations are **paused** on registration so Backstage can set the time while
scrubbing and playing. If an animation has `persist`, it is turned on, so the
end state stays after the animation finishes.

**Repeats.** A finite `loop` is part of the length. An infinite `loop`
(`loop: true`) shows as **one cycle**. A timeline with an infinite child is as
long as its longest cycle.

## registerAnimeAnimation

```ts
registerAnimeAnimation(animation, sheet, {
  label: 'UI / Panel show',
  id: 'optional-stable-id',
  defaultDuration: 0.5,
  callbacks: false,
  onRebuildTimeline: () => rebuiltTimeline,
})
```

| Option                  | Purpose                                                                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **`label`**             | Shown after the namespace; `/` segments nest in the outline. Falls back to the animation's `id`, then `Anime.js animation`. |
| **`id`**                | Stable clip id on the sheet object. Re-registering with the same id updates the entry.                                      |
| **`defaultDuration`**   | Clip length when first added to the sequence, in seconds (percent in page mode).                                            |
| **`callbacks`**         | Run the animation's own `onUpdate`, `onComplete` and so on while the sequence plays it. Off by default.                     |
| **`onRebuildTimeline`** | Rebuild callback when child timing edits cannot be applied in place.                                                        |
| **`namespace`**         | Outline folder for this animation, instead of the configured one.                                                           |

### Callbacks

By default Backstage seeks the animation silently, so scrubbing never fires side
effects. With **`callbacks: true`**, callbacks fire as Anime.js fires them for
the same seek. Scrubbing backwards or jumping can then fire them repeatedly or
out of order.

### Start values

Anime.js reads **start values when an animation is created**, not when it first
plays. Two clips that animate the same property one after the other both start
from the value the target had at creation, unless you give explicit `from`
values (`x: [100, 300]`) or put the steps in one timeline.

On **v4**, separate animations on one property also cancel each other (the newer
one takes the property). Create them with `composition: 'none'`.

## Page mode and scroll observers

Enable page mode and the bridge together:

```ts
const sheet = getProject('My project').sheet('Main', {
  sequenceMode: 'page',
  animejs: true,
})
```

Core scroll wiring (`configureBackstagePageScroll`, Lenis, custom drivers,
overflow elements) is in [Sheet sequence modes](../build/scroll.md#page-mode).
In page mode, clip `defaultDuration` is in **percent** (10 if omitted).

### onScroll()

`registerAnimeScrollObserver()` shows an `onScroll()` observer as a **read-only
bar** on the page-mode sequencer, under `Anime.js / ScrollObservers / <label>`.
The bar spans the scroll distance between the observer's `enter` and `leave`. If
the observer drives an animation or timeline, its children show as rows under
the bar. An observer with callbacks only is a plain bar. Anime.js still does the
scrolling; there is nothing to edit.

```ts
import { animate, onScroll } from 'animejs'
import { registerAnimeScrollObserver } from '@unseenco/backstage/animejs'

const observer = onScroll({
  target: '.hero',
  enter: 'top top',
  leave: 'bottom top',
  sync: true,
})
animate('.hero h1', { y: -100, autoplay: observer })

registerAnimeScrollObserver(observer, sheet, { label: 'Hero' })
```

- Options are `label` (required), `id` (defaults to the observer's `id`) and
  `namespace`.
- Anime.js measures an observer **one frame after** you create it. You can
  register right away; the bar appears with the first measurement and follows
  resizes.
- The sheet must use `sequenceMode: 'page'`, or registration throws.
- The observer's **container and axis** must match the page scroll (default: the
  window, vertical). For a scroll container or horizontal scroll, set the same
  on both sides: `configureBackstageAnime({ pageScroll: { scroller, axis } })`,
  which is the same setting as `configureBackstageGsap({ pageScroll })`. An
  observer on a different container or axis is not registered.
- Details in Studio show `enter`, `leave`, `sync`, the axis, the container and
  the linked animation.
- There is no `registerAll`: Anime.js has no list of observers.

Remove one with `unregisterAnimeScrollObserver(sheet, { id })`. `sheet.unload()`
and `sheet.detachObject()` clear them too
([Runtime lifecycle](../build/lifecycle.md)).

## Registering automatically

`autoRegisterAnimeAnimations(sheet)` registers animations as they are created,
so you do not call `registerAnimeAnimation()` for each one. It is opt in. Call
it once at startup, before the animations are created:

```ts
import { animate } from 'animejs'
import {
  attachAnimeSequenceBridge,
  autoRegisterAnimeAnimations,
} from '@unseenco/backstage/animejs'

attachAnimeSequenceBridge(sheet)
const stop = autoRegisterAnimeAnimations(sheet)

animate('.box', { x: 100, autoplay: false, id: 'box-move' })
```

- Only animations and timelines created **paused** (`autoplay: false`) are
  taken, because registering pauses them. Scroll-driven ones
  (`autoplay: onScroll()`), timeline children and animations you registered by
  hand are left alone. If you register one by hand later, that registration
  replaces the automatic one.
- **Give animations an `id`.** It becomes the name, and placed clips are found
  again by name. Without an `id` the name is built from the target and the
  animated properties (`.box x, rotate`), so a clip can lose its animation when
  that code changes.
- `createTimer()` and `waapi.animate()` are not seen: register them by hand.
- `revert()` and `cancel()` (also `scope.revert()`) remove the registration and
  its outline object, so the same code running again gets the same name. An
  animation that a newer one took over on the same property (an in and out pair)
  stays registered.
- It also works in production builds, where placed clips need their animation
  registered to play.
- Options: `filter(animation)` narrows what is taken, `namespace` and
  `callbacks` work as in `registerAnimeAnimation()`.
- `stop()` ends pickup. What was registered stays.
- It uses an undocumented Anime.js hook (`globals.editor`). If Anime.js' own
  editor has taken it, or the version has no hook, Backstage logs one warning
  and steps aside.

## Unregistering

```ts
import {
  registerAnimeAnimation,
  unregisterAnimeAnimation,
} from '@unseenco/backstage/animejs'

const { id } = registerAnimeAnimation(move, sheet, { label: 'Box move' })
// later
unregisterAnimeAnimation(sheet, { id })
```

## configureBackstageAnime

```ts
configureBackstageAnime({
  namespace: 'Anime.js',
  outlineNamespace: { defaultCollapsed: false },
  pageScroll: { scroller: null, axis: 'vertical' },
})
```

Returns `{ reset }` to restore the previous config. `getBackstageAnimeConfig()`
returns the current settings.

## Easing a clip

Right-click a clip and pick **Edit easing**, or use **easing** in its details,
to ease the whole clip on top of the eases inside the animation. The curve can't
go past the clip's start or end, so springs, bounces, elastic, hold and back
aren't available. The child rows of a timeline move to where they really play.
**Linear** (or **Reset to original state**) removes the easing.

## Looping clips

A clip of an animation with `loop: true` repeats when you make it longer, and
keeps its speed. While you drag, the edge snaps to whole cycles, and the bar has
a mark at each repeat. Change the speed with **cycle length** in the clip's
details. The child rows of a timeline show its first cycle. Clips with a set
number of loops still stretch.

## Labels and inner timing

The labels of a timeline (`.label()`) show as small marks on its clip, and
dragged clips, children and keyframes snap to them. Hover a mark to see its
name. A label moves with the child it was written beside when you retime that
child. An animation with a stagger or keyframes can be unfolded to see when each
target or property moves. Both are read from your code, so you change them
there. An animation shows at most 20 rows.

## Not supported

- **Draggable** and **Animatable**: they react to pointer input and `Animatable`
  values are set by your code, so there is nothing to place on a timeline.

## Production bundles

Ship `@unseenco/backstage/animejs` and `@unseenco/backstage`. Omit
`@unseenco/backstage/studio`. Anime.js stays a normal dependency.

## API reference

[@unseenco/backstage/animejs API](/api/backstage-animejs)
