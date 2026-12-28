---
title: Scroll
order: 9
---

# Scroll

In **page mode** a sheet's playhead follows the scroll position, so scrolling
plays the animation. It works both ways: moving the playhead in the
[sequencer](../studio/sequencer.md) scrolls the page.

<DemoLink name="gsap-page-mode">
  Scroll to take a camera lens apart and watch the playhead follow. Then drag the playhead, and the page scrolls. Its buttons switch to Lenis and to horizontal scroll.
</DemoLink>

::: info

**Not in Backstage Lite:** Lite has no sequences. See
[Choosing lite or full](../lite/index.md#choosing-lite-or-full).

:::

## Which to use

| You want                                              | Use                                                                    |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| An animation that plays on its own                    | [Time mode](#time-mode), the default                                   |
| The whole page's scroll to play one timeline          | [Page mode](#page-mode)                                                |
| The same with smooth scrolling                        | [Page mode with Lenis](#smooth-scrolling-with-lenis)                   |
| A scrolling box inside the page                       | [An overflow element](#overflow-element-scroll-no-lenis)               |
| A timeline for each section of a long page            | [A sheet each, with your own driver](#manual-scrolldriver)             |
| Keyframes timed in seconds, scrubbed by your own code | Time mode, and set [`sequence.position`](./playback.md#pause-and-seek) |

## Page mode

```ts
import { getProject, types } from '@unseenco/backstage'
import state from './state.json'

const project = getProject('My project', { state })
const sheet = project.sheet('Main', { sequenceMode: 'page' })
const hero = sheet.object('Hero', {
  opacity: types.number(1, { range: [0, 1] }),
})

const element = document.querySelector<HTMLElement>('.hero')!
hero.onValuesChange(({ opacity }) => {
  element.style.opacity = String(opacity)
})
```

That follows the document's vertical scroll. You can also switch an existing
sheet with `sheet.setSequenceMode('page')`, and read the mode with
`sheet.getSequenceMode()`.

In page mode:

- The sequence is always **100** long: a position is a percentage of the scroll,
  snapped to 0.1. Keyframes and clips are placed in percent, not seconds.
- `sequence.play()` does nothing. Scroll the page, or move the playhead in
  Studio.
- Setting `sequence.position` from code doesn't scroll the page. Call
  `syncPageScrollToSequencePosition(sheet)` after it if it should.

The mode is set by your code and isn't saved with the project.

### Wiring scroll

A **`ScrollDriver`** reads and sets the scroll. Without one, a page-mode sheet
uses the document's vertical scroll. To use another, pass it when you make the
sheet:

```ts
import { createNativeDocumentHorizontalScrollDriver } from '@unseenco/backstage'

const sheet = project.sheet('Main', {
  sequenceMode: 'page',
  scrollDriver: createNativeDocumentHorizontalScrollDriver(),
})
```

Or attach it later with `sheet.setPageScrollDriver(driver)`.
`setPageScrollDriver(undefined)` goes back to the document's vertical scroll.

**`configureBackstagePageScroll()`** tells Studio and the helpers which element
scrolls, and along which axis. `attachBackstagePageScroll(sheet)` then builds
the matching driver, so call them in that order:

```ts
import {
  attachBackstagePageScroll,
  configureBackstagePageScroll,
} from '@unseenco/backstage'

configureBackstagePageScroll({ axis: 'horizontal' })
const detach = attachBackstagePageScroll(sheet)
```

`createDefaultPageScrollDriver()` returns that driver if you want to wrap it.
`attachBackstagePageScroll(sheet, { driver })` uses your driver instead. The
function it returns goes back to the document's vertical scroll; to stop scroll
driving the sheet altogether, call `sheet.setSequenceMode('time')`.

### Smooth scrolling with Lenis

```ts
import Lenis from 'lenis'
import { getProject } from '@unseenco/backstage'
import { createLenisScrollDriver } from '@unseenco/backstage/lenis'

const lenis = new Lenis({ autoRaf: true })

const sheet = getProject('My project').sheet('Main', {
  sequenceMode: 'page',
  scrollDriver: createLenisScrollDriver(lenis),
})
```

The Lenis driver is vertical. More in [Lenis](../integrations/lenis.md).

#### Horizontal page scroll

For the document, use `createNativeDocumentHorizontalScrollDriver()`, or
`configureBackstagePageScroll({ axis: 'horizontal' })` as above. For smooth
horizontal scrolling, write [your own driver](#manual-scrolldriver).

With GSAP, each ScrollTrigger also needs `horizontal: true`, or set it for all
of them with `configureBackstageGsap({ pageScroll: { axis: 'horizontal' } })`.
See
[ScrollTrigger](../integrations/gsap.md#scrolltrigger-page-mode-read-only-sequencer).

### Overflow element scroll (no Lenis)

For a box with `overflow: auto`, use `createElementScrollDriver(element)`, or
`createElementHorizontalScrollDriver(element)`:

```ts
import { createElementScrollDriver, getProject } from '@unseenco/backstage'

const box = document.querySelector<HTMLElement>('.scroll-box')!

const sheet = getProject('My project').sheet('Panel', {
  sequenceMode: 'page',
  scrollDriver: createElementScrollDriver(box),
})
```

### Manual `ScrollDriver`

A driver has three methods, all in progress from 0 to 1. `setProgress` is Studio
moving the playhead, so it must not come back through `subscribe`.

This one gives a section of the page its own sheet: 0 as its top reaches the top
of the window, 1 as its bottom reaches the bottom. It expects a section taller
than the window.

```ts
import { getProject, type ScrollDriver } from '@unseenco/backstage'

function sectionDriver(section: HTMLElement): ScrollDriver {
  const top = () => section.getBoundingClientRect().top
  const length = () => section.offsetHeight - window.innerHeight
  const progress = () => Math.min(1, Math.max(0, -top() / length()))
  let scrolling = false

  return {
    getProgress: progress,
    setProgress(p) {
      scrolling = true
      window.scrollTo({
        top: window.scrollY + top() + p * length(),
        behavior: 'instant',
      })
      requestAnimationFrame(() =>
        requestAnimationFrame(() => (scrolling = false)),
      )
    },
    subscribe(onChange) {
      const onScroll = () => {
        if (!scrolling) onChange(progress())
      }
      addEventListener('scroll', onScroll, { passive: true })
      return () => removeEventListener('scroll', onScroll)
    },
  }
}

const project = getProject('My project')

for (const section of document.querySelectorAll<HTMLElement>('[data-sheet]')) {
  project.sheet(section.dataset.sheet!, {
    sequenceMode: 'page',
    scrollDriver: sectionDriver(section),
  })
}
```

## Several sheets

Each page-mode sheet has its own driver and playhead. Sheets that use the same
scroll move together, each through its own 0 to 100. For different parts of the
page, give each sheet a driver like the one above, or its own scrolling box.

`pageScrollProgressFromSequence(sheet)` reads a sheet's playhead as 0 to 1, and
`setPageScrollProgress(sheet, progress)` sets it without scrolling.

## Time mode

Time mode is the default: the sequence is in seconds, and
[`play()`, `pause()` and `position`](./playback.md) drive it. The GSAP and
Anime.js extensions follow the same playhead. See
[GSAP](../integrations/gsap.md#quick-start-time-mode) and
[Anime.js](../integrations/animejs.md#quick-start-time-mode).

## GSAP and Anime.js on scroll

Turn on the bridge with `gsap: true` or `animejs: true` in the sheet's options,
and give clip durations in percent. See
[GSAP page mode](../integrations/gsap.md#page-mode-scroll-driven-sequence) and
[Anime.js page mode](../integrations/animejs.md#page-mode-and-scroll-observers).

## API

`sequenceMode` and `scrollDriver` (sheet options),
[`configureBackstagePageScroll`, `attachBackstagePageScroll` and `ScrollDriver`](/api/backstage-core).
`attachSheetScrollDriver` is the lower-level function behind them.
