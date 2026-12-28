---
title: Lenis
order: 9
---

# Lenis

A [page-mode sheet](../build/scroll.md#page-mode) follows the page's scroll.
With [Lenis](https://github.com/darkroomengineering/lenis) smooth scrolling,
give the sheet a driver that reads Lenis instead, so scrolling moves the
playhead and scrubbing in Studio scrolls the page.

## Lenis (recommended helper)

```bash
npm install @unseenco/backstage lenis
```

```ts
import { configureBackstagePageScroll, getProject } from '@unseenco/backstage'
import { createLenisScrollDriver } from '@unseenco/backstage/lenis'
import Lenis from 'lenis'

configureBackstagePageScroll({ scroller: document.documentElement })

const lenis = new Lenis()
function raf(time: number) {
  lenis.raf(time)
  requestAnimationFrame(raf)
}
requestAnimationFrame(raf)

const sheet = getProject('My project').sheet('Main', {
  sequenceMode: 'page',
  scrollDriver: createLenisScrollDriver(lenis),
})
```

The playhead runs from 0 to 100 percent of `lenis.limit`. When Studio scrubs,
the page jumps there without smoothing.

To connect Lenis to a sheet that already exists, use
`attachBackstagePageScroll(sheet, { driver })` from core. It returns a function
that disconnects it.

## With GSAP ScrollTrigger

Let GSAP run Lenis, and tell ScrollTrigger when it scrolls:

```ts
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

gsap.registerPlugin(ScrollTrigger)

const lenis = new Lenis()
lenis.on('scroll', ScrollTrigger.update)
gsap.ticker.add((time) => lenis.raf(time * 1000))
gsap.ticker.lagSmoothing(0)
```

Then pass `createLenisScrollDriver(lenis)` to the sheet as above, with
`gsap: true`. See [GSAP page mode](./gsap.md#page-mode-scroll-driven-sequence).

<DemoLink name="gsap-page-mode" query="scroll=lenis">
  A page that Lenis scrolls, with Backstage keyframes and GSAP ScrollTriggers.
</DemoLink>
