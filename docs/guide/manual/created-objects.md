# Objects made in Studio

Objects come from your code. To let people add more of them in Studio, a light,
a sticker, a place for the camera to look, register a **factory**: a function
that makes one.

```ts
const stickers = sheet.factory('Sticker', ({key}) => {
  const el = document.createElement('img')
  document.body.append(el)

  sheet
    .object(key, {src: types.image(''), x: 0, y: 0})
    .onValuesChange((v) => applySticker(el, v))

  return () => el.remove()
})
```

The function gets the `key` for the new object. It has to call
`sheet.object(key, …)` before it returns, and return a **cleanup function** that
takes away what it added to the page. Cleanup runs when the object is deleted,
undone or hot reloaded, and when the sheet is unloaded.

::: warning Ship the factory The saved objects are made with it on your live
site too, so don't put it behind a development check. :::

## In Studio

A sheet with factories has a plus beside it in the outline.

- **New:** click the plus, or right-click the sheet, and pick what to add. Type
  a name or keep the one that's filled in. The object appears selected, in a
  folder named after its factory. Right-clicking that folder adds to it.
- **Duplicate:** right-click an object that was made in Studio. The copy has the
  same values and keyframes.
- **Delete:** also in that menu. It removes the object with its values and
  keyframes.

With [several of them selected](./studio.md#select-several-objects),
**Duplicate** and **Delete** do it for all. Each is one undo step. Objects from
your code don't have Duplicate and Delete, because Studio can't change your
code.

A name can't be changed later: it is how the values and keyframes are saved. To
rename an object, delete it and make a new one. A new object always starts from
the values in your code. To give people more to choose from, add props.

## Finding the objects in code

```ts
stickers.objects // the ones on the page now
const stop = stickers.onChange((objects) => {}) // now, and when one is added or removed
stickers.dispose() // unregisters the factory and removes its objects from the page
```

`dispose()` keeps what is saved, so the objects return when you register the
factory again.

An object made in Studio does nothing your code doesn't know about. If a camera
should look at a point someone adds, your code has to find it:

```ts
points.onChange(([first]) => {
  target = first
})
// each frame
if (target) camera.lookAt(target.value.x, target.value.y, target.value.z)
```

## Three.js

`addObjectFactories(scene, sheet)` registers an empty point, a light, a
primitive mesh and a [path](./camera-paths.md), and `addObjectFactory()` does it
for your own objects and models. See
[Adding objects in Studio](../extensions/threejs.md#adding-objects-in-studio).

## When things load

Objects appear as soon as their factory is registered, before `project.ready`,
with or without Studio.

- **A factory registered later**, in a lazy route for example: its objects
  appear then. Until that happens their values are kept.
- **Slow assets:** the function has to be synchronous. Make a placeholder, such
  as an empty element or `Group`, and load into it.
- **Not published yet:** these objects are in your browser's storage, so after a
  reload they appear at `project.ready`, slightly later than the others.
- **Hot reload:** registering the same name again removes the old objects and
  makes new ones. Without a cleanup function you would see each one twice, so a
  factory that returns none warns in development.
- **Sheet instances:** the objects are saved with the sheet, so every instance
  that registers the factory gets its own copy. Studio's outline shows the
  `default` instance, so register it there too.

## Missing factories

If you rename or remove a factory, its objects can't be made. The page works
without them, and Studio lists them greyed out with **No factory called
Sticker**. Right-click one to delete it, or register the factory again to get it
back. The same happens with a [remote version](./remote-versions.md) from a
build that has a factory yours doesn't.

If your code makes an object with the same key as one made in Studio, the one in
your code is used and Backstage warns about it. Rename yours, and the other one
comes back.

## With shared objects

The [`shared`](./shared-objects.md) option your factory passes decides what a
duplicate is linked to:

- **A fixed key**, `{shared: 'Sun'}`: every object from the factory shows the
  same values, and so does a duplicate.
- **`{shared: true}`**: each object shares under its own key, so a duplicate
  starts with the same values and is then on its own.

Deleting an object keeps its shared values, as other sheets may use them.

## Working with others

If two people add different objects, a merge keeps both. If both make one with
the same name, or one deletes an object the other changed, you choose which to
keep. See [Remote versions](./remote-versions.md).

## State file

The sheet lists what was made, and with which factory. Values and keyframes are
saved like any other object's.

```json
"Scene A": {
  "createdObjects": {"Sticker / Star": {"factory": "Sticker"}},
  "staticOverrides": {"byObject": {"Sticker / Star": {"x": 40}}}
}
```

Factories work the same in [Backstage Lite](../backstage-lite/index.md).

## API

[`ISheet.factory`](/api/backstage-core)
