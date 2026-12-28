---
title: Sheets
order: 2
---

# Sheets

A **sheet** is a group of [objects](./objects.md) that share one timeline, its
**sequence**. Make one per scene, section or component.

## Creating sheets

```ts
import { getProject } from '@unseenco/backstage'
import state from './state.json'

const project = getProject('My Project', { state })
const sheet = project.sheet('Hero')
```

Calling `project.sheet('Hero')` again returns the same sheet. A `/` in the name
is written `A / B`. `$shared` is taken by
[shared objects](./shared-objects.md#state-file) and throws.

## Options

`project.sheet(id, options)`, or `project.sheet(id, instanceId, options)`:

| Option         | Default  | What it does                                                                                                                      |
| -------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `visible`      | `true`   | `false` hides the sheet from Studio's outline, for every instance.                                                                |
| `sequenceMode` | `'time'` | `'time'` counts seconds. `'page'` maps the sequence to scroll, from 0 to 100 percent ([Scroll](./scroll.md)).                     |
| `scrollDriver` |          | What drives page mode, such as [Lenis](../integrations/lenis.md) or a scrolling element. Without one, the document's scroll does. |
| `gsap`         | `false`  | Lets [GSAP](../integrations/gsap.md) animations play on this sequence.                                                            |
| `animejs`      | `false`  | The same for [Anime.js](../integrations/animejs.md).                                                                              |

## Sheet instances

A second argument makes another **instance** of a sheet, for the same animation
on several elements. An instance id is 1 to 32 characters; without one it is
`default`.

```ts
const submit = project.sheet('Button', 'Submit')
const cancel = project.sheet('Button', 'Cancel')

submit.sequence.play() // leaves cancel where it is
```

Instances share keyframes, static values, sequence length and variant names, so
an edit to one in Studio changes them all. Their playheads, playback, active
variant and values set from code (`obj.initialValue`) are their own. For the
same object in _different_ animations, use
[shared objects](./shared-objects.md).

Each record on this shelf is an instance of one sheet. Point at one to play it.
Edit its keyframes and all eight change:

<Demo name="sheet-instances" panes="sequencer" />

## Playback

```ts
sheet.sequence.play()
```

See [Playback](./playback.md).

## Variants

A sheet can hold a timeline per variant, such as `default` and `mobile`. See
[Variants](./variants.md).

## Sheet-level props

`sheet.props()` is for values that belong to the sheet and not to one thing on
it: a background, a layout constant.

```ts
import { types } from '@unseenco/backstage'

const sheetProps = sheet.props({
  sceneOpacity: types.number(1, { range: [0, 1] }),
})

sheetProps.onValuesChange((values) => {
  document.body.style.opacity = String(values.sceneOpacity)
})
```

It returns the same kind of handle as `sheet.object()`, so you
[read it](./objects.md#reading-values) the same way, and it can be sequenced. It
differs in that:

- it isn't an object in the outline, and `sheet.getObjects()` leaves it out;
- its values are the same in every [variant](./variants.md);
- it can't be detached: it goes when the sheet is unloaded.

Its options are `reconfigure`, `transient` and `static`, as for
[objects](./objects.md#options). A second call with other props throws outside
production unless you pass `reconfigure: true`.

## Sheet members

| Member                                                                                  | What it does                                                   |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `object(key, props, options?)`                                                          | [Objects](./objects.md)                                        |
| `props(config, options?)`                                                               | [Sheet-level props](#sheet-level-props)                        |
| `factory(name, create)`                                                                 | [Objects made in Studio](./object-factories.md)                |
| `sequence`                                                                              | [Playback](./playback.md)                                      |
| `declareSequenceVariants()`, `setActiveSequenceVariant()`, `getActiveSequenceVariant()` | [Variants](./variants.md)                                      |
| `setSequenceMode()`, `getSequenceMode()`, `setPageScrollDriver()`                       | [Scroll](./scroll.md)                                          |
| `getObjects()`, `detachObject()`, `unload()`                                            | [Lifecycle](./lifecycle.md)                                    |
| `declareOutlineNamespace()`, `setOutlineNamespaceCollapsed()`                           | [Outline folders](./lifecycle.md#outline-folders)              |
| `project`, `address`, `type`                                                            | Its project; `{ projectId, sheetId, sheetInstanceId }`; a tag. |

## API

[Sheet API](/api/backstage-core.isheet)
