---
title: 3D viewport
order: 12
---

# 3D viewport

In a Three.js project, look around the scene with your own camera, click objects
to select them and move them with handles. A developer
[sets this up](../integrations/three-js.md); without that, these controls aren't
in the toolbar.

<Shot name="viewport" alt="A 3D scene in orbit camera mode with a selected object, move handles and the 3D tools in the toolbar" />

<DemoLink name="objects-made-in-studio">
  The scene in the picture. Switch to <strong>Orbit camera</strong> and move something.
</DemoLink>

## Scene camera and orbit camera

The switch in the toolbar has two sides:

- **Scene camera** shows what visitors see.
- **Orbit camera** is a free camera for looking around while you work. It
  doesn't change the site, and it starts where the scene camera is.

When the project has several scenes, a **Scene: …** menu chooses one. With
several cameras, a **Camera: …** menu chooses the scene camera; **Timeline**,
where there is one, follows the camera cuts in the animation.

## Moving around

In the orbit camera:

| Do                                         | To    |
| ------------------------------------------ | ----- |
| Drag                                       | turn  |
| Right-drag, or `Ctrl`/`Cmd`/`Shift` + drag | slide |
| Scroll, or drag with the middle button     | zoom  |

## Orbit mode tools

With the orbit camera on, the toolbar has more tools. **Frame selection** and
**Isolate selected** appear once something is selected, and the gizmo tools once
**Transform controls** is on too.

| Tool                                       | Does                                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| **Frame selection**                        | move the orbit camera to fit the selected object                            |
| **Isolate selected** / **Show everything** | show only that object and the lights, then all again                        |
| **View**                                   | shading: **Shaded**, **Wireframe**, **Normals** or **Clay**                 |
| **View** → **Selection box**               | a box around the selection                                                  |
| **View** → **Light helpers**               | outlines of the lights and their shadow cameras                             |
| **View** → **Fog**                         | show the scene's fog, which the orbit camera leaves off                     |
| **Show scene camera helper**               | draw what each of the scene's cameras can see                               |
| **Show scene lines**                       | make lines and curves easier to see                                         |
| **Show transform controls**                | handles (a gizmo) on the selected object                                    |
| **Translate**, **Rotate**, **Scale**       | what the handles do                                                         |
| **World space**, **Local space**           | line the handles up with the scene, or with the object                      |
| **Snapping**                               | move in steps. Hold `Shift` while dragging to switch snapping for that drag |

Drag an arrow or ring to change one axis, a square for two, or the middle circle
for all of them. X is red, Y green and Z blue, and the handle under the pointer
turns yellow. Only what you moved is written, so no keyframes appear on other
props.

A selected object's [camera path](./camera-paths.md#edit-the-line) is drawn in
the scene, with buttons to add, smooth and delete points.

These only change your view in Studio, not the animation or the site. Studio
remembers them for each scene. Leaving the orbit camera or changing scene ends
isolation.

For the keys, see [Keyboard and mouse](./shortcuts.md#_3d-view).

## Selection sync

Click an object in the orbit camera and the outline selects it. Select it in the
outline and the scene draws a box around it. Meshes, lines, points, sprites,
lights, cameras and empty groups can be picked, if the project has registered
them; hidden objects can't.

`Ctrl`/`Cmd` or `Shift` + click adds an object or takes it out. Each gets a box,
and the gizmo sits on the last one. Clicking empty space keeps the selection;
`Escape` clears it.

## Camera view

The **Camera view** button opens a pane showing what the scene camera sees while
you look around with the orbit camera. It has no helpers, boxes or shading
modes. Dock it or let it float like any [pane](./settings-and-layout.md#panes).
With several cameras, a menu in the pane chooses one.

The picture takes the shape of the pane, so resize the pane to check your
framing on a phone or a wide screen. The camera sees what it would if your
canvas had that shape: as much from top to bottom, and more or less at the
sides. **Page shape** shows the canvas's own shape instead.

The pane doesn't resize your canvas, so your site's own resize code doesn't run.
A site that moves its camera, changes its field of view or lays out its scene
differently on a narrow screen won't do that here; use the
[phone and tablet preview](./page-sizes.md#phone-and-tablet-preview) for that.
Effects that depend on the canvas, such as a vignette, keep the canvas's shape
and are cut off or shrunk with the picture.

**Move** and **Aim** let you drag in the picture to place the camera:

- **Move** takes the camera sideways, up and down; **Aim** turns it. Scroll to
  go nearer or further. `Shift` swaps the two while you drag, and `Escape`
  cancels.
- This changes the camera's `position` and `rotation`, adding keyframes if they
  are sequenced. While the camera follows a [camera path](./camera-paths.md), it
  changes the path instead: **Move** bends it and **Aim** sets a look key.
- They're off for a camera that isn't in the outline.

## Scene inspector

The **Scene inspector** button, there with either camera, opens a pane that
looks inside the scene. It's mostly for developers.

- A tree of every object, including ones not in the outline. Search it by name,
  and hide, frame or isolate an object with the buttons on its row.
- Details of the selected object's geometry, material, textures and shaders.
- A banner listing materials whose shaders failed, where the renderer reports
  it.
- A **Textures** tab with every texture, largest first, and its estimated
  memory.

Drag the top edge of the details area to resize it, and double-click the edge to
reset it.

## Phone and tablet preview

Picking, the gizmo and the orbit camera also work in the
[phone and tablet preview](./page-sizes.md#phone-and-tablet-preview).
