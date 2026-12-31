---
title: Objects and their values
order: 3
---

# Objects and their values

An **object** is one thing people can edit and animate in Studio: you declare
its props with `sheet.object()`, and your code reads their values. The editing
side is in [Editing props](../studio/editing-props.md).

## Creating objects

```ts
import { getProject, types } from '@unseenco/backstage'
import state from './state.json'

const sheet = getProject('My Project', { state }).sheet('Scene')

const box = sheet.object('Box', {
  position: { x: 0, y: 0 },
  opacity: types.number(1, { range: [0, 1] }),
})
```

Plain numbers, strings, booleans and nested objects are enough. Use `types.*`
for colours, ranges, menus and labels ([Prop types](./prop-types.md)).

Calling `sheet.object('Box', …)` again with the same props returns the same
object. With different props it throws in development, and in production the
object keeps the props it has. To replace them, pass
[`reconfigure`](#reconfiguring).

## Reading values

```ts
box.onValuesChange((values) => {
  element.style.transform = `translate(${values.position.x}px, ${values.position.y}px)`
  element.style.opacity = String(values.opacity)
})
```

| You want                                       | Use                               |
| ---------------------------------------------- | --------------------------------- |
| to update the page when anything on it changes | `box.onValuesChange(fn)`          |
| the values now, inside your own render loop    | `box.value`                       |
| to react to one prop only                      | `onChange(box.props.opacity, fn)` |
| one prop's value now                           | `val(box.props.opacity)`          |

### `onValuesChange`

`onValuesChange(fn, rafDriver?)` calls `fn` at once with the current values,
then on each frame where they changed. It returns a function that stops it, and
[ends by itself](./lifecycle.md#listeners) when the object is removed.

The second argument of `fn` is `{ variant }`, the [variant](./variants.md) the
values come from. Pass a [raf driver](./advanced.md#rafdrivers) to be called on
your own loop.

```ts
const stop = box.onValuesChange((values, { variant }) => {}, rafDriver)
stop()
```

### `value`

```ts
function frame() {
  const { position } = box.value
  draw(position.x, position.y)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
```

### Pointers, `val` and `onChange`

`box.props` is a **pointer**: a reference to a value, not the value. You can
follow it down to any prop.

```ts
import { onChange, val } from '@unseenco/backstage'

val(box.props.position.x) // a number

const stop = onChange(box.props.position.x, (x) => {
  element.style.left = `${x}px`
})
```

`onChange` also calls you at once, then on changes, and takes a raf driver as
its third argument. It works on
[sequence pointers](./playback.md#watch-playback) too. The values themselves are
read-only.

### `initialValue`

Sets a value from code, over the prop's default:

```ts
box.initialValue = { position: { x: 100 } } // y keeps its default
```

Anything set in Studio, static or keyframed, wins over it. It belongs to this
[instance](./sheets.md#sheet-instances) and isn't saved, which makes it the way
to give each instance its own starting point, such as a measured position.

## Options

The third argument of `sheet.object()`:

| Option         | What it does                                                                              |
| -------------- | ----------------------------------------------------------------------------------------- |
| `reconfigure`  | [Replace the props](#reconfiguring) of an existing object.                                |
| `static`       | Props that are saved but [can't be sequenced](#transient-and-static-props).               |
| `transient`    | Props that are [left out of the state file](#transient-and-static-props).                 |
| `shared`       | Use the same values as objects on other sheets ([Shared objects](./shared-objects.md)).   |
| `showPropsOf`  | Show other objects' props in this one's Details pane ([Linked props](./linked-props.md)). |
| `typeLabel`    | [A short type name](#type-label) shown in Studio.                                         |
| `visible`      | `false` [hides it from the outline](./lifecycle.md#hiding-from-the-outline).              |
| `outlineOrder` | Its place in the [outline](./lifecycle.md#outline-order).                                 |

A later `sheet.object()` call for the same key updates whichever of these it
passes.

## Members

| Member                               | What it is                                                     |
| ------------------------------------ | -------------------------------------------------------------- |
| `value`, `props`, `onValuesChange()` | [Reading values](#reading-values).                             |
| `initialValue`                       | [Set from code](#initialvalue). Write-only.                    |
| `reconfigure()`, `addProps()`        | [Change the props](#reconfiguring).                            |
| `showPropsOf()`, `getShowPropsOf()`  | [Linked props](./linked-props.md).                             |
| `onDetach(fn)`                       | Runs when the object is removed ([Lifecycle](./lifecycle.md)). |
| `sheet`, `project`                   | Where it belongs.                                              |
| `address`                            | `{ projectId, sheetId, sheetInstanceId, objectKey }`.          |
| `type`                               | `'Backstage_SheetObject_PublicAPI'`.                           |

## Reconfiguring

Replace an object's props at runtime:

```ts
const first = sheet.object('Box', { foo: 0 })
const second = sheet.object('Box', { bar: 0 }, { reconfigure: true })
// first === second; foo is gone, bar exists
```

Or on the handle:

```ts
obj.reconfigure({ bar: 0, baz: 1 }, { static: ['baz'] })
```

The saved values and keyframes of top-level props you **removed** are deleted.

## Adding props

`addProps()` adds top-level props and keeps the rest, with their values:

```ts
const obj = sheet.object('Box', { x: 0 })
obj.addProps({ y: 0 }) // throws if `y` already exists
```

## Sharing values between sheets

**`shared`** makes objects on different sheets show the same static values, such
as one car in two scenes. See [Shared objects](./shared-objects.md).

```ts
sceneA.object('Car', carProps, { shared: true })
sceneB.object('Car', carProps, { shared: true })
```

## Letting people add objects in Studio

**`sheet.factory()`** registers a function that makes objects of one kind, and
Studio gets **New**, **Duplicate** and **Delete** for them. See
[Object factories](./object-factories.md).

## Linking another object’s props in Studio

**`showPropsOf`** embeds other objects’ props in this object’s Details pane. See
[Linked props](./linked-props.md).

## Type label

`typeLabel` shows a short type name beside the object in Studio's outline and at
the head of its Details pane. It isn't saved, and the outline filter matches it,
so typing `light` finds objects labelled `'PointLight'`.

```ts
sheet.object('Crowd', { count: 100 }, { typeLabel: 'InstancedMesh' })
```

With `showPropsOf`, a linked object's label replaces the word "props" in the
section heading.

## Detaching

```ts
sheet.detachObject('Box')
```

The saved values stay, so making the object again restores them. See
[Lifecycle](./lifecycle.md).

## Namespacing

Use `/` in the object key to group objects into outline folders:

```ts
sheet.object('Basics / Boxes / box-0', { x: 0 })
sheet.object('Basics / Boxes / box-1', { x: 0 })
```

## Transient and static props

- **`transient`**: left out of the state file, for tweaks that only matter while
  editing, such as an orbit toggle. They can't be sequenced.
- **`static`**: saved, but can't be sequenced. For constants you still want to
  edit.

```ts
sheet.object(
  'Camera',
  { zoom: 1, orbitEnabled: true },
  { transient: ['orbitEnabled'], static: ['zoom'] },
)
```

A path is written with dots (`'rotation.x'`) or as an array, and a prefix covers
everything under it. A path that matches no prop throws outside production.

The Three.js [`autoAddObject()`](../integrations/three-js.md#autoaddobject)
takes the same two options.

## API

[Sheet object API](/api/backstage-core.isheetobject),
[`onChange`](/api/backstage-core), [`val`](/api/backstage-core)
