---
title: Camera paths
order: 8
---

# Camera paths

A path is a line through space that a camera, or any other object, moves along.
It keeps three things apart, so you can change one without the others:

- **The line:** where it goes.
- **The timing:** when it gets to each point, and where it waits.
- **The look:** what it faces on the way.

To define paths in code, see [Camera paths in code](../build/camera-paths.md).

::: info

**Not in Backstage Lite:** An animation clip plays the path, and Lite has none.

:::

<Shot name="camera-path" alt="A camera path seen from above, through three arches and around a sculpture, with its points and look keys in the sequencer" />

<DemoLink name="camera-paths">
  The scene in the picture. Bend the path in the viewport and slow it down in the sequencer.
</DemoLink>

## Put a camera on a path

A path is a prop on an object. Your developer can add one in code, or let you
add a **Path** object [in Studio](./adding-objects.md#in-studio).

1. Right-click the camera and choose **Add animation from…**
2. Pick the path and click **Add clip**.

The [animation clip](./animation-clips.md) sets the camera's position and
rotation. Move, stretch and loop it like any other clip.

With **Add to values**, the camera moves as far as the path does from wherever
it is, and keeps its own rotation.

You can also have a [coding agent edit paths](../agents/what-agents-can-do.md).

## Edit the line

With the [Three.js extension](../integrations/three-js.md#studio-development),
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
[Camera view](./viewport.md#camera-view). Resize the pane to check the path at
other screen shapes.

The curve through a point follows from the points next to it, until you drag one
of its handles. The toolbar has buttons to add a point at the playhead or after
the end, to delete one, and to smooth it, which removes its handles.

**From the camera's own view:** with the scene camera on and the playhead in the
clip, the toolbar has two more buttons:

- **Move the camera:** drag the view and the path bends, so that the camera is
  there at that moment. Scroll to go nearer.
- **Turn the camera:** drag to look somewhere else. This changes the look key at
  the playhead, or adds one.

**Move** and **Aim** in the [Camera view](./viewport.md#camera-view) do the same
in its picture. Use them in orbit mode to see the line bend.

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
and choose **Path settings**, or click the `path` prop in the Details pane.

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

## Several paths

- **One after the other:** put several path clips on the camera. Between them
  the view cuts.
- **A shake or drift on top:** add a clip of an animated object with **Add to
  values**.
- **On phones:** a [sequence variant](../build/variants.md) can have its own
  version of the path.
- **In several scenes:** clips can play a path from any sheet, or make its
  object [shared](../build/shared-objects.md).

## Limits

- A path can't have keyframes of its own, and one path can't blend into another.
- If a path is only in your code and nobody has saved a change to it, the object
  that has it must be on the page for the clip to play.
- Looking straight up or down stops just short of vertical.
