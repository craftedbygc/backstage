---
title: 'Three.js cameras and scenes'
order: 3
---

# Three.js cameras and scenes

Editing cameras, cutting between them on the timeline, and apps with more than
one scene. In Studio, see [3D viewport](../studio/viewport.md); to move a camera
along a path, [Camera paths](../build/camera-paths.md).

This one cuts between three cameras on its timeline. The **Camera** menu in the
toolbar picks one yourself:

<Demo name="materials-and-cameras" panes="sequencer" />

For several scenes, see the
[Three.js scenes demo](https://backstage.unseen.co/playground/shared/threejs-scenes/).

## autoAddCamera

Registers camera transform (`position` and `rotation`, no `scale`) and lens
props (`focalLength`, `near`, `far`, `zoom`). `autoAddObject()` passes any
camera to it, so you can use either.

```ts
import { autoAddCamera } from '@unseenco/backstage/threejs'

autoAddCamera(camera, sheet, { objectKey: 'Main camera', exclude: ['zoom'] })
```

Two options are only for cameras. `scene` adds the camera to that scene if it
has no parent, which the gizmo needs. `sensorHeight` (in mm, default 24)
converts between focal length and field of view.

Otherwise nothing is added to the scene, so a camera costs no draw call and
doesn't show up in your own raycasts. In orbit mode you can still click a
registered camera, light or empty group: Studio picks them by their position,
without adding anything to the scene.

## autoAddCameraSwitcher

Cut between cameras from the timeline. It registers one prop, `camera`, that you
keyframe:

```ts
import { autoAddCameraSwitcher } from '@unseenco/backstage/threejs'

const switcher = autoAddCameraSwitcher(sheet, [
  { name: 'Wide', camera: wideCamera },
  { name: 'Close-up', camera: closeCamera },
])

renderer.render(scene, switcher.getCamera())
```

- `getCamera()` and `getCameraName()` give the camera the sequence has cut to,
  and `onChange(callback)` runs on every cut. `dispose()` removes it.
- The names are saved in your keyframes, so keep them stable. An unknown name
  falls back to the first camera.
- This works in production. In Studio, pass it to the extension as
  `scenes: [{ scene, cameraSwitcher: switcher }]`. The Camera menu then starts
  with **Timeline**, which follows the cuts, and lists each camera so you can
  preview it.
- Call `updateProjectionMatrix()` on every camera when the window is resized,
  not only the active one.

## Scenes and orbit mode

Give `buildExtension()` one entry per scene, and the toolbar has a scene menu.
Your render loop still decides what to draw, so follow the switch:

```ts
let activeScene = scene

const devtools = buildExtension({
  renderer,
  studio,
  scenes: [
    { name: 'Main', scene, camera },
    { name: 'Shop', scene: shopScene, camera: shopCamera },
  ],
  onSceneSwitch: (name, next) => (activeScene = next),
  onOrbitModeSwitch: (orbit) => console.log('orbit mode', orbit),
})
studio.extend(devtools.extension)

function render() {
  devtools.update()
  devtools.render((view) => renderer.render(activeScene, view))
  requestAnimationFrame(render)
}
render()

// Elsewhere, from the returned API:
devtools.switchScene('Shop') // or index
devtools.getActiveSceneName()
devtools.isOrbitMode()
const off = devtools.onSceneSwitch((name) => {})
off() // unsubscribe
```

The choice of scene, camera and orbit mode is restored when the page loads. Pass
the callbacks in the config, as above, to be told then too. A scene without a
`name` uses `scene.name`, then `Scene`.

Multi-scene setups hide sheets that only contain objects in **inactive** scenes
from the outline (updates on scene switch). `switchScene()` does nothing for an
unknown name or an index out of range.

In orbit mode the orbit camera starts at the active camera's world position, and
its aspect ratio follows the canvas.

### Several cameras per scene

Pass more cameras with `cameras`. `camera` stays the default:

```ts
const devtools = buildExtension({
  renderer,
  studio,
  scenes: [
    {
      name: 'Main',
      scene,
      camera: mainCamera,
      cameras: [wideCamera, { name: 'Close up', camera: closeCamera }],
    },
  ],
  onCameraSwitch: (name, camera, sceneName) => {},
})

devtools.switchCamera('Close up') // a name, an index or the camera itself
devtools.getActiveCameraName()
const off = devtools.onCameraSwitch((name, camera, sceneName) => {})
```

With more than one camera, the toolbar shows a **Camera** menu. A camera is
named by the name you give it, then by `camera.name`, then `Camera`, `Camera 2`,
and so on. The choice is saved per scene. `onCameraSwitch` fires when the active
camera of a scene changes, not when you switch scenes: call `getCamera()` after
a scene switch. `switchCamera()` does nothing for an unknown camera or the
camera that is already active.
