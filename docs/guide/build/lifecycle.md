---
title: Lifecycle
order: 13
---

# Lifecycle

The sheets and objects in memory are separate from the **saved state**. You can
list them and remove them, when a scene or a route goes away, without losing
what was set in Studio: make the same sheet or object again and it gets its
values and keyframes back.

Here the buttons on the page load and unload its sheets and objects. Watch them
come and go in the outline:

<Demo name="runtime-lifecycle" panes="outline" />

## Listing

```ts
const sheets = project.getSheets() // loaded sheets
const objects = sheet.getObjects() // objects on this sheet, without sheet.props
```

## Detach one object

```ts
sheet.detachObject('My Object')
```

The [listeners](#listeners) on it end. To clean up what else belongs to the
object, use `onDetach`, which runs once when the object is detached, directly or
by an unload:

```ts
const obj = sheet.object('My Object', { x: 0 })
obj.onDetach(() => element.remove())
```

## Unload sheets

```ts
sheet.unload() // detach its objects, pause its sequences, remove this instance

project.unloadSheet('Scene') // every instance of a sheet
project.unloadSheet('Button', 'Submit') // one instance
project.unloadSheets() // every loaded sheet
```

Detaching and unloading also clean up what integrations registered:
[GSAP](../integrations/gsap.md#unregistering) and
[Anime.js](../integrations/animejs.md#unregistering) animations are
unregistered, and [Three.js](../integrations/three-js.md#teardown) objects stop
syncing.

An object made with a [factory](./object-factories.md) that you detach yourself
stays away until its factory is registered again.

## Listeners

A listener ends when what it listens to is removed, so you don't have to stop it
first:

| Listener                                                                | Ends when                                        |
| ----------------------------------------------------------------------- | ------------------------------------------------ |
| `object.onValuesChange()` and `onChange()` on `object.props`            | the object is detached, or its sheet is unloaded |
| `onChange()` on `sheet.sequence.pointer`                                | the sheet is unloaded                            |
| `onChange()` of a [visitor control](./visitor-controls.md) or its panel | the object is detached, or all the panel's are   |

It isn't called one last time: a listener on `playing` doesn't hear that the
unload paused the sequence. Calling its unsubscribe function afterwards is fine.

An object or sheet you make again is a new one, with none of the old listeners:

```ts
sheet.object('My Object', { x: 0 }).onValuesChange(apply)
sheet.detachObject('My Object')

// Later
sheet.object('My Object', { x: 0 }).onValuesChange(apply)
```

Backstage can't tell what a [prism](./advanced.md#dataverse) of your own belongs
to, so stop an `onChange()` on one yourself. Until then, the objects it reads
stay in memory. The same goes for a listener you add to an object that is
already detached.

## Forgetting state

To drop saved values for good, so that the object or sheet no longer appears in
the state file, forget it in a [Studio transaction](../extend/scripting.md):

```ts
import studio from '@unseenco/backstage/studio'

studio.transaction(({ forgetObject, forgetSheet }) => {
  forgetObject(obj)
  forgetSheet(otherSheet)
})
```

Both are experimental and need Studio. It is one undo step.

## Hiding from the outline

Keep internal sheets and objects out of Studio's
[outline](../studio/outline.md):

```ts
project.sheet('Internal', { visible: false })

sheet.object('Debug / helper', { x: 0 }, { visible: false })
```

## Outline folders

Declare a folder ahead of its objects, or set whether it starts collapsed:

```ts
sheet.declareOutlineNamespace('Environment / Lighting', { collapsed: true })
sheet.setOutlineNamespaceCollapsed('Environment / Lighting', false)
```

`declareOutlineNamespace()` sets a default, which what the user has opened or
closed wins over. `setOutlineNamespaceCollapsed()` overrides the user's choice.

To start every folder collapsed, pass `collapseOutlineFolders` to
`studio.initialize()` ([Studio options](../reference/studio-options.md)), or
turn it on in Studio's
[Settings](../studio/settings-and-layout.md#project-settings):

```ts
studio.initialize({ collapseOutlineFolders: true })
```

## Outline order

The outline sorts objects and folders together, alphabetically, ignoring case
and reading numbers as numbers, so `Box 2` comes before `Box 10`.

`outlineOrder` overrides that. Lower numbers come first, ahead of objects
without one, and ties are alphabetical. A folder sits at the lowest
`outlineOrder` of the objects in it.

```ts
sheet.object('Camera', { fov: 50 }, { outlineOrder: 1 })
sheet.object('Lights / Key', { intensity: 1 }, { outlineOrder: 2 }) // "Lights" is at 2
```

`outlineOrder` and `visible` can change after the first call, and the outline
follows. To label an object's type, see [`typeLabel`](./objects.md#type-label).

## API

[`getSheets`](/api/backstage-core.iproject),
[`unloadSheet`](/api/backstage-core.iproject),
[`getObjects`](/api/backstage-core.isheet),
[`unload`](/api/backstage-core.isheet)
