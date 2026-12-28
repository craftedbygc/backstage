# Camera paths

> **Not in Backstage Lite:** An animation clip plays the path, and Lite has
> none.

A path is a line through space that a camera, or any other object, moves along.
It keeps three things apart, so you can change one without the others:

- **The line:** where it goes.
- **The timing:** when it gets to each point, and where it waits.
- **The look:** what it faces on the way.

A path is a prop, and an [animation clip](./animation-clips.md) plays it.

```ts
import {getProject, types} from '@unseenco/backstage'
import {autoAddCamera} from '@unseenco/backstage/threejs'

const sheet = getProject('My project').sheet('Scene')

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
the path. The clip sets the camera's position and rotation. You can move,
stretch, trim and loop it like any other clip.

The path in your code is where people start. Once someone changes it in Studio,
the saved one is used. To make paths in Studio without any code, register the
`Path` factory of
[`addObjectFactories()`](../extensions/threejs.md#adding-objects-in-studio).

## What can move along it

Any object with `transform.position`, `position`, or `x` and `y` props that are
numbers. If it has `transform.rotation` or `rotation` too, the path turns it, in
radians and in the order `XYZ`. The [Three.js helpers](../extensions/threejs.md)
name them like this.

A camera looks along -z. An object without a `focalLength`, `fov` or `near` prop
is not a camera, and gets its front, +z, turned to where the path looks.

The points of the path are in the space of the object's parent, as its position
is.

## Edit the line

With the [Three.js extension](../extensions/threejs.md#studio-development),
select the path or the camera and turn on orbit mode. The path is drawn in the
scene.

| Do                             | To                                          |
| ------------------------------ | ------------------------------------------- |
| Drag a point                   | Move it. Selecting one also shows the gizmo |
| Drag the line                  | Bend it                                     |
| Double-click the line          | Add a point there                           |
| Drag a handle of a point       | Shape the curve through it                  |
| `Alt`/`Option` + drag a handle | Move that handle without the other one      |
| `Delete`                       | Delete the selected point or look key       |
| `Escape`                       | Cancel the drag, or select nothing          |

To see what the camera sees while you do this, open the
[Camera view](../extensions/threejs.md#camera-view).

The curve through a point follows from the points next to it, until you drag one
of its handles. The toolbar has buttons to add a point at the playhead or after
the end, to delete one, and to smooth it, which removes its handles.

**From the camera's own view:** with the scene camera on and the playhead in the
clip, the toolbar has two more buttons:

- **Move the camera:** drag the view and the path bends, so that the camera is
  there at that moment. Scroll to go nearer.
- **Turn the camera:** drag to look somewhere else. This changes the look key at
  the playhead, or adds one.

**Move** and **Aim** in the [Camera view](../extensions/threejs.md#camera-view)
do the same in its picture. Use them in orbit mode to see the line bend.

## Edit the timing

Double-click the clip in the sequencer. Two rows unfold under it: **Points** and
**Look**.

On the **Points** row, each dot is a point of the path at the time the camera
gets there, with the speed drawn behind it.

- **Drag a dot** left to get there sooner, or right to get there later. Points
  you haven't timed spread out between those you have, by distance.
- **Right-click a dot** and choose **Wait here** to stop at it for a while. Drag
  the end of the bar to change how long, or `Alt`/`Option` + drag the dot.
- **Double-click the row** to add a point there.

While the rows are unfolded, the playhead snaps to the points and look keys when
you drag it over them. The button at the start of each row adds a point or look
key at the playhead. When the playhead is on one, the button removes it. Both
rows also have this in their right-click menu, with **Add point here** or **Add
look key here** for the place you clicked.

## Path settings

Click the gear next to the clip's name in the sequencer, right-click the clip
and choose **Path settings**, or click the `path` prop in the Details Panel.

- **Closed:** goes from the last point back to the first. Loop the clip too, and
  set the eases to 0, for a move without a seam. The camera turns back to its
  first look key on the way from the last point to the first.
- **Speed:** **Even** is one speed all the way. The dots can't be dragged then.
  Their times are kept, so **By points** brings them back.
- **Ease in** and **Ease out:** how much of the clip it takes to get up to speed
  and to slow down.
- **Lean into corners:** how far to tilt in a turn. 0% stays level, and less
  than that leans out.
- **Smooth line** removes all handles. **Reset timing** times every point by
  distance again.

## Edit the look

Without look keys, the camera looks ahead along the path. Double-click the
**Look** row to add a key, and click a key to choose what it looks at:

- **Ahead:** the path itself, a distance further along.
- **Point:** a place in space. In orbit mode you can drag it.
- **Object:** an object on the path's sheet, followed as it moves. Choose it
  from the list, or click the eyedropper and then the object in the scene.
  `Escape` cancels.
- **Angle:** a fixed direction.

A key holds from its time on. Between two keys with different targets the camera
turns from one to the other. Click the bar between them for the easing, or drag
it to move both keys and keep the length of the turn. For a calm move, give the
same target two keys, and let the turn happen between the second one and the
next target's first.

The camera takes the shortest way round. If it should go the other way, set
**Turn to the next key** to **Left** or **Right**.

A red mark on the row is where the camera turns faster than 120° a second. That
usually means the path comes very close to what it looks at.

Drag a key to another time. Move the pointer over a dot on the **Points** row to
snap to that point. Look keys also move along with the points when you retime
those.

::: warning

**Object** uses the object's own position. If the object is inside a parent that
moves or is not at the origin, the camera looks at the wrong place. Use a
**Point**, or an object that is directly in the scene.

:::

## From Blender

`pathFromGLB()` makes a path from a GLB that `GLTFLoader` loaded:

```ts
import {pathFromGLB} from '@unseenco/backstage/threejs'

const gltf = await new GLTFLoader().loadAsync('/scene.glb')

sheet.object('Fly through', {
  path: types.path(pathFromGLB(gltf, {camera: 'Camera'})),
})
```

There are three ways to tell it what to use:

- **`{camera: 'Camera'}`** follows an animated camera: its line, its timing and
  where it looks. It also works if the camera follows a curve or tracks an
  object in Blender. The path has as few points as it takes to stay close to the
  original, so it is easy to edit.
- **`{object: 'Drone'}`** does the same for anything else that is animated.
- **`{curve: 'Path'}`** takes the points and handles of a Blender curve exactly.
  Its timing and look are yours to make.

A GLB can't hold curves, so `curve` needs a small Blender add-on. Download
[backstage_paths.py](https://backstage.unseen.co/docs/backstage_paths.py),
install it with **Edit > Preferences > Add-ons > Install from Disk**, and export
as usual. It uses the first spline of each curve. It works in Blender 3.6 and
later.

The lens isn't part of a path. Keyframe the camera's `focalLength` for that.

### When the Blender file changes

As long as nobody has changed the path in Studio, a new export changes it on the
page. After that the saved path is used. To take the new line and keep your
timing and look keys, open the [path settings](#path-settings) and choose **Take
line from code**.

## Without a clip

`samplePath()` gives the position and rotation at any time from 0 to 1, for a
path that follows something else, such as a drag:

```ts
import {samplePath} from '@unseenco/backstage'

const {position, rotation} = samplePath(fly.value.path, progress)
camera.position.copy(position)
camera.rotation.set(rotation.x, rotation.y, rotation.z)
```

Pass `{isCamera: false}` for other objects, and `positionOf: (key) => …` if the
path looks at objects. For scroll you don't need it: put the clip on a
[page-mode](./sheet-modes.md) sheet.

## In code

Everything you can edit can also be in the default:

```ts
types.path({
  points: [
    [0, 1.7, 20],
    {pos: [0, 1.8, 11], at: 0.3, hold: 0.05},
    {pos: [-6, 3, 4], in: [2, 0, 3], out: [-2, 0, -3]},
    [2, 4, -8],
  ],
  look: [
    {to: 'ahead'},
    {after: 1, k: 0, to: 'ahead'},
    {after: 1, k: 1, to: {type: 'object', key: 'Statue'}},
  ],
  easeIn: 0.1,
  easeOut: 0.3,
  lean: 0.3,
})
```

| Field                | What it is                                                                                                               | Default     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------- |
| `points`             | At least two, as `[x, y, z]` or an object with `pos`                                                                     |             |
| `points[].at`        | When to get there, from 0 to 1 over the clip                                                                             | By distance |
| `points[].hold`      | How long to wait there, as a share of the clip                                                                           | `0`         |
| `points[].in`, `out` | The Bézier handles, relative to the point                                                                                | Smooth      |
| `look`               | Look keys                                                                                                                | Ahead       |
| `look[].after`, `k`  | The key comes after this point (its index or `id`), `k` of the way in time to the next one (0 to 1)                      | `0`, `0`    |
| `look[].to`          | `'ahead'`, `[x, y, z]`, `{type: 'object', key}`, `{type: 'ahead', distance}` or `{type: 'angle', yaw, pitch}` in radians |             |
| `look[].ease`        | The easing to the next key: four Bézier numbers, a spring, a bounce, or `'hold'` for a cut                               | Calm        |
| `look[].turn`        | `'left'` or `'right'`                                                                                                    | Shortest    |
| `closed`             | Whether it goes back to the first point                                                                                  | `false`     |
| `timing`             | `'points'` or `'even'`                                                                                                   | `'points'`  |
| `easeIn`, `easeOut`  | Shares of the clip, from 0 to 1                                                                                          | `0.25`      |
| `lean`               | From -2 to 2                                                                                                             | `0`         |

## With a coding agent

An agent [connected to Studio](./dev-server.md#connect-claude-code) can edit the
points, the timing and the look, and put an object on a path. Ask for what you
want to see, such as "look at the statue from 3 to 6 seconds". The change is a
preview until you apply it. An agent can't add a new path in Studio: that needs
a `types.path()` prop in your code.

## Several paths

- **One after the other:** put several path clips on the camera. Between them
  the view cuts.
- **A shake or drift on top:** add a clip of an animated object with **Add to
  values**.
- **On phones:** a [sequence variant](./sheet-variants.md) can have its own
  version of the path.
- **In several scenes:** clips can play a path from any sheet, or make its
  object [shared](./shared-objects.md).

## Limits

- A path can't have keyframes of its own, and one path can't blend into another.
- If a path is only in your code and nobody has saved a change to it, the object
  that has it must be on the page for the clip to play.
- Looking straight up or down stops just short of vertical.
