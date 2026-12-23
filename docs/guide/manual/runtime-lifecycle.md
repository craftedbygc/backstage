# Runtime lifecycle

Backstage keeps **project state** (JSON) separate from **loaded sheet/object instances** in memory. These APIs list or tear down instances without erasing saved overrides and sequence data—recreating the same sheet or object key picks up prior Studio values.

## Listing

```ts
const sheets = project.getSheets() // currently loaded sheets
const objects = sheet.getObjects() // objects on this sheet (excludes sheet.props carrier)
```

## Detach one object

```ts
sheet.detachObject('My Object')
```

Backstage remembers detached values; calling `sheet.object('My Object', …)` again restores prior static values.

A detached instance stops being part of the sheet but keeps any `onValuesChange` subscriptions you made. Tie them to the object with `onDetach`, which runs once when the object is detached directly or by an unload:

```ts
const obj = sheet.object('My Object', {x: 0})
const unsubscribe = obj.onValuesChange(apply)
obj.onDetach(unsubscribe)
```

## Unload sheets

```ts
sheet.unload() // detach all objects, pause sequences, remove this sheet instance

project.unloadSheet('Scene') // one sheet id (all instances if no instance id)
project.unloadSheet('Button', 'Submit') // one instance only
project.unloadSheets() // every loaded sheet
```

Useful when swapping scenes, tearing down React routes, or disposing a Three.js extension without clearing `localStorage` project data.

Detaching and unloading also clean up what extensions registered on those objects: [GSAP](../extensions/gsap.md#unregistering) and [Anime.js](../extensions/animejs.md#unregistering) animations, ScrollTriggers and scroll observers are unregistered, and [Three.js](../extensions/threejs.md) auto-added objects stop syncing. `onDetach` callbacks run for every object an unload removes.

An object made in Studio with a [factory](./created-objects.md) that you detach yourself stays away until its factory is registered again.

## Forgetting state

Detaching keeps an object's values so it can come back. To drop them for good, so the object or sheet no longer appears in exported state, forget it in a Studio transaction:

```ts
import studio from '@unseenco/backstage/studio'

studio.transaction(({forgetObject, forgetSheet}) => {
  forgetObject(obj) // resets its overrides and sequenced props
  forgetSheet(otherSheet)
})
```

Both are experimental and Studio-only (production code never needs them). Like any transaction, this is one undo step.

## Hiding from the outline

Extension internals or programmatic-only objects can stay out of the Studio outline:

```ts
project.sheet('Internal', {visible: false})

sheet.object('Debug / helper', {x: 0}, {visible: false})
```

## Outline folders

Pre-declare outline namespace folders (even when empty) and set default collapsed state:

```ts
sheet.declareOutlineNamespace('Environment / Lighting', {collapsed: true})
sheet.setOutlineNamespaceCollapsed('Environment / Lighting', false)
```

To start every folder collapsed, pass `collapseOutlineFolders` to `studio.initialize()`. A state the user has set (or that `collapsed` / `declareOutlineNamespace` sets) still wins; this only changes the fallback:

```ts
studio.initialize({collapseOutlineFolders: true})
```

Or turn it on for the project in Studio's [Settings](./studio.md#project-settings).

## Outline order

The outline sorts objects and folders alphabetically (case-insensitive, natural numbers, so `Box 2` comes before `Box 10`). Folders and objects are mixed in one list, not grouped.

Give an object an `outlineOrder` to override that. Lower numbers come first, ahead of objects without one; ties are broken alphabetically. A folder is positioned by the lowest `outlineOrder` among the objects inside it.

```ts
sheet.object('Camera', {fov: 50}, {outlineOrder: 1})
sheet.object('Lights / Key', {intensity: 1}, {outlineOrder: 2}) // "Lights" folder sorts at 2
```

`outlineOrder` and `visible` can be changed after the first render; the outline updates. To label an object's type in the outline, see [`typeLabel`](./objects.md#type-label).

## Playground

**`/shared/runtime-lifecycle/`** demonstrates list/unload APIs (`packages/playground/src/shared/runtime-lifecycle`).

## API

[`Project.getSheets`](/api/backstage-core), [`Sheet.getObjects`](/api/backstage-core), [`Sheet.unload`](/api/backstage-core), [`Project.unloadSheet`](/api/backstage-core)
