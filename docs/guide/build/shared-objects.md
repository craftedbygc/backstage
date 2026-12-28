---
title: Shared objects
order: 5
---

# Shared objects

The same car can appear in two scenes, each with its own [sheet](./sheets.md).
By default the two objects are unrelated, so a change to the paint has to be
made twice. Give them the same **shared key** and they show the same values.

```ts
import { getProject, types } from '@unseenco/backstage'
import state from './state.json'

const project = getProject('My Project', { state })
const sceneA = project.sheet('Scene A')
const sceneB = project.sheet('Scene B')

const carProps = {
  position: { x: 0, y: 0, z: 0 },
  roughness: types.number(0.5, { range: [0, 1] }),
}

// Shared under its own key, "Car"
sceneA.object('Car', carProps, { shared: true })

// Another key on its sheet, the same shared object
sceneB.object('Props / Car', carProps, { shared: 'Car' })
```

Change the roughness in either scene and both follow. Shared values live in the
project's state file, so production reads them the same way as any other value.

In the demo, one lamp stands in two rooms. Scroll to **Shared Materials /
Enamel** and change **color**: both lamps follow. The glow is each room's own.

<Demo name="shared-objects" panes="details" select="Day::Lamp / Shade" />

## What is shared

- **Static values only.** Sequences belong to a sheet. A prop you animate takes
  its values from that sheet's sequence, and the other sheets keep the shared
  value. To reuse animation, use
  [animation clips](../studio/animation-clips.md).
- **Every prop, including transforms**, unless you list it in `local`:

  ```ts
  sceneB.object('Car', carProps, { shared: { local: ['position'] } })
  // with another key: { shared: { key: 'Car', local: ['position'] } }
  ```

  Paths work as in
  [`transient` and `static`](./objects.md#transient-and-static-props): dots or
  arrays, and a prefix covers everything under it.

- **Not** `transient` or `persist: false` props, which are never saved.

The objects don't need the same props. Each one reads the shared values its own
config has, and ignores the rest.

Pass `{ shared: false }` to stop sharing. The shared values stay in the state
file.

## In Studio

A link icon marks a shared object in the outline and in the Details pane. Hover
it to see the sheets that share it.

Editing a shared prop changes it on **every** sheet. To make one sheet
different, right-click the prop:

- **Override on this sheet** gives this sheet its own value, starting at the one
  it shows. Edits here then stay here. An overridden prop has a marked top-right
  corner in the Details pane.
- **Use shared value** drops the sheet's own value.
- **Use this value on every sheet** makes this value the shared one, and drops
  the values the other sheets had instead.

Hover a prop to see where its value comes from. The object's own menu has the
same actions for all its props.

**Reset to default** resets a shared prop on every sheet, and an overridden one
on this sheet only.

If a [variant](./variants.md) has its own version of the object, edits made
while that variant is shown stay in it. Shared values have no variants of their
own.

## Sharing objects you already have

Add `shared` in code. Nothing moves: the values each sheet has saved are now its
overrides. On the sheet that has the values you want, right-click the object and
choose **Use these values on every sheet**. That's one undo step.

If you remove `shared` again, each object falls back to the values saved on its
own sheet.

## Shared objects or sheet instances?

[Instances of one sheet](./sheets.md#sheet-instances) share everything:
keyframes, static values and variants. Use them for the same animation in
several places, and shared objects for the same thing in different animations.

## With Three.js

The
[`autoAdd*` helpers](../integrations/three-js.md#the-same-object-in-several-scenes)
take the same option, except `autoAddCameraSwitcher()`. A material used by
meshes in several scenes is shared without it, and one `Object3D` can be on
several sheets.

## State file

Shared values are saved under a reserved sheet id, `$shared`.
`project.sheet('$shared')` throws.

```json
"sheetsById": {
  "$shared": {
    "staticOverrides": { "byObject": { "Car": { "roughness": 0.2 } } }
  },
  "Scene B": {
    "staticOverrides": { "byObject": { "Props / Car": { "position": { "x": 4 } } } }
  }
}
```

## API

[`ISheetObjectOptions.shared`](/api/backstage-core)
