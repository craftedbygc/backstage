---
title: 'Three.js'
order: 1
---

# Three.js

`@unseenco/backstage/threejs` makes Three.js objects editable in Studio without
wiring `sheet.object()` to each one, and adds an orbit camera, gizmos and
picking to Studio. To start from nothing, follow
[Add it to a Three.js project](../start/three-js.md).

| Import                                   | What it has                      | Ships to visitors |
| ---------------------------------------- | -------------------------------- | ----------------- |
| `@unseenco/backstage/threejs`            | `autoAdd*` helpers and factories | yes               |
| `@unseenco/backstage/threejs/extension`  | `buildExtension()`, the devtools | no                |
| [`/threejs/r3f`](./react-three-fiber.md) | React Three Fiber hooks          | hooks only        |

| Page                                              | Covers                                 |
| ------------------------------------------------- | -------------------------------------- |
| This page                                         | Devtools setup, objects, sharing       |
| [Materials and uniforms](./three-js-materials.md) | Shared materials, shaders, TSL         |
| [Cameras and scenes](./three-js-cameras.md)       | Cameras, camera cuts, several scenes   |
| [Rendering](./three-js-rendering.md)              | Renderer, WebGPU, post-processing, HMR |

Using the tools in Studio is in [3D viewport](../studio/viewport.md).

<Demo name="threejs-scenes" panes="outline,details" select="Planet::Planet" />

## Install

```bash
npm install @unseenco/backstage three
```

It needs `three` 0.185 or later. With [Backstage Lite](../lite/three-js.md), add
two aliases in your bundler.

## Studio (development)

The extension is on the **`/extension`** subpath, so production bundles don't
pull in Studio:

```ts
import studio from '@unseenco/backstage/studio'
import { buildExtension } from '@unseenco/backstage/threejs/extension'

studio.initialize()
const devtools = buildExtension({
  renderer,
  studio,
  scenes: [{ name: 'Main', scene, camera }],
})
studio.extend(devtools.extension)

// In your render loop:
devtools.update()
devtools.render((view) => renderer.render(scene, view))
```

`render()` passes the camera to draw with: yours, or the orbit camera in orbit
mode. `renderer.render(scene, devtools.getCamera())` does the same for a single
render call. With [post-processing](./three-js-rendering.md#post-processing),
use `render()`. To load all of this in development only, see the
[start page](../start/three-js.md#build-the-scene).

Studio's
[phone and tablet preview](../studio/page-sizes.md#phone-and-tablet-preview)
covers your page while it keeps running. Skip drawing then, but keep calling
`update()`:

```ts
devtools.update()
if (studio.ui.isPageCovered) return
devtools.render((view) => renderer.render(scene, view))
```

### Devtools options

| Option                                                   | Purpose                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `renderer`                                               | Your `WebGLRenderer` or `WebGPURenderer`. Required.                                                                 |
| `studio`                                                 | The `studio` import. Required.                                                                                      |
| `scenes`                                                 | `{ name?, scene, camera, cameras?, cameraSwitcher? }[]`. Required. See [Cameras and scenes](./three-js-cameras.md). |
| `selectionBox`                                           | Whether the selection box starts on. Default `true`. The View menu's choice is then saved per scene.                |
| `shortcuts`                                              | The [viewport keys](../studio/shortcuts.md#_3d-view) in orbit mode. Default `true`.                                 |
| `snap`                                                   | Gizmo snap steps. Default `{ translate: 0.5, rotate: 15, scale: 0.1 }`, with `rotate` in degrees.                   |
| `stats`                                                  | A line of renderer stats in the scene inspector. Default `false`.                                                   |
| `controlsElement`, `fitDockedCanvas`, `onViewportResize` | [Docked mode](./three-js-rendering.md#docked-mode)                                                                  |
| `onSceneSwitch`, `onCameraSwitch`, `onOrbitModeSwitch`   | [Callbacks](./three-js-cameras.md#scenes-and-orbit-mode)                                                            |

### Devtools from code

Besides `render()`, `update()` and `getCamera()`, the devtools have the scene
and [camera](./three-js-cameras.md) methods, `dispose()`, and:

```ts
devtools.frame(mesh) // switches to orbit mode; no argument frames the selection
devtools.isolate(mesh) // show only this object, and the lights
devtools.isolate(null) // show everything
```

The **Scene lines** tool skips three.js helpers, and anything under an object
with `userData.backstageIgnore = true`.

## autoAddObject

Registers a `THREE.Object3D` on a sheet. What it creates depends on the object's
type:

| Object                     | Props                                                                                                                                                                                                                                                     |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every object               | `visible` and `transform` (`position`, `rotation`, `scale`)                                                                                                                                                                                               |
| Mesh, line, points, sprite | `rendering` (`castShadow`, `receiveShadow`, `renderOrder`), plus the material props below                                                                                                                                                                 |
| Mesh with morph targets    | `morphs`: one 0–1 slider per target, by name                                                                                                                                                                                                              |
| Light                      | `light`: `color`, `intensity`, and whichever of `groundColor`, `distance`, `angle`, `penumbra`, `decay`, `width`, `height`, `target` and `castShadow` the light has. `shadow` (`intensity`, `bias`, `normalBias`, `radius`) when the light casts shadows. |
| Scene                      | `scene`: `background`, `backgroundIntensity`, `backgroundBlurriness`, `environment` (an [`.hdr` file](#environment-maps)), `environmentIntensity`, `backgroundRotation`, `environmentRotation` and `fog`, for whichever of them the scene has             |
| Camera                     | Use [`autoAddCamera`](./three-js-cameras.md#autoaddcamera). `autoAddObject` passes cameras on to it.                                                                                                                                                      |

Props that do nothing are left out. Directional, spot, point and hemisphere
lights have no `rotation` or `scale` (a directional or spot light aims at its
target), and ambient lights and light probes have no transform at all. A scene
has no transform. A light's `target` shows up only when the target isn't part of
the scene graph. If it is, move it as a normal object.

Material props cover the common three.js properties of each material type,
including `side`, `blending`, `transparent`, the depth and colour write flags,
`alphaTest`, `wireframe`, `flatShading`, `toneMapped`, `specular`, `shininess`,
`anisotropy`, `dispersion`, `clearcoatNormalScale`, `iridescenceThicknessRange`,
point `size` and line dashes. Colours keep their exact value until you edit
them, so registering a material doesn't change how it looks. Textures are
session-only, and custom shader uniforms go under `material.uniforms` (see
below).

- **Groups.** The details panel lists material props under collapsible headings
  (Surface, Clearcoat, Sheen, Iridescence, Transmission, Textures, Render
  state). Only the first ones start open. Prop paths have no group in them: it
  is `material.clearcoat`, not `material.Clearcoat.clearcoat`.
- **Angles** such as `rotation` show in degrees and are stored in radians, as
  three.js uses them.
- **HDR colours.** A colour that starts brighter than white, such as
  `new Color(4, 1, 0.5)` for bloom, gets a second prop for its brightness,
  `<colour>HdrIntensity`. The colour picker then sets the hue.
- **Texture repeat and offset** are opt-in. `textureTransforms: true` adds
  `mapTransform`, `normalMapTransform` and so on, each with `repeat` and
  `offset`, for the textures the material has.

Backstage only writes the values that changed. If your render loop drives
`uTime` or spins a mesh, editing another prop of the same object leaves it
alone.

Transforms also work on objects with `matrixAutoUpdate = false`: Backstage
updates their matrix for you.

```ts
import {
  autoAddObject,
  configureBackstageThreejs,
} from '@unseenco/backstage/threejs'

configureBackstageThreejs({
  autoAddObject: {
    exclude: { light: ['shadow'] },
    transient: ['material.map'], // session-only texture slots
  },
})

const sheetObject = autoAddObject(mesh, sheet, {
  objectKey: 'Hero mesh',
  // Merged with configureBackstageThreejs() defaults (dot or array paths)
  transient: ['someSessionFlag'],
  static: ['rendering.renderOrder'],
})
```

- **`transient`** / **`static`**: same semantics as `sheet.object()`
  ([Objects](../build/objects.md)).
- Unit-interval material scalars (`opacity`, `roughness`, `metalness`, …) use a
  **0–1** Studio range.
- Calling `autoAddObject` again for the same object and key returns the existing
  sheet object, so hot reload and React strict mode are safe. If a **different**
  object is registered under a key that is already in use, it takes the values
  too and Backstage warns once. Call [`detachAutoAdded()`](#teardown) on the old
  one first when you rebuild a scene.

### Exclude and include

A flat list such as `exclude: ['envMapIntensity']` applies to every category. To
be specific, pass a map with the categories `transform`, `material`, `uniforms`,
`light`, `scene`, `rendering` and `morphs`:

```ts
autoAddObject(mesh, sheet, {
  exclude: { material: ['envMapIntensity'], rendering: ['renderOrder'] },
})

autoAddObject(light, sheet, { include: { light: ['color', 'intensity'] } })
```

`include` is a whitelist. A flat `include` list filters only material props and
uniforms. To filter `light`, `scene`, `rendering` or `morphs`, use the map form.

## Environment maps

A scene registered with `autoAddObject()` has an `environment` prop. Drop an
`.hdr` file on it in Studio, or click to pick one, and it lights the scene.
There is nothing to wire up:

```ts
import { getProject } from '@unseenco/backstage'
import { autoAddObject } from '@unseenco/backstage/threejs'
import state from './state.json'

const project = getProject('My Project', {
  state,
  assets: { baseUrl: '/backstage-assets' }, // where production finds the file
})
autoAddObject(scene, project.sheet('Scene'))
```

With no file, or after removing it, the scene has the environment your code gave
it. The file is an [asset](../build/assets.md), so it reaches production the
same way as any other. Three's `HDRLoader` is only fetched once there is a file.
Set how bright it is with `environmentIntensity`, and turn it with
`environmentRotation`.

For an `.hdr` file elsewhere, `hdrFile()` is the prop and `loadHdr()` the
loader:

```ts
import { hdrFile, loadHdr } from '@unseenco/backstage/threejs'

const look = sheet.object('Look', { sky: hdrFile() })
await project.ready
look.onValuesChange(async ({ sky }) => {
  const url = project.getAssetUrl(sky)
  scene.background = url ? await loadHdr(url) : null
})
```

`hdrFile('studio.hdr', { label: 'Sky' })` starts with a file. Its preview in
Studio comes with the [extension](#studio-development). It can't have keyframes,
because a file takes time to load.

<DemoLink name="materials-and-cameras">
  A vase lit by an .hdr file. Drop another on the environment of Room.
</DemoLink>

## autoAddObjects

Registers a whole subtree, such as a loaded model or a scene, in one call:

```ts
import { autoAddObjects } from '@unseenco/backstage/threejs'

const gltf = await loader.loadAsync('/car.glb')
scene.add(gltf.scene)

const { objects, detach } = autoAddObjects(gltf.scene, sheet, {
  namespace: 'Car / ',
  filter: (object) => object.name !== 'Shadow',
  getOptions: (object) =>
    object.name === 'Body' ? { exclude: { rendering: ['renderOrder'] } } : {},
})
```

By default it registers meshes, lines, points, sprites, lights, cameras and
groups that have a name. It skips helpers, bones and light targets. The root is
registered too, unless it is a `Scene`; set `includeRoot` to change that.

- **Keys** are the names of the named ancestors below the root, then the
  object's own name (or its type), joined with `' / '`, so Studio shows the
  hierarchy as folders. Repeated keys get ` 2`, ` 3`, … in traversal order.
  `namespace` is a prefix for all of them.
- **`filter(object)`**: return `false` to skip an object. Its children are still
  visited.
- **`getOptions(object)`**: return [`autoAddObject` options](#autoaddobject) for
  one object, or `false` to skip it. An `objectKey` you return replaces the
  generated key.
- **Result:** `objects` maps each `Object3D` to its sheet object, including ones
  that were registered already (those are kept as they are, on another sheet
  too, unless you set [`shared`](#the-same-object-in-several-scenes)).
  `detach()` detaches only the objects this call created.

Generated keys follow the node names, so if you rename a node in the model, its
saved values stop matching. Give important objects an `objectKey` through
`getOptions`.

## Adding objects in Studio

Give people a **New** menu in Studio's outline, with an empty point, a light, a
primitive mesh and a path:

```ts
import {
  addObjectFactories,
  addObjectFactory,
} from '@unseenco/backstage/threejs'

const { Point } = addObjectFactories(scene, sheet)
```

- **Point** has a position and rotation and draws nothing. Use it to mark a
  place.
- **Light** is a `PointLight`.
- **Mesh** has a `shape` prop (box, sphere, plane, cylinder, cone, torus) and a
  material of its own.
- **Path** is a line that a clip moves a camera or object along. See
  [Camera paths](../studio/camera-paths.md). Backstage Lite can't play one, so
  leave it out there.

Pass `{ include: ['Point', 'Light'] }` to leave some out. Add your own kinds
with `addObjectFactory()`, which takes a function that returns a new object each
time:

```ts
addObjectFactory(scene, sheet, 'Tree', () => treeModel.clone())

addObjectFactory(scene, sheet, 'Spot light', () => new SpotLight('#fff', 40), {
  exclude: { light: ['shadow'] }, // any autoAddObject option
  onRemove: (light) => light.dispose(),
})
```

Each object is added to `scene` and registered with
[`autoAddObject`](#autoaddobject). Deleting it, or undoing, takes it out.
`onRemove` is for freeing geometry, materials and textures it doesn't share with
others; `onAdd(object, sheetObject)` runs once it is in the scene.

The factories have to be in your production build, because the saved objects are
made with them there too. They return handles with `objects` and `onChange()`,
so your code can use what was added:

```ts
const origin = { x: 0, y: 0, z: 0 }
let target
Point.onChange((points) => {
  target = points[0]
})

function loop() {
  const { x, y, z } = target?.value.transform.position ?? origin
  camera.lookAt(x, y, z)
}
```

If you call [`detachAutoAdded(scene)`](#teardown) and set the scene up again,
register the factories again as well. See
[Objects made in Studio](../build/object-factories.md).

## The same object in several scenes

Every `autoAdd*` helper except `autoAddCameraSwitcher()` takes the
[`shared`](../build/shared-objects.md) option. Objects with the same shared key
show the same static values on every sheet:

```ts
autoAddObject(car, showroom, { shared: true })

// Placed by the scene, everything else is shared
autoAddObject(otherCar, street, {
  objectKey: 'Car',
  shared: { local: ['position', 'rotation'] },
})

// A whole model, but for its materials
autoAddObjects(gltf.scene, street, { shared: { local: ['material'] } })
```

- `true` shares under the object's own key, including its `namespace`. Give
  another key with `shared: 'Car'` or `{ key: 'Car' }`.
- `local` takes a category (`transform`, `material`, `light`), a single prop
  (`position`), or a full path (`material.color`).
- A mesh's `shared` covers its material too, also once the material has
  [an object of its own](./three-js-materials.md#shared-materials).
- `autoAddObjects()` takes `true` or `{ local }`. For other keys, return
  `shared` from `getOptions`.

The two can be one `Object3D` that moves between the scenes. Register it on both
sheets:

```ts
autoAddObject(car, showroom, { shared: true })
autoAddObject(car, street, { shared: true })
```

It then has the values of the scene being rendered, so an override or a keyframe
on one sheet doesn't show in the other scene. That also works with both scenes
in one frame, and for cameras, materials, uniforms and renderers. Three things
to know:

- Backstage tells which scene a sheet belongs to by the objects that only that
  sheet has. Give each scene at least one. Until it can tell, every sheet
  writes, and the last change wins.
- The values change when three.js starts to render the scene. In your render
  loop before that, the object still has those of the scene rendered last.
- It uses `Scene.onBeforeRender`. If you set that on a scene yourself, call
  `Scene.prototype.onBeforeRender` from it.

## Type labels

Objects added with the `autoAdd*` helpers show their type (`Mesh`, `PointLight`,
`MeshStandardMaterial`, `PerspectiveCamera`, …) next to their name in the
outline and at the head of the details panel. The outline filter matches the
label too, so typing `light` finds every light. This uses the `typeLabel` option
of `sheet.object()` ([Objects](../build/objects.md#type-label)).
`getObjectTypeLabel()` and `getMaterialTypeLabel()` give you the same labels for
your own objects.

## Project-wide defaults

`configureBackstageThreejs()` sets defaults for every `autoAddObject()` call
(`exclude`, `include`, `transient`, `static`, `trackMaterial` and
`textureTransforms`, under `autoAddObject`) and how
[materials](./three-js-materials.md) are registered. It replaces the previous
configuration and returns `{ reset }`, which restores it.
`resetBackstageThreejsConfig()` clears it.

## Teardown

Remove auto-added objects when you dispose a scene or leave a route:

```ts
import { detachAutoAdded } from '@unseenco/backstage/threejs'

detachAutoAdded(scene) // every auto-added object in the subtree
detachAutoAdded(materialObject) // or one sheet object returned by autoAdd*
```

Detaching drops each object's value subscription and selection-registry entry.
Auto-split **`Shared Materials / …`** objects are detached with their last mesh;
materials you registered with `autoAddMaterial()` stay until you detach them.
`sheet.detachObject()`, `sheet.unload()` and `project.unloadSheet()` clean up
the same way, and saved values come back if you auto-add the same keys again.
See [Runtime lifecycle](../build/lifecycle.md).

## Production

Ship only `@unseenco/backstage/threejs` runtime imports (`autoAddObject`,
`autoAddObjects`, …). They add nothing to your scene. Do not import `/extension`
or `@unseenco/backstage/studio` in production. `/threejs/r3f` is safe to import:
only `<BackstageDevtools />` loads Studio, and only when it renders.

## Demos

- [Materials and cameras](https://backstage.unseen.co/playground/shared/materials-and-cameras/):
  morph targets, a glowing light and cuts between three cameras
- [Shared objects](https://backstage.unseen.co/playground/shared/shared-objects/):
  one lamp in two scenes
- [Product hero](https://backstage.unseen.co/playground/shared/product-hero/): a
  model between two layers of type

## API

[@unseenco/backstage/threejs API](/api/backstage-threejs)
