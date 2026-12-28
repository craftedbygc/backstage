# Three.js extension

`@unseenco/backstage/threejs` provides runtime helpers and a Studio extension entry point.

## Install

```bash
yarn add @unseenco/backstage three
```

> **Backstage Lite:** The helpers and `/extension` work with Lite too, with two aliases in your bundler; see [Three.js with Backstage Lite](../backstage-lite/three-js.md).

## Studio (development)

Import the extension from the **`/extension`** subpath so production bundles do not pull Studio:

```ts
import studio from '@unseenco/backstage/studio'
import {buildExtension} from '@unseenco/backstage/threejs/extension'

studio.initialize()
const devtools = buildExtension({
  renderer,
  studio,
  scenes: [{name: 'Main', scene, camera}],
})
studio.extend(devtools.extension)

// In your render loop:
devtools.update()
devtools.render((view) => renderer.render(scene, view))
```

`render()` passes the camera to draw with: yours, or the orbit camera in orbit mode. `renderer.render(scene, devtools.getCamera())` does the same for a single render call. With [post-processing](#post-processing), use `render()`.

Using React Three Fiber? See [React Three Fiber](#react-three-fiber): it is one component.

Breaking change from upstream Backstage: **`buildExtension()` lives on `/extension`**, not the package root ([0.1.8 changelog](https://github.com/craftedbygc/backstage/blob/main/CHANGELOG.md)).

## autoAddObject

Registers a `THREE.Object3D` on a sheet. What it creates depends on the object's type:

| Object | Props |
| --- | --- |
| Every object | `visible` and `transform` (`position`, `rotation`, `scale`) |
| Mesh, line, points, sprite | `rendering` (`castShadow`, `receiveShadow`, `renderOrder`), plus the material props below |
| Mesh with morph targets | `morphs`: one 0–1 slider per target, by name |
| Light | `light`: `color`, `intensity`, and whichever of `groundColor`, `distance`, `angle`, `penumbra`, `decay`, `width`, `height`, `target` and `castShadow` the light has. `shadow` (`intensity`, `bias`, `normalBias`, `radius`) when the light casts shadows. |
| Scene | `scene`: `background`, `backgroundIntensity`, `backgroundBlurriness`, `environmentIntensity`, `backgroundRotation`, `environmentRotation` and `fog`, for whichever of them the scene has |
| Camera | Use [`autoAddCamera`](#autoaddcamera). `autoAddObject` passes cameras on to it. |

Props that do nothing are left out. Directional, spot, point and hemisphere lights have no `rotation` or `scale` (a directional or spot light aims at its target), and ambient lights and light probes have no transform at all. A scene has no transform. A light's `target` shows up only when the target isn't part of the scene graph. If it is, move it as a normal object.

Material props cover the common three.js properties of each material type, including `side`, `blending`, `transparent`, the depth and colour write flags, `alphaTest`, `wireframe`, `flatShading`, `toneMapped`, `specular`, `shininess`, `anisotropy`, `dispersion`, `clearcoatNormalScale`, `iridescenceThicknessRange`, point `size` and line dashes. Colours keep their exact value until you edit them, so registering a material doesn't change how it looks. Textures are session-only, and custom shader uniforms go under `material.uniforms` (see below).

- **Groups.** The details panel lists material props under collapsible headings (Surface, Clearcoat, Sheen, Iridescence, Transmission, Textures, Render state). Only the first ones start open. Prop paths have no group in them: it is `material.clearcoat`, not `material.Clearcoat.clearcoat`.
- **Angles** such as `rotation` show in degrees and are stored in radians, as three.js uses them.
- **HDR colours.** A colour that starts brighter than white, such as `new Color(4, 1, 0.5)` for bloom, gets a second prop for its brightness, `<colour>HdrIntensity`. The colour picker then sets the hue.
- **Texture repeat and offset** are opt-in. `textureTransforms: true` adds `mapTransform`, `normalMapTransform` and so on, each with `repeat` and `offset`, for the textures the material has.

Backstage only writes the values that changed. If your render loop drives `uTime` or spins a mesh, editing another prop of the same object leaves it alone.

Transforms also work on objects with `matrixAutoUpdate = false`: Backstage updates their matrix for you.

```ts
import {autoAddObject, configureBackstageThreejs} from '@unseenco/backstage/threejs'

configureBackstageThreejs({
  autoAddObject: {
    exclude: {light: ['shadow']},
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

- **`transient`** / **`static`**: same semantics as `sheet.object()` ([Objects](../manual/objects.md)).
- Unit-interval material scalars (`opacity`, `roughness`, `metalness`, …) use a **0–1** Studio range.
- Calling `autoAddObject` again for the same object and key returns the existing sheet object, so hot reload and React strict mode are safe. If a **different** object is registered under a key that is already in use, it takes the values too and Backstage warns once. Call [`detachAutoAdded()`](#teardown) on the old one first when you rebuild a scene.

### Exclude and include

A flat list such as `exclude: ['envMapIntensity']` applies to every category. To be specific, pass a map with the categories `transform`, `material`, `uniforms`, `light`, `scene`, `rendering` and `morphs`:

```ts
autoAddObject(mesh, sheet, {
  exclude: {material: ['envMapIntensity'], rendering: ['renderOrder']},
})

autoAddObject(light, sheet, {include: {light: ['color', 'intensity']}})
```

`include` is a whitelist. A flat `include` list filters only material props and uniforms. To filter `light`, `scene`, `rendering` or `morphs`, use the map form.

## autoAddObjects

Registers a whole subtree, such as a loaded model or a scene, in one call:

```ts
import {autoAddObjects} from '@unseenco/backstage/threejs'

const gltf = await loader.loadAsync('/car.glb')
scene.add(gltf.scene)

const {objects, detach} = autoAddObjects(gltf.scene, sheet, {
  namespace: 'Car / ',
  filter: (object) => object.name !== 'Shadow',
  getOptions: (object) =>
    object.name === 'Body' ? {exclude: {rendering: ['renderOrder']}} : {},
})
```

By default it registers meshes, lines, points, sprites, lights, cameras and groups that have a name. It skips helpers, bones and light targets. The root is registered too, unless it is a `Scene`; set `includeRoot` to change that.

- **Keys** are the names of the named ancestors below the root, then the object's own name (or its type), joined with `' / '`, so Studio shows the hierarchy as folders. Repeated keys get ` 2`, ` 3`, … in traversal order. `namespace` is a prefix for all of them.
- **`filter(object)`**: return `false` to skip an object. Its children are still visited.
- **`getOptions(object)`**: return [`autoAddObject` options](#autoaddobject) for one object, or `false` to skip it. An `objectKey` you return replaces the generated key.
- **Result:** `objects` maps each `Object3D` to its sheet object, including ones that were registered already (those are kept as they are, on another sheet too, unless you set [`shared`](#the-same-object-in-several-scenes)). `detach()` detaches only the objects this call created.

Generated keys follow the node names, so if you rename a node in the model, its saved values stop matching. Give important objects an `objectKey` through `getOptions`.

## Adding objects in Studio

Give people a **New** menu in Studio's outline, with an empty point, a light, a primitive mesh and a path:

```ts
import {addObjectFactories, addObjectFactory} from '@unseenco/backstage/threejs'

const {Point} = addObjectFactories(scene, sheet)
```

- **Point** has a position and rotation and draws nothing. Use it to mark a place.
- **Light** is a `PointLight`.
- **Mesh** has a `shape` prop (box, sphere, plane, cylinder, cone, torus) and a material of its own.
- **Path** is a line that a clip moves a camera or object along. See [Camera paths](../manual/camera-paths.md). Backstage Lite can't play one, so leave it out there.

Pass `{include: ['Point', 'Light']}` to leave some out. Add your own kinds with `addObjectFactory()`, which takes a function that returns a new object each time:

```ts
addObjectFactory(scene, sheet, 'Tree', () => treeModel.clone())

addObjectFactory(scene, sheet, 'Spot light', () => new SpotLight('#fff', 40), {
  exclude: {light: ['shadow']}, // any autoAddObject option
  onRemove: (light) => light.dispose(),
})
```

Each object is added to `scene` and registered with [`autoAddObject`](#autoaddobject). Deleting it, or undoing, takes it out. `onRemove` is for freeing geometry, materials and textures it doesn't share with others; `onAdd(object, sheetObject)` runs once it is in the scene.

The factories have to be in your production build, because the saved objects are made with them there too. They return handles with `objects` and `onChange()`, so your code can use what was added:

```ts
const origin = {x: 0, y: 0, z: 0}
let target
Point.onChange((points) => {
  target = points[0]
})

function loop() {
  const {x, y, z} = target?.value.transform.position ?? origin
  camera.lookAt(x, y, z)
}
```

If you call [`detachAutoAdded(scene)`](#teardown) and set the scene up again, register the factories again as well. See [Objects made in Studio](../manual/created-objects.md).

## The same object in several scenes

Every `autoAdd*` helper except `autoAddCameraSwitcher()` takes the [`shared`](../manual/shared-objects.md) option. Objects with the same shared key show the same static values on every sheet:

```ts
autoAddObject(car, showroom, {shared: true})

// Placed by the scene, everything else is shared
autoAddObject(otherCar, street, {
  objectKey: 'Car',
  shared: {local: ['position', 'rotation']},
})

// A whole model, but for its materials
autoAddObjects(gltf.scene, street, {shared: {local: ['material']}})
```

- `true` shares under the object's own key, including its `namespace`. Give another key with `shared: 'Car'` or `{key: 'Car'}`.
- `local` takes a category (`transform`, `material`, `light`), a single prop (`position`), or a full path (`material.color`).
- A mesh's `shared` covers its material too, also once the material has [an object of its own](#shared-materials).
- `autoAddObjects()` takes `true` or `{local}`. For other keys, return `shared` from `getOptions`.

The two can be one `Object3D` that moves between the scenes. Register it on both sheets:

```ts
autoAddObject(car, showroom, {shared: true})
autoAddObject(car, street, {shared: true})
```

It then has the values of the scene being rendered, so an override or a keyframe on one sheet doesn't show in the other scene. That also works with both scenes in one frame, and for cameras, materials, uniforms and renderers. Three things to know:

- Backstage tells which scene a sheet belongs to by the objects that only that sheet has. Give each scene at least one. Until it can tell, every sheet writes, and the last change wins.
- The values change when three.js starts to render the scene. In your render loop before that, the object still has those of the scene rendered last.
- It uses `Scene.onBeforeRender`. If you set that on a scene yourself, call `Scene.prototype.onBeforeRender` from it.

Playground: **`/shared/shared-objects/`**, one lamp in two scenes.

## autoAddRenderer

Registers the renderer's tone mapping and exposure. It works with `WebGLRenderer` and `WebGPURenderer`:

```ts
import {autoAddRenderer} from '@unseenco/backstage/threejs'

autoAddRenderer(renderer, sheet) // key: 'Renderer'
```

The object has two props, `toneMapping` (a menu) and `toneMappingExposure`. The menu lists the tone mappings your three.js version has. Options are `objectKey`, `namespace`, `additionalConfig`, `transient`, `static` and [`shared`](#the-same-object-in-several-scenes).

## Type labels

Objects added with the `autoAdd*` helpers show their type (`Mesh`, `PointLight`, `MeshStandardMaterial`, `PerspectiveCamera`, …) next to their name in the outline and at the head of the details panel. The outline filter matches the label too, so typing `light` finds every light. This uses the `typeLabel` option of `sheet.object()` ([Objects](../manual/objects.md#type-label)). `getObjectTypeLabel()` and `getMaterialTypeLabel()` give you the same labels for your own objects.

## autoAddMaterial

Track a shared `Material` on its own sheet object (material props only—no mesh transform):

```ts
import {autoAddMaterial} from '@unseenco/backstage/threejs'

autoAddMaterial(material, sheet, {objectKey: 'Glass'})
```

Call this before `autoAddObject()` when you want explicit control over the material object key.

## Shared materials

When a **second** `autoAddObject()` uses the same `Material` instance as an earlier mesh:

1. Material props move to a dedicated object under **`Shared Materials / <name>`**.
2. Both meshes link that object via **`showPropsOf`** ([showPropsOf](../manual/show-props-of.md)).
3. The first mesh stops applying material props locally.

Unnamed materials warn and fall back to a UUID-based key. Pass **`trackMaterial: false`** on `autoAddObject()` to keep material props on the mesh, or call **`autoAddMaterial()`** first to own the shared object.

### Give every material its own object

Moving the props when a second mesh turns up has a cost: values you saved under the first mesh no longer apply. To avoid it, give every named material its own object from the start:

```ts
configureBackstageThreejs({materials: 'separate'})
```

New projects should turn this on. In a project that already has material values saved under its meshes, move them once with `moveMaterialState()`:

```ts
import {moveMaterialState} from '@unseenco/backstage/threejs'

const project = getProject('Shop', {state: moveMaterialState(state, scene)})
```

Publish or export from Studio, then remove the call. It reads the material names from the scene, using each mesh's name as its object key. If your keys are different, pass a map instead: `{'Hero mesh': 'Glass'}`. The state you pass in isn't changed.

### One material in several scenes

If meshes on different sheets use the same `Material`, each sheet gets its own `Shared Materials / <name>` object, and they [share their values](../manual/shared-objects.md). You don't need an option for this. A colour changed in one scene changes in all of them, unless you override it on one sheet.

- Name the material. Its name is the shared key.
- The props move out of the first mesh when a second sheet uses the material. If that scene loads later, call `autoAddMaterial(material, sheet, {shared: true})` for the first one up front, or use `materials: 'separate'` with `shared: true` on the mesh. Otherwise the first scene misses the shared values until the second one loads.
- `autoAddMaterial(material, sheet, {shared: false})` keeps a sheet's values to itself.

Playground: **`/shared/materials-and-cameras/`** (separate materials, morph targets, an HDR colour, a texture transform and a camera switcher) and **`/shared/threejs-scenes/`** (three scenes, with instancing, a shared material and a shader).

## TSL uniforms (WebGPU / node materials)

TSL `uniform()` and `texture()` nodes are driven directly — Backstage writes each node's `.value`, so no shim is needed.

**A map of uniforms** (e.g. shared by several materials) gets its own object:

```ts
import {uniform, texture} from 'three/tsl'
import {autoAddUniforms} from '@unseenco/backstage/threejs'

const uniforms = {
  uProgress: uniform(0),
  uTint: uniform(new Color('#ff7a3d')),
  uNoise: texture(noiseTexture),
}

autoAddUniforms(uniforms, sheet, {
  objectKey: 'Hero / Shader', // default: 'Uniforms'
  gui: {uProgress: {min: 0, max: 1}}, // range/step per uniform
  exclude: ['uTime'],
})
```

**Per-mesh uniforms** go on the mesh's object, under `material.uniforms` (same place as `ShaderMaterial` uniforms):

```ts
autoAddObject(mesh, sheet, {
  uniforms: {uGlow: uniform(0.5), uStripes: uniform(8, 'int')},
  uniformsGui: {uGlow: {min: 0, max: 2}},
})
// autoAddMaterial(material, sheet, {uniforms, uniformsGui}) works the same way
```

| Uniform value | Backstage prop |
| --- | --- |
| number (`'int'`/`'uint'` nodes round and step by 1) | number |
| boolean | boolean |
| `Color` | rgba (sRGB in Studio, linear on the uniform) |
| `Vector2` / `Vector3` / `Vector4` | compound `x y z w` |
| texture | image (session-only, like material textures) |

Matrices and arrays are skipped. Colors and vectors are updated in place. Both helpers accept classic `{value}` uniforms too, and `Vector4` uniforms on a `ShaderMaterial` are now supported. Nothing here imports `three/tsl` or `three/webgpu`: uniforms are recognised by shape, so WebGL-only apps pay nothing extra.

**Named uniforms are found for you.** Give a uniform a name with `setName()` and `autoAddObject()` or `autoAddMaterial()` finds it in the material's nodes:

```ts
const uGlow = uniform(0.5).setName('uGlow')
material.emissiveNode = color('#ff7a3d').mul(uGlow)
autoAddObject(mesh, sheet) // has material.uniforms.uGlow
```

A uniform used only inside an `Fn()` can't be found, because the function runs when the renderer builds the shader. Pass those in `uniforms`. Uniforms you register with `autoAddUniforms()` first aren't repeated on each mesh.

**Overridden props.** Once a material has a `colorNode`, its `color` does nothing. Props that a node replaces are listed under **Overridden by nodes** at the end of the material.

Playground: **`/shared/webgpu-and-tsl/`**.

## autoAddCamera

Registers camera transform (`position` and `rotation`, no `scale`) and lens props (`focalLength`, `near`, `far`, `zoom`). `autoAddObject()` passes any camera to it, so you can use either.

```ts
autoAddCamera(camera, sheet, {objectKey: 'Main camera', exclude: ['zoom']})
```

Two options are only for cameras. `scene` adds the camera to that scene if it has no parent, which the gizmo needs. `sensorHeight` (in mm, default 24) converts between focal length and field of view.

Otherwise nothing is added to the scene, so a camera costs no draw call and doesn't show up in your own raycasts. In orbit mode you can still click a registered camera, light or empty group: Studio picks them by their position, without adding anything to the scene.

## autoAddCameraSwitcher

Cut between cameras from the timeline. It registers one prop, `camera`, that you keyframe:

```ts
import {autoAddCameraSwitcher} from '@unseenco/backstage/threejs'

const switcher = autoAddCameraSwitcher(sheet, [
  {name: 'Wide', camera: wideCamera},
  {name: 'Close-up', camera: closeCamera},
])

renderer.render(scene, switcher.getCamera())
```

- `getCamera()` and `getCameraName()` give the camera the sequence has cut to, and `onChange(callback)` runs on every cut. `dispose()` removes it.
- The names are saved in your keyframes, so keep them stable. An unknown name falls back to the first camera.
- This works in production. In Studio, pass it to the extension as `scenes: [{scene, cameraSwitcher: switcher}]`. The Camera menu then starts with **Timeline**, which follows the cuts, and lists each camera so you can preview it.
- Call `updateProjectionMatrix()` on every camera when the window is resized, not only the active one.

## Teardown

Remove auto-added objects when you dispose a scene or leave a route:

```ts
import {detachAutoAdded} from '@unseenco/backstage/threejs'

detachAutoAdded(scene) // every auto-added object in the subtree
detachAutoAdded(materialObject) // or one sheet object returned by autoAdd*
```

Detaching drops each object's value subscription and selection-registry entry. Auto-split **`Shared Materials / …`** objects are detached with their last mesh; materials you registered with `autoAddMaterial()` stay until you detach them. `sheet.detachObject()`, `sheet.unload()` and `project.unloadSheet()` clean up the same way, and saved values come back if you auto-add the same keys again. See [Runtime lifecycle](../manual/runtime-lifecycle.md).

## Scenes and orbit mode

`buildExtension()` config can register callbacks before persisted state restores:

```ts
const devtools = buildExtension({
  renderer,
  studio,
  scenes: [{name: 'Main', scene, camera}],
  onSceneSwitch: (name) => console.log('active scene', name),
  onOrbitModeSwitch: (orbit) => console.log('orbit mode', orbit),
})
studio.extend(devtools.extension)

// Later, from the returned API:
devtools.switchScene('Main') // or index
devtools.getActiveSceneName()
devtools.isOrbitMode()
const off = devtools.onSceneSwitch((name) => {})
off() // unsubscribe
```

Multi-scene setups hide sheets that only contain objects in **inactive** scenes from the outline (updates on scene switch). `switchScene()` does nothing for an unknown name or an index out of range.

In orbit mode the orbit camera starts at the active camera's world position, and its aspect ratio follows the canvas.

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
      cameras: [wideCamera, {name: 'Close up', camera: closeCamera}],
    },
  ],
  onCameraSwitch: (name, camera, sceneName) => {},
})

devtools.switchCamera('Close up') // a name, an index or the camera itself
devtools.getActiveCameraName()
const off = devtools.onCameraSwitch((name, camera, sceneName) => {})
```

With more than one camera, the toolbar shows a **Camera** menu. A camera is named by the name you give it, then by `camera.name`, then `Camera`, `Camera 2`, and so on. The choice is saved per scene. `onCameraSwitch` fires when the active camera of a scene changes, not when you switch scenes: call `getCamera()` after a scene switch. `switchCamera()` does nothing for an unknown camera or the camera that is already active.

### Orbit mode tools

In orbit mode the toolbar has more tools for looking around:

- **Frame** moves the orbit camera to fit the selected object.
- **Isolate** shows only the selected object (and the lights). Click it again to show everything.
- **View** menu: **Shaded**, **Wireframe**, **Normals** or **Clay** shading, a **Selection box** toggle, and **Light helpers**. Light helpers include the shadow camera of lights that cast shadows. **Fog** is off in the orbit camera's view until you tick it; the scene camera always shows it, and your `scene.fog` is untouched. A custom `scene.fogNode` isn't affected.
- **Camera helper** shows the frustum of each of the scene's cameras. **Scene lines** shows lines and curves that are otherwise hard to see.
- **Transform controls** puts a gizmo on the selected object, with move, rotate and scale, in world or local space. Drag an arrow or a ring for one axis, a square for two, or the circle in the middle for all of them. X is red, Y is green and Z is blue; the handle under the pointer turns yellow.
- **Paths** of the selected object are drawn, with tools to add, smooth and delete points. See [Camera paths](../manual/camera-paths.md#edit-the-line).
- **Snap** (with the gizmo on) moves in steps. Hold Shift while dragging to switch it for that drag. Set the steps with `snap: {translate: 0.5, rotate: 15, scale: 0.1}`, where `rotate` is in degrees.

While the pointer is over the canvas, these keys work: `F` frames the selection, `W`, `E` and `R` pick move, rotate and scale, and `Escape` leaves isolation, then clears the selection. Turn them off with `shortcuts: false`.

Isolate works through a camera layer, not `visible`, so it never changes values Backstage animates. View modes and helpers only exist while orbit mode is on, and nothing of them is added to the scene while they are off. All of it is saved per scene, so a reload shows the same view. Leaving orbit mode or switching scene ends isolation. The scene lines helper skips grids, axes and the other three.js helpers, and anything under an object with `userData.backstageIgnore = true`.

To start without the selection box, pass `selectionBox: false` (the toolbar choice is saved per scene afterwards). Call the same tools from code:

```ts
devtools.frame(mesh) // switches to orbit mode; no argument frames the selection
devtools.isolate(mesh)
devtools.isolate(null) // show everything
```

### Phone and tablet preview

Picking, the gizmo and the orbit view also work in Studio's [phone and tablet preview](../manual/studio.md#phone-and-tablet-preview). Your page keeps running behind it, so skip drawing there, but keep calling `devtools.update()`:

```ts
devtools.update()
if (studio.ui.isPageCovered) return
devtools.render((view) => renderer.render(scene, view))
```

`<BackstageDevtools />` does this for you.

### Camera view

The **Camera view** button in the toolbar opens a pane with what the scene camera sees, while you look around in orbit mode. It has no helpers, selection boxes or view modes in it. Dock it with the other panes or let it float, as with any pane. If the scene has several cameras, a menu in the pane chooses one.

**Move** and **Aim** let you drag in the picture to place the camera, in orbit mode and in scene camera mode:

- **Move** moves the camera sideways, up and down, and **Aim** turns it. Scroll to go nearer or further away. `Shift` swaps the two while you drag, and `Escape` cancels.
- This changes the camera's `position` and `rotation` props, with keyframes if they are sequenced. While a clip has the camera on a [camera path](../manual/camera-paths.md), it changes the path instead: **Move** bends it and **Aim** sets a look key.
- They are off for a camera that Backstage doesn't have. Add it with [`autoAddCamera()`](#autoaddcamera).

About the picture:

- The pane draws the page once more, up to 30 times a second, so `devtools.render()` can call its callback twice in a frame. While the pane is closed, or shows the same camera as the page, nothing is drawn twice.
- It shows your post-processing if you render inside `devtools.render()`. If you use `devtools.getCamera()`, or a composer in React Three Fiber, the pane shows the scene without it.
- It works with `WebGLRenderer` and `WebGPURenderer`.

### Scene inspector

The toolbar has a **Scene inspector** button, in scene camera mode and in orbit mode. It opens a pane with:

- A tree of every object in the active scene, registered with Backstage or not. Search it by name, hide an object, or frame or isolate it with the buttons on its row.
- Geometry, material and texture details for the selected object, and the **shaders** three.js built for its material.
- Shader errors (`WebGLRenderer` only): a banner lists the materials that failed to compile. The object gets a red dot in the tree, and its shader opens at the line that failed.
- A **Textures** view: every texture in the scene, largest first, with its size, format and estimated memory. Click one to look at it, one channel or mip level at a time.

The **Objects** and **Textures** tabs show how many of each the scene has, and **Textures** also the estimated GPU memory they take. Drag the top edge of the details area to resize it (double-click the edge to reset). The height is remembered.

Pass `stats: true` for a line of renderer stats at the bottom of the pane: draw calls, triangles, textures and programs. It is off by default, since many projects have their own.

The inspector works with `WebGLRenderer` and `WebGPURenderer`.

### Docked mode

Studio's docked mode shrinks your page into the space between the panes. The extension fits the canvas into that space for you: it finds the ancestors of the canvas that still lay out against the whole window, sizes them to the docked viewport, resizes the renderer and updates each camera's aspect. Nothing changes when Studio is floating.

```ts
const devtools = buildExtension({
  renderer,
  studio,
  scenes,
  // Resize anything that has its own buffers, such as post-processing.
  onViewportResize: ({width, height}) => composer.setSize(width, height),
})
```

- The fitting itself is part of Studio. For a canvas that isn't three.js, call [`studio.ui.fitDockedCanvas()`](../manual/studio.md#fitting-your-canvas-to-docked-mode).
- Pass `fitDockedCanvas: false` if your layout already adapts to the docked page, and you handle `studio.ui.onDockedResize()` yourself.
- **`controlsElement`**: when HTML sits above the canvas and takes the pointer events, pass the element that covers it. Orbit, the gizmo and picking use that element instead of the canvas, and it is fitted like the canvas.

## Selection sync

With `buildExtension()` active, clicking a registered object in orbit mode selects it in the outline, and outline selection shows a box around it in orbit mode (turn it off in the View menu). Meshes, lines, points, sprites, lights, cameras and empty groups can all be picked. Hidden objects can't. `Ctrl`/`Cmd` or `Shift` + click adds an object or takes it out: each one gets a box, and the gizmo is on the last one. Clicking empty space keeps the selection. Dragging the gizmo only writes the values you moved, so it doesn't add keyframes to the props you left alone.

## Recipes

### Post-processing

Wrap the composer in `devtools.render()`, and keep its size in step with the docked viewport:

```ts
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'

const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))

const devtools = buildExtension({
  renderer,
  studio,
  scenes: [{name: 'Main', scene, camera}],
  onViewportResize: ({width, height}) => composer.setSize(width, height),
})
studio.extend(devtools.extension)

function render() {
  devtools.update()
  devtools.render(() => composer.render())
  requestAnimationFrame(render)
}
render()
```

In orbit mode your camera looks through the orbit camera while the callback runs, and is put back afterwards. Passes that hold your camera, including TSL's `pass()`, need no changes. Render synchronously inside the callback, and keep anything that has to happen once per frame outside it: the callback runs twice in some frames while the [Camera view](#camera-view) is open. In production, call `composer.render()` directly.

### Hot reload

When a module that builds the devtools is replaced, dispose the old devtools, detach what it registered, and extend again with `reconfigure`:

```ts
import {autoAddObjects, detachAutoAdded} from '@unseenco/backstage/threejs'
import type {ThreejsDevtools} from '@unseenco/backstage/threejs/extension'

let devtools: ThreejsDevtools | undefined

function setup() {
  devtools?.dispose()
  detachAutoAdded(scene)
  autoAddObjects(scene, sheet)

  devtools = buildExtension({renderer, studio, scenes: [{scene, camera}]})
  studio.extend(devtools.extension, {reconfigure: true})
}

setup()
import.meta.hot?.accept(setup)
```

`dispose()` leaves orbit mode, removes the helpers and listeners, and takes the docked fit off the canvas. Your saved values stay, and come back when the same keys are registered again. See [Runtime lifecycle](../manual/runtime-lifecycle.md).

### React Three Fiber

`@unseenco/backstage/threejs/r3f` has a component for the devtools and hooks that register objects. It needs `@react-three/fiber` 8 or later.

```tsx
import {useRef} from 'react'
import {Canvas} from '@react-three/fiber'
import type {Mesh} from 'three'
import {getProject} from '@unseenco/backstage'
import {BackstageDevtools, useAutoAdd} from '@unseenco/backstage/threejs/r3f'

const sheet = getProject('R3F scene').sheet('Main')

function Box() {
  const ref = useRef<Mesh>(null)
  useAutoAdd(ref, sheet, {objectKey: 'Box'})
  return (
    <mesh ref={ref}>
      <boxGeometry />
      <meshStandardMaterial />
    </mesh>
  )
}

export function App() {
  return (
    <Canvas>
      {import.meta.env.DEV && <BackstageDevtools />}
      <Box />
    </Canvas>
  )
}
```

- **`<BackstageDevtools />`** loads Studio and the extension, and starts Studio if your app hasn't. R3F keeps rendering the scene, and effect composers need no changes. It takes the options of `buildExtension()` as props, plus `name`, `cameras`, `cameraSwitcher` and `onReady(devtools)`. Keep it behind a development check, so Studio stays out of your production bundle.
- **`useAutoAdd(ref, sheet, options)`** registers one object, or a camera, while the component is mounted.
- **`useAutoAddObjects(ref, sheet, options)`** registers everything below an object, such as a loaded model. It takes an object too: `useAutoAddObjects(gltf.scene, sheet)`.
- With `<Canvas frameloop="demand">`, a frame is drawn whenever a registered value changes. While the devtools are mounted the loop runs all the time.

Playground: **`/shared/react-three-fiber/`**. See also [With React Three Fiber](../getting-started/with-react-three-fiber.md).

## Production

Ship only `@unseenco/backstage/threejs` runtime imports (`autoAddObject`, `autoAddObjects`, …). They add nothing to your scene. Do not import `/extension` or `@unseenco/backstage/studio` in production. `/threejs/r3f` is safe to import: only `<BackstageDevtools />` loads Studio, and only when it renders.

## API

[@unseenco/backstage/threejs API](/api/backstage-threejs)
