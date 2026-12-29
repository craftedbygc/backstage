---
title: Advanced
order: 16
---

# Advanced

Run Backstage on your own animation loop, raise Studio notifications, and use
the reactive library underneath.

## rafDrivers

A **raf driver** decides when Backstage advances time. The default one uses
`requestAnimationFrame`. Make your own to:

- share one loop with GSAP, Lenis, Anime.js or a renderer
- use `xr.requestAnimationFrame` in WebXR
- step time by hand, for offline rendering or tests

A driver does nothing until you call `tick(time)`, with a time like
`performance.now()`'s. Pass it where you want it used:

```ts
import { createRafDriver, onChange } from '@unseenco/backstage'

const slow = createRafDriver({ name: '5fps' })
setInterval(() => slow.tick(performance.now()), 200)

// called at most 5 times a second
onChange(obj.props, apply, slow)
obj.onValuesChange(apply, slow)

// the playhead moves 5 times a second
sheet.sequence.play({ rafDriver: slow })
```

`createRafDriver()` also takes `start` and `stop`. Backstage calls `start` when
it has work to do and `stop` when nothing has needed updating for a while, so
your loop can sleep.

### Core ticker

To drive **everything** in core from your loop, call `setCoreRafDriver()` once,
before anything subscribes to values or plays:

```ts
import { createRafDriver, setCoreRafDriver } from '@unseenco/backstage'

const driver = createRafDriver({ name: 'app loop' })
setCoreRafDriver(driver)

function frame(now: number) {
  driver.tick(now) // Backstage first, so you render this frame's values
  render()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
```

It throws if a core driver already exists, either from an earlier call or
because the default one has started.

For the libraries, see [GSAP](../integrations/gsap.md),
[Anime.js](../integrations/animejs.md) and [Lenis](../integrations/lenis.md).

### Studio

Studio has its own loop. Give it your driver only if its UI has to tick there
too, such as inside an XR session:

```ts
studio.initialize({ rafDriver: driver })
```

## Notifications

`notify` shows a message in Studio's
[notifications](../studio/index.md#notifications):

```ts
import { notify } from '@unseenco/backstage'

notify.warning('Model missing', 'The chair failed to load, so it is hidden.')
```

It has `success`, `info`, `warning` and `error`, each taking a title, a message,
an optional list of `{ url, title }` links, and `allowDuplicates`. Without
Studio, warnings go to the console and errors do nothing.

## Dataverse

Values and pointers come from `@unseenco/backstage/dataverse`, a small reactive
library you can use for your own state:

- An **Atom** holds a value you can change.
- A **pointer** refers to a place inside it, such as `atom.pointer.user.name`.
- A **prism** is a value derived from others, updated when they change.
- A **Ticker** batches updates into frames. A raf driver wraps one.
- `val()` reads a pointer or a prism.

```ts
import { Atom, prism, val } from '@unseenco/backstage/dataverse'
import { onChange } from '@unseenco/backstage'

const atom = new Atom({ count: 1 })
const doubled = prism(() => val(atom.pointer.count) * 2)

onChange(doubled, (n) => console.log(n)) // logs 2
atom.setByPointer(atom.pointer.count, 5) // logs 10 on the next frame
```

Core's `onChange()` takes pointers and prisms, so the same code follows your own
state and a Backstage object's. Core's `val()` takes pointers only.

In React, see [React hooks](../integrations/react.md).

## Lifecycle

To list, detach or unload sheets and objects, see [Lifecycle](./lifecycle.md).

## API

[`createRafDriver`, `setCoreRafDriver`, `onChange`, `notify`](/api/backstage-core),
[Dataverse](/api/backstage-dataverse)
