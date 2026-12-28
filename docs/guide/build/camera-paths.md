---
title: Camera paths in code
order: 11
---

# Camera paths in code

`types.path()` is a line through space that a camera or other object moves
along. Editors change its line, timing and look in
[Studio](../studio/camera-paths.md), where an animation clip plays it.

::: info

**Not in Backstage Lite:** Lite can't play a path.

:::

<Demo name="camera-paths" panes="sequencer" />

## Add a path

```ts
import { getProject, types } from '@unseenco/backstage'
import { autoAddCamera } from '@unseenco/backstage/threejs'
import { PerspectiveCamera } from 'three'
import state from './state.json'

const sheet = getProject('My project', { state }).sheet('Scene')
const camera = new PerspectiveCamera()

sheet.object('Fly through', {
  path: types.path({
    points: [
      [0, 1.7, 20],
      [0, 1.8, 11],
      [-6, 3, 4],
      [2, 4, -8],
    ],
  }),
})
autoAddCamera(camera, sheet)
```

Then in Studio, right-click the camera, choose **Add animation from…** and pick
the path. The clip sets the camera's position and rotation.

The path in your code is where people start. Once someone changes it in Studio,
the saved one is used. To let people make paths without code, register the
`Path` factory of
[`addObjectFactories()`](../integrations/three-js.md#adding-objects-in-studio).

## What can move along it

Any object with number props for at least two of `x`, `y` and `z`, under
`transform.position`, `position` or at the top level. If it has
`transform.rotation` or `rotation` too, the path turns it, in radians and in the
order `XYZ`. The [Three.js helpers](../integrations/three-js.md) name them like
this.

A camera looks along -z. An object without a `focalLength`, `fov` or `near` prop
is not a camera, and gets its front, +z, turned to where the path looks.

The points of the path are in the space of the object's parent, as its position
is.

## From Blender

`pathFromGLB()` makes a path from a GLB that `GLTFLoader` loaded:

```ts
import { pathFromGLB } from '@unseenco/backstage/threejs'

const gltf = await new GLTFLoader().loadAsync('/scene.glb')

sheet.object('Fly through', {
  path: types.path(pathFromGLB(gltf, { camera: 'Camera' })),
})
```

There are three ways to tell it what to use:

- **`{ camera: 'Camera' }`** follows an animated camera: its line, its timing
  and where it looks. It also works if the camera follows a curve or tracks an
  object in Blender. The path has as few points as it takes to stay close to the
  original, so it is easy to edit.
- **`{ object: 'Drone' }`** does the same for anything else that is animated.
- **`{ curve: 'Path' }`** takes the points and handles of a Blender curve
  exactly. Its timing and look are yours to make.

A GLB can't hold curves, so `curve` needs a small Blender add-on. Download
[backstage_paths.py](https://backstage.unseen.co/docs/backstage_paths.py),
install it with **Edit > Preferences > Add-ons > Install from Disk**, and export
as usual. It uses the first spline of each curve. It works in Blender 3.6 and
later.

The lens isn't part of a path. Keyframe the camera's `focalLength` for that.

### When the Blender file changes

As long as nobody has changed the path in Studio, a new export changes it on the
page. After that the saved path is used. To take the new line and keep your
timing and look keys, open the
[path settings](../studio/camera-paths.md#path-settings) and choose **Take line
from code**.

## Without a clip

`samplePath()` gives the position and rotation at any point from 0 to 1, for a
path that follows something else, such as a drag:

```ts
import { getProject, samplePath, types } from '@unseenco/backstage'
import { PerspectiveCamera } from 'three'

const sheet = getProject('My project').sheet('Scene')
const fly = sheet.object('Fly through', {
  path: types.path({
    points: [
      [0, 1.7, 20],
      [2, 4, -8],
    ],
  }),
})
const camera = new PerspectiveCamera()

function follow(progress: number) {
  const { position, rotation } = samplePath(fly.value.path, progress)
  camera.position.copy(position)
  camera.rotation.set(rotation.x, rotation.y, rotation.z)
}
```

Pass `{ isCamera: false }` for other objects, and `positionOf: (key) => …` if
the path looks at objects. For scroll you don't need it: put the clip on a
[page-mode](./scroll.md#page-mode) sheet.

## In code

Everything you can edit can also be in the default:

```ts
types.path({
  points: [
    [0, 1.7, 20],
    { pos: [0, 1.8, 11], at: 0.3, hold: 0.05 },
    { pos: [-6, 3, 4], in: [2, 0, 3], out: [-2, 0, -3] },
    [2, 4, -8],
  ],
  look: [
    { to: 'ahead' },
    { after: 1, k: 0, to: 'ahead' },
    { after: 1, k: 1, to: { type: 'object', key: 'Statue' } },
  ],
  easeIn: 0.1,
  easeOut: 0.3,
  lean: 0.3,
})
```

| Field                | What it is                                                                                                                     | Default     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| `points`             | At least two, as `[x, y, z]` or an object with `pos`                                                                           |             |
| `points[].at`        | When to get there, from 0 to 1 over the clip                                                                                   | By distance |
| `points[].hold`      | How long to wait there, as a share of the clip                                                                                 | `0`         |
| `points[].in`, `out` | The Bézier handles, relative to the point                                                                                      | Smooth      |
| `look`               | Look keys                                                                                                                      | Ahead       |
| `look[].after`, `k`  | The key comes after this point (its index or `id`), `k` of the way in time to the next one (0 to 1)                            | `0`, `0`    |
| `look[].to`          | `'ahead'`, `[x, y, z]`, `{ type: 'object', key }`, `{ type: 'ahead', distance }` or `{ type: 'angle', yaw, pitch }` in radians |             |
| `look[].ease`        | The easing to the next key: four Bézier numbers, a spring, a bounce, or `'hold'` for a cut                                     | Calm        |
| `look[].turn`        | `'left'` or `'right'`                                                                                                          | Shortest    |
| `closed`             | Whether it goes back to the first point                                                                                        | `false`     |
| `timing`             | `'points'` or `'even'`                                                                                                         | `'points'`  |
| `easeIn`, `easeOut`  | Shares of the clip, from 0 to 1                                                                                                | `0.25`      |
| `lean`               | From -2 to 2                                                                                                                   | `0`         |
