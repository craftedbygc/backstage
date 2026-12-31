---
title: Playback
order: 7
---

# Playback

Keyframes are made in the [sequencer](../studio/sequencer.md). Your code decides
when they play: call `play()`, or set the playhead yourself. To play on scroll,
use [page mode](./scroll.md#page-mode).

::: info

**Not in Backstage Lite:** Lite has no sequences. See
[Choosing lite or full](../lite/index.md#choosing-lite-or-full).

:::

Every sheet has a `sheet.sequence`:

```ts
import { getProject, types } from '@unseenco/backstage'
import state from './state.json'

const project = getProject('My project', { state })
const sheet = project.sheet('Intro')
const title = sheet.object('Title', { y: types.number(0) })

const element = document.querySelector<HTMLElement>('h1')!
title.onValuesChange(({ y }) => {
  element.style.transform = `translateY(${y}px)`
})

await project.ready
await sheet.sequence.play()
```

Wait for `project.ready` first. With Studio, the state takes a moment to load,
and a `play()` called before that does nothing.

## `play()`

```ts
const finished = await sheet.sequence.play({
  range: [1, 3],
  rate: 0.5,
  iterationCount: 4,
  direction: 'alternate',
})
```

| Option           | What it does                                                   | Default            |
| ---------------- | -------------------------------------------------------------- | ------------------ |
| `range`          | `[from, to]` in seconds                                        | The whole sequence |
| `rate`           | Speed. `2` is twice as fast. Must be above 0                   | `1`                |
| `iterationCount` | How many times to play it: a whole number, or `Infinity`       | `1`                |
| `direction`      | `'normal'`, `'reverse'`, `'alternate'` or `'alternateReverse'` | `'normal'`         |
| `rafDriver`      | The clock to play on ([rafDrivers](./advanced.md#rafdrivers))  | The core ticker    |

Playback carries on from where the playhead is. If the playhead is outside the
range, or at the end you are heading for, it starts again from the beginning
(from the end for `'reverse'` and `'alternateReverse'`).

The promise resolves to `true` when playback finishes, and to `false` when
something stops it: `pause()`, another `play()`, or setting `position`. It
doesn't reject, so check the value before chaining:

```ts
if (await sheet.sequence.play({ range: [0, 2] })) {
  await sheet.sequence.play({ range: [2, 3], iterationCount: Infinity })
}
```

In development, an argument that isn't allowed throws. A `range` that ends past
the sequence only warns, and stops at the end. On a page-mode sheet `play()`
does nothing and resolves to `false`.

## Pause and seek

```ts
sheet.sequence.pause()
sheet.sequence.position = 2.5 // seconds
```

Setting `position` pauses playback. A value past the end is held at the end.

To drive the playhead from something else, such as a drag or a video, set
`position` as it changes:

```ts
import { val } from '@unseenco/backstage'

const slider = document.querySelector<HTMLInputElement>('input[type=range]')!
slider.addEventListener('input', () => {
  const progress = Number(slider.value) / Number(slider.max)
  sheet.sequence.position = progress * val(sheet.sequence.pointer.length)
})
```

## Watch playback

`sequence.pointer` has `position`, `playing` and `length`. Read one with
`val()`, or follow it with `onChange()`:

```ts
import { onChange, val } from '@unseenco/backstage'

const button = document.querySelector('button')!

const stop = onChange(sheet.sequence.pointer.playing, (playing) => {
  button.textContent = playing ? 'Pause' : 'Play'
})

button.addEventListener('click', () => {
  if (val(sheet.sequence.pointer.playing)) sheet.sequence.pause()
  else sheet.sequence.play()
})
```

`onChange()` returns a function that stops it, and
[ends by itself](./lifecycle.md#listeners) when the sheet is unloaded. To react
to animated values rather than the playhead, use the object's
[`onValuesChange`](./objects.md#onvalueschange).

`length` is set in Studio and is 10 seconds until someone changes it.

## Variants

On a sheet with [sequence variants](./variants.md), each variant has its own
keyframes, length and playhead, and `sheet.sequence` is the active one's. Pause
before you switch, and take `sheet.sequence` again afterwards:

```ts
sheet.declareSequenceVariants(['default', 'mobile'])

sheet.sequence.pause()
sheet.setActiveSequenceVariant('mobile')
sheet.sequence.play()
```

An `onChange()` on `sheet.sequence.pointer` keeps following the variant that was
active when you subscribed.

## Sheets played by another sheet

In Studio, a sheet's timeline can
[play another sheet](../studio/animation-clips.md#whole-sheets), such as a
background that several pages share. Create both sheets, and play the one that
has the clip:

```ts
const background = project.sheet('Background')
const home = project.sheet('Home')
// `Home` has a clip of `Background`, so this plays both
home.sequence.play()
```

`background.sequence.position` then follows `home`. You can still call `play()`
or set `position` on either: the one you moved last leads, and it starts from
the position that shows, so nothing jumps. In a gap and after the last clip the
background stays where the clip left it, and before the first clip `home` leaves
it alone. When you unload `home`, the background stays where it is.

`background.sequence.pointer.playing` is `true` only while the background plays
by itself, not while `home` moves it.

## Read keyframes

`getKeyframes()` gives a prop's keyframes, for timing something outside
Backstage from the same data:

```ts
const keyframes = sheet.sequence.getKeyframes(title.props.y)
// [{ id, position, value, handles, connectedRight, type, … }]
```

A prop without keyframes gives `[]`. `getGsapClips()` lists the
[GSAP](../integrations/gsap.md) clips on the sequence.

## API

[Sequence API](/api/backstage-core.isequence)
