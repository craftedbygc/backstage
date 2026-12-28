---
title: GSAP
order: 7
---

# GSAP

`@unseenco/backstage/gsap` puts **GSAP** tweens and timelines on a Backstage
sheet. You write them in code and register them; in Studio you place them on the
sequence as clips, beside keyframes, and move, resize and ease them (see
[Animation clips](../studio/animation-clips.md)). In **page mode**,
ScrollTriggers show as read-only bars. Studio support is built in: you don't
call `studio.extend()`.

<Demo name="gsap-tweens" panes="sequencer" />

## Install

```bash
npm install @unseenco/backstage gsap
```

Peer dependencies: `gsap` (≥3), `@unseenco/backstage`.
`@unseenco/backstage/studio` is optional at runtime but required for authoring.

## Quick start (time mode)

Typical setup:

1. **`configureBackstageGsap()`** — outline namespace for proxy objects (default
   `GSAP`).
2. **`registerGsapAnimation()`** — bind a paused tween or timeline to a sheet;
   creates outline entries under `GSAP / …`.
3. **`attachGsapSequenceBridge(sheet)`** — drive registered animations from the
   sequence playhead.
4. In Studio — **Add to sequence at playhead** on a GSAP outline object (its
   context menu in the outline, or the button in the details panel).

```ts
import gsap from 'gsap'
import { getProject } from '@unseenco/backstage'
import {
  attachGsapSequenceBridge,
  registerGsapAnimation,
} from '@unseenco/backstage/gsap'

if (import.meta.env.DEV) {
  const { default: studio } = await import('@unseenco/backstage/studio')
  studio.initialize()
}

const sheet = getProject('My project').sheet('Main')
attachGsapSequenceBridge(sheet)

const tween = gsap.to('.box', { x: 100, duration: 1, paused: true })
registerGsapAnimation(tween, sheet, { label: 'Box move' })
```

In production, pass your published state to `getProject()` and play the sheet
with `sheet.sequence.play()`: placed clips play with it. More on time mode in
[Scroll](../build/scroll.md#time-mode).

### GSAP as the master clock

GSAP and Backstage each run a frame loop. To share one, which mixed setups
usually want, give Backstage a rAF driver and tick it from GSAP:

```ts
import { createRafDriver, setCoreRafDriver } from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import { bindGsapTickerToRafDriver } from '@unseenco/backstage/gsap'
import gsap from 'gsap'

const rafDriver = createRafDriver({ name: 'gsap-master-clock' })
setCoreRafDriver(rafDriver)
studio.initialize({ rafDriver })
bindGsapTickerToRafDriver(rafDriver, gsap)
```

It returns a function that unbinds. If you set a driver and don't bind it,
Backstage warns once. `suppressGsapTickerRafWarning: true` in
`configureBackstageGsap()` silences that, for example in tests.

## Page mode (scroll-driven sequence)

Enable page mode on the sheet and the GSAP bridge together:

```ts
import { getProject } from '@unseenco/backstage'

const sheet = getProject('My project').sheet('Main', {
  sequenceMode: 'page',
  gsap: true,
})
```

`gsap: true` attaches the GSAP bridge, and a page-mode sheet with no
`scrollDriver` follows the document's vertical scroll. You can also call
`sheet.setSequenceMode('page')`, `attachBackstagePageScroll(sheet)` and
`attachGsapSequenceBridge(sheet)` separately.

In page mode a clip's `defaultDuration` is in **percent** of the scroll (10 if
omitted). Scroll drivers are in [Scroll](../build/scroll.md#page-mode), and
smooth scrolling in [Lenis](./lenis.md).

### Another scroller or axis

Set it once for Backstage and ScrollTrigger together, then attach:

```ts
import { attachBackstagePageScroll, getProject } from '@unseenco/backstage'
import { configureBackstageGsap } from '@unseenco/backstage/gsap'

const scroller = document.querySelector<HTMLElement>('#scroller')!
configureBackstageGsap({ pageScroll: { scroller, axis: 'vertical' } })

const sheet = getProject('My project').sheet('Main', {
  sequenceMode: 'page',
  gsap: true,
})
attachBackstagePageScroll(sheet)
```

`createDefaultPageScrollDriver()` from `@unseenco/backstage/gsap` returns the
native scroll driver for the configured scroller and axis, if you need one to
wrap.

<DemoLink name="gsap-page-mode">
  Keyframes, tweens and ScrollTriggers on one timeline, driven by scroll. Its buttons switch to horizontal scroll and to Lenis.
</DemoLink>

## registerGsapAnimation

```ts
registerGsapAnimation(animation, sheet, {
  label: 'UI / Panel show',
  id: 'optional-stable-id',
  defaultDuration: 0.5,
  onRebuildTimeline: () => rebuiltTimeline,
})
```

| Option                  | Purpose                                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`label`**             | Shown after the namespace; `/` segments nest in the outline and sequence tree. Optional — when omitted, Backstage uses the GSAP tween/timeline **`vars.id`** if set, then `GSAP animation`. |
| **`id`**                | Stable clip id on the sheet object. Defaults to the sanitised object key (`GSAP / …`). Re-registering with the same id updates the registry entry.                                          |
| **`defaultDuration`**   | Clip length when first added to the sequence (defaults to tween duration in time mode; use **percent** in page mode).                                                                       |
| **`onRebuildTimeline`** | Rebuild callback when native child timing edits cannot be applied in place (timelines with editable child spans).                                                                           |
| **`callbacks`**         | Run the animation's own callbacks (`onUpdate`, `onComplete`, `.call()` and so on) while the sequence plays it. Off by default.                                                              |
| **`namespace`**         | Outline folder for this animation, instead of the [configured one](#configurebackstagegsap).                                                                                                |

Animations are **paused** on registration so Backstage can set `progress` during
sequence scrubbing and playback.

By default Backstage seeks silently, so scrubbing never fires callbacks. With
**`callbacks: true`**, they fire as GSAP fires them for the same seek, so
scrubbing backwards or jumping can fire them repeatedly or out of order.

**Nested timelines** show as nested child rows. **Repeats** are part of the
length when finite. An infinite `repeat: -1` shows as **one cycle**.

## ScrollTrigger (page mode, read-only sequencer)

Requires **`sequenceMode: 'page'`**, `gsap.registerPlugin(ScrollTrigger)`, and a
ScrollTrigger whose **scroller and axis** match
`configureBackstageGsap({ pageScroll: { scroller, axis } })` (default: document,
vertical). Set **`horizontal: true`** on triggers (or
**`pageScroll: { axis: 'horizontal' }`**, which applies
`ScrollTrigger.defaults({ horizontal: true })`). Backstage maps each trigger’s
resolved **`start` / `end`** scroll pixels along that axis to **0–100%** on the
sequence. Bars are **read-only** in Studio; GSAP still drives scrubbing on
scroll.

```ts
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  registerGsapScrollTrigger,
  registerAllGsapScrollTriggers,
} from '@unseenco/backstage/gsap'

gsap.registerPlugin(ScrollTrigger)

const sheet = project.sheet('Main', { sequenceMode: 'page', gsap: true })

// ScrollTrigger.create({ animation })
const tween = gsap.to('.box', { x: 200, duration: 1, paused: true })
const st = ScrollTrigger.create({
  trigger: '.section',
  start: 'top center',
  end: 'bottom center',
  scrub: true,
  animation: tween,
})
registerGsapScrollTrigger(st, sheet, { label: 'Box scrub' })

// timeline vars.scrollTrigger
gsap
  .timeline({
    scrollTrigger: {
      trigger: '.section',
      start: 'top top',
      end: '+=500',
      scrub: true,
    },
    paused: true,
  })
  .to('.box', { y: 100 })

registerAllGsapScrollTriggers(sheet) // optional catch-all for getAll()
```

`registerGsapScrollTrigger()` takes `label` (required), `id` (defaults to the
trigger's `vars.id`) and `namespace`. The trigger needs a linked tween or
timeline: it throws without one, and `registerAllGsapScrollTriggers()` skips
those. If Backstage can't find your copy of the plugin, pass it once with
`bindGsapScrollTriggerPlugin(ScrollTrigger)`.

Outline proxies appear under **`GSAP / ScrollTriggers / …`**. They
**automatically** show as read-only bars in the page-mode sequencer (no **Add to
sequence at playhead**). Controlled tweens/timelines show as **child rows**
under each trigger bar.

Studio reads the trigger positions again when the window resizes. If your code
moves them at another time, call
`refreshRegisteredGsapScrollTriggerLayouts(sheet)` after
`ScrollTrigger.refresh()`.

## Registering automatically

`autoRegisterGsapAnimations(gsap, sheet)` registers tweens and timelines as they
are created, so you do not call `registerGsapAnimation()` for each one. It is
opt in. Call it once at startup:

```ts
import gsap from 'gsap'
import {
  attachGsapSequenceBridge,
  autoRegisterGsapAnimations,
} from '@unseenco/backstage/gsap'

attachGsapSequenceBridge(sheet)
const stop = autoRegisterGsapAnimations(gsap, sheet)

gsap.to('.box', { x: 100, paused: true, id: 'box-move' })
```

- Only animations created **paused** (`paused: true`) are taken, because
  registering pauses them. Animations with a `scrollTrigger`, timeline children,
  `delayedCall()`s, zero-duration `set()`s and animations you registered by hand
  are left alone. If you register one by hand later, that registration replaces
  the automatic one.
- **Give animations an `id`.** It becomes the name, and placed clips are found
  again by name. Without an `id` the name is built from the targets and the
  animated properties (`.box x, rotate`), so a clip can lose its animation when
  that code changes.
- It checks `gsap.globalTimeline` once and then on each `gsap.ticker` tick, so
  an animation is registered a frame after it is created, once a timeline has
  its children.
- When `kill()`, `revert()`, `gsap.context().revert()` (also `matchMedia()`),
  `killTweensOf()` or `overwrite` ends a registered animation, its registration
  and outline object are removed straight away, so the same code running again
  gets the same name. An animation that finishes playing stays registered.
- `gsap.quickTo()` tweens are skipped.
- It also works in production builds, where placed clips need their animation
  registered to play.
- Options: `filter(animation)` narrows what is taken, `namespace` and
  `callbacks` work as in `registerGsapAnimation()`.
- `stop()` ends pickup. What was registered stays.

## Unregistering

`registerGsapAnimation()` and `registerGsapScrollTrigger()` return
`{ id, sheetObject }`. Pass the `id` back to remove one registration, for
example when a component that owns a tween unmounts but the sheet stays:

```ts
import {
  registerGsapAnimation,
  unregisterGsapAnimation,
  unregisterGsapScrollTrigger,
} from '@unseenco/backstage/gsap'

const { id } = registerGsapAnimation(tween, sheet, { label: 'Box move' })
// later
unregisterGsapAnimation(sheet, { id })

const st = registerGsapScrollTrigger(trigger, sheet, { label: 'Box scrub' })
unregisterGsapScrollTrigger(sheet, { id: st.id })
```

You rarely need these: `sheet.unload()` and `sheet.detachObject()` clear the
registrations on those objects for you
([Runtime lifecycle](../build/lifecycle.md)).

## configureBackstageGsap

Optional. Fields you leave out keep their value.

```ts
configureBackstageGsap({
  namespace: 'GSAP',
  outlineNamespace: { defaultCollapsed: false },
  pageScroll: {
    scroller: null, // native document (default)
    axis: 'vertical', // or 'horizontal' — sets ScrollTrigger.defaults scroller + horizontal
  },
  suppressGsapTickerRafWarning: false,
})
```

Returns `{ reset }` to restore the previous config. Namespace and outline
collapse settings apply when the first GSAP object is registered on a sheet.
`getBackstageGsapConfig()` returns the current settings.

## Reading registrations

| Function                    | Returns                                                               |
| --------------------------- | --------------------------------------------------------------------- |
| `listAnimationEntries()`    | Every registered animation: `id`, `label`, `animation`, `sheetObject` |
| `getAnimationEntryById(id)` | One entry, with its registration options, or `undefined`              |

`getAnimationEntry()` and `getAnimationEntryForSheetObject()` look up by sheet
object, but take Backstage's internal object, not the one
`registerGsapAnimation()` returns. Use the id.

## Studio workflow

After registration, each animation appears as a **proxy sheet object** (no
sequenced props). Built-in Studio UI provides:

- **Outline** — nested `GSAP` namespace; context menu **Add to sequence at
  playhead** / **Remove from sequence** for clip proxies (not ScrollTrigger
  proxies in page mode).
- **Detail panel** — same add/remove action when a GSAP object is selected.
  Selecting a registered tween, timeline, or ScrollTrigger proxy also shows
  **read-only** GSAP data: target pills (**Element** / **Object**), hover
  highlight on page elements (Element pills), and **vars** from the live GSAP
  instance (timeline children are grouped under the parent).
- **Sequencer**: each placed animation is a clip. A timeline has a row for each
  child, which you can move and resize; **Reset to original state** undoes the
  changes.

Only **one clip per registered animation** on the sequence at a time (toggle
add/remove rather than stacking duplicates).

Runtime reads clip layout via `sheet.sequence.getGsapClips()` (see
[backstage-core API](/api/backstage-core)).

### Easing a clip

Right-click a clip and pick **Edit easing**, or use **easing** in its details,
to ease the whole clip on top of the eases inside the animation. It takes the
same presets and curves as keyframes, but the curve can't go past the clip's
start or end, so springs, bounces, elastic, hold and back aren't available. The
child rows of a timeline move to where they really play. **Linear** (or **Reset
to original state**) removes the easing. In page mode the easing follows the
scroll position.

### Looping clips

A clip of an animation with `repeat: -1` repeats when you make it longer, and
keeps its speed. While you drag, the edge snaps to whole cycles, and the bar has
a mark at each repeat. Change the speed with **cycle length** in the clip's
details. The child rows of a timeline show its first cycle. Clips with a set
number of repeats stretch instead.

### Labels and inner timing

The labels of a timeline (`addLabel()`) show as small marks on its clip, and
dragged clips, children and keyframes snap to them. Hover a mark to see its
name. A label moves with the child it was written beside when you retime that
child. A tween with a stagger or keyframes can be unfolded to see when each
target or property moves. Both are read from your code, so you change them
there. A tween shows at most 20 rows.

## Production bundles

Ship **`@unseenco/backstage/gsap`** and **`@unseenco/backstage`** in production
when you need the bridge at runtime. Omit **`@unseenco/backstage/studio`** from
production builds. GSAP remains a normal dependency.

## API reference

[@unseenco/backstage/gsap API](/api/backstage-gsap)
