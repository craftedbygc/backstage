# AGENTS.md — `@unseenco/backstage/threejs`

Agent-facing notes for developing this package. See the repo root `AGENTS.md`
for monorepo-wide toolchain and CI.

## What this package is

A **Studio extension** (dev-time only, AGPL-3.0) that adds Three.js scene
inspection tools. It also exports runtime helpers (the `autoAdd*` family) that
bind Three.js objects and materials to Backstage sheets. Consumers still use
`@unseenco/backstage` for animation; these helpers automate the manual
`sheet.object()` + `onValuesChange` wiring.

The main entry points are:

- Package root (`@unseenco/backstage/threejs`) — runtime helpers, no Studio: the
  `autoAdd*` family, `addObjectFactories()` / `addObjectFactory()`,
  `detachAutoAdded()`, `moveMaterialState()`, `configureBackstageThreejs()` (see
  `src/index.ts`)
- `@unseenco/backstage/threejs/extension` — `buildExtension()` Studio devtools
  (cameras, orbit controls, selection sync)
- `@unseenco/backstage/threejs/r3f` — React Three Fiber: `useAutoAdd()`,
  `useAutoAddObjects()`, `<BackstageDevtools />`. It imports Studio and
  `/extension` dynamically, inside an effect of `<BackstageDevtools />`, so
  production bundles of the hooks stay free of both

`buildExtension()` returns:

- `extension` — pass to `studio.extend()`
- `getCamera()` — active camera for `renderer.render(scene, camera)` (active
  scene camera or internal OrbitControls camera)
- `render(callback)` — runs `callback(camera)`; in orbit mode the scene camera
  takes the orbit camera's pose and projection for the length of the call
  (`renderWithCamera.ts`), so composers and TSL `pass()` need no changes.
  Synchronous only. Runs the callback a second time in some frames while the
  Camera view pane is open
- `isOrbitMode()` — whether the OrbitControls camera is currently active
- `onSceneSwitch(callback)` / config `onSceneSwitch` — subscribe to scene
  changes; callback receives `(name, scene)` with the original `Scene` reference
  from init. Pass via `buildExtension({ onSceneSwitch })` to receive persisted
  restore during init; the returned `onSceneSwitch()` only gets later changes.
- `switchScene(nameOrIndex)` — programmatically switch the active scene by
  configured name or index (same path as the toolbar flyout: persist, side
  effects, notify). No-op if already active, out of range, non-integer or
  unknown.
- `getActiveSceneName()` — current active scene name
- `switchCamera(nameOrIndexOrCamera)` / `getActiveCameraName()` /
  `onCameraSwitch(callback)` / config `onCameraSwitch(name, camera, sceneName)`
  — several cameras per scene (`SceneConfig.cameras`, plus `cameraSwitcher` from
  `autoAddCameraSwitcher()`, which adds a first `Timeline` entry; a scene needs
  `camera`, `cameraSwitcher` or both). Same callback semantics as
  `onSceneSwitch` (config callback gets the persisted restore). Fires only when
  the active scene's camera changes, not on scene switch (use `getCamera()`).
- `frame(object?)` — move the orbit camera to fit the object (default: inspected
  object); switches to orbit mode
- `isolate(object | null)` — show only that object's subtree (camera layer 31);
  null shows everything
- `onOrbitModeSwitch(callback)` / config `onOrbitModeSwitch` — subscribe to
  orbit/scene camera toggles; callback receives `(enabled)`. Pass via
  `buildExtension({ onOrbitModeSwitch })` to receive persisted restore during
  init; the returned `onOrbitModeSwitch()` only gets later changes.
- `update()` — call each frame (orbit controls, helpers; with `stats: true` the
  scene inspector's renderer stats snapshot also runs here, before rendering)
- `dispose()` — leaves orbit mode, clears the toolbar, removes every
  helper/gizmo/box it added, restores `overrideMaterial`, pointer-events and
  docked-canvas marks

`three` and `@unseenco/backstage` (which includes Studio) are **peer
dependencies**; `react` and `@react-three/fiber` are optional ones, for `/r3f`.
The bundle marks them external in `devEnv/build.ts`. The bundles import full
core and Studio, so Backstage Lite apps alias those to `core-lite` and
`studio-lite` (`docs/guide/lite/three-js.md`).

## Source layout

| File                                                                                                 | Role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/buildExtension.ts`                                                                              | Core wiring: cameras, OrbitControls, toolbar, remote-editor behaviour (put new features in their own modules)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/debugObjects.ts`                                                                                | `isHelperObject` / `isUnderHelperObject` / `markDevtoolsObject` / `excludeFromMaterialOverride`; shared by lines, picking, bounds. No Studio imports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/sceneCameras.ts`                                                                                | Pure: normalise `SceneConfig.cameras` (names, dedupe) and look cameras up                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/orbitPose.ts`                                                                                   | Pure: orbit start pose from a scene camera's world transform (target straight ahead)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/picking.ts`                                                                                     | Pure: visibility filter, line/point thresholds in px, analytic picking of cameras/lights/empties                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/objectPath.ts`                                                                                  | Pure: names a scene object for another window with the same page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/viewportTools.ts`                                                                               | Frame maths, isolation (layer 31), view modes (`scene.overrideMaterial`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/lightHelpers.ts` / `src/cameraHelpers.ts`                                                       | Light helpers (orbit, toggle) / lazily created CameraHelpers for all cameras of the active scene                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/toolbarTools.ts`                                                                                | Toolbar items: camera flyout, frame, isolate, View flyout                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/viewportShortcuts.ts`                                                                           | F / W / E / R / Escape while the pointer is over the canvas in orbit mode (`shortcuts: false`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/renderWithCamera.ts`                                                                            | Pure: pose one camera like another for the length of a callback (`devtools.render()`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/dockedCanvas.ts`                                                                                | Thin wrapper over `studio.ui.fitDockedCanvas()` that resizes the renderer (see below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/r3f.ts`                                                                                         | React Three Fiber entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/autoAddCameraSwitcher.ts`                                                                       | Runtime camera cuts: one keyframable `camera` menu prop                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/changedValues.ts`                                                                               | `createChangeTracker()`: every applier writes only what changed since its last run                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/sceneWriters.ts`                                                                                | `connectWriter()`: writes values to an object, material, … and picks the sheet when several have it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/sharedMaterial.ts` / `src/materialRegistry.ts`                                                  | Material objects, the split and sharing between sheets / one entry per material and sheet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/angleProps.ts`                                                                                  | Radian props shown in degrees                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/buildMorphProps.ts` / `src/textureTransformProps.ts`                                            | `morphs` compound / opt-in `<slot>Transform` props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/tslUniforms.ts`                                                                                 | Finds named TSL uniforms and node-overridden props by walking a material's nodes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/moveMaterialState.ts`                                                                           | State migration for `materials: 'separate'`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/pointerEventsGuard.ts`                                                                          | Turns `pointer-events: none` canvases on in orbit mode and restores them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/autoAddObject.ts`                                                                               | Register Three.js objects on Backstage sheets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/autoAddObjects.ts`                                                                              | Register a whole subtree: key generation, filtering, `detach()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `src/autoAddCamera.ts` / `src/autoAddRenderer.ts`                                                    | Register a camera / the renderer's tone mapping and exposure                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `src/registrationGuard.ts`                                                                           | What happens when a key is already taken on the sheet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/propPathOptions.ts`                                                                             | Turns `transient`, `static` and `shared.local` paths into Backstage prop paths                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/objectTypes.ts`                                                                                 | Type labels for objects and materials                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/addObjectFactories.ts`                                                                          | Factories for Studio's New menu (`sheet.factory()` + `autoAddObject()`): point, light, mesh, path, and `addObjectFactory()` for any object                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/autoAddMaterial.ts`                                                                             | Register Three.js materials on Backstage sheets (material props only)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/autoAddUniforms.ts`                                                                             | Register a map of TSL / classic uniforms on a sheet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/uniformProps.ts`                                                                                | Shared uniform prop config + applier (classic and TSL, duck-typed)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/detachAutoAdded.ts`                                                                             | Public teardown helper for auto-added objects                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/buildTransformProps.ts`                                                                         | Transform prop config + applier                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `src/buildCameraProps.ts` / `buildLightProps.ts` / `buildRenderingProps.ts` / `buildSceneProps.ts`   | The same for the `camera`, `light`, `rendering` and `scene` props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/hdrFile.ts`                                                                                     | `hdrFile()` prop type and `loadHdr()`. Runtime: no Studio imports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/environmentMap.ts`                                                                              | Applies a scene's `environment` file: stale loads, disposal, going back to the app's own                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/hdrFileEditor.ts` / `src/hdrPreview.ts`                                                         | Studio's control for `hdrFile()`, registered by `buildExtension()` / its tone-mapped thumbnail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/parseUniformGui.ts`                                                                             | Reads `gui` metadata (range, step) of uniforms                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/buildMaterialProps.ts`                                                                          | Material prop introspection + applier                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/textureUtils.ts`                                                                                | Texture slot detection, settings copy, async loading                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/objectRegistry.ts`                                                                              | Object3D ↔ ISheetObject registry, one link per sheet (singleton on `globalThis` so runtime + `/extension` bundles share it)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/selectionSync.ts`                                                                               | Bidirectional outline ↔ orbit selection via BoxHelper + raycasting; the inspected object                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/cameraViewPane.ts`                                                                              | The `Camera view` pane (class `threejs-camera-view`): has the page draw a frame with the scene camera, helpers hidden (`asVisitorsSeeIt` in `buildExtension.ts`), and copies the canvas. The picture takes the pane's shape without resizing the renderer: `cropToAspect()` copies the middle of a frame, and for a wider pane first scales the camera's projection about the middle of the canvas (not `camera.zoom`, which is off for cameras with a view offset). Draws the scene itself in `update()` for pages that don't use `render()`. After its draw it advances `WebGPURenderer`'s node frame, or TSL's `pass()` would show the page the pane's picture. Zero cost unmounted |
| `src/sceneInspectorData.ts`                                                                          | Pure readers for the scene inspector: geometry / material / object descriptions, normalised `renderer.info` (WebGL vs WebGPU), tree rows + search, structural signature                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/sceneInspectorPane.ts`                                                                          | The `Scene inspector` pane (class `threejs-inspector`; vanilla DOM, Studio's `bs-*` controls plus `bs3-` styles; view and search query in `pane.state`): tree, row actions, details, `Objects \| Textures` views. Zero cost unmounted                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/sceneInspectorResize.ts`                                                                        | The details area's drag handle (height in `pane.state.detailsHeight`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/orbitFog.ts`                                                                                    | Zeroes fog uniforms while the orbit view renders (`Scene` before/after render hooks)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/sceneInspectorStyle.ts` / `Icons` / `Dom`                                                       | Pane CSS (tree rules mirror `OutlinePanel.module.css`: change both together), row icons, element helper                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/sceneInspectorStats.ts`                                                                         | Stats footer, only with `stats: true`. Otherwise `renderer.info` is never read. Owns `info.autoReset` while mounted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/sceneInspectorShaders.ts` / `src/shaderInspection.ts`                                           | Shaders section / compiled source per backend, and the shader error collector (`debug.onShaderError`, WebGL only; restored on dispose)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `src/sceneInspectorTextures.ts` / `src/sceneInspectorTexturePreview.ts` / `src/textureInspection.ts` | Texture list and viewer / render and readback of one texture, saving and restoring renderer state / texture collection and memory estimates                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/pathEditing.ts`                                                                                 | Editing `types.path()` props: toolbar tools and wiring. Paths and all their maths come from Studio's `pathTools` (undefined in Lite), so `/extension` has no copy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/pathOverlay.ts` / `src/pathShapes.ts` / `src/pathHandles.ts`                                    | What orbit mode draws for a path (lines as strips of triangles, since `Line2` differs between the two renderers), and `pickPath` / dragging points, handles, look targets and the line                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `src/cameraDrag.ts` / `src/cameraEdit.ts`                                                            | Moving or aiming a camera by dragging what it sees, on the page's canvas or in the `Camera view` / what that changes: the path it is on (`pathTools.pathUnder()`), or its own transform props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/objectPicker.ts`                                                                                | Finds and highlights the object under the pointer for Studio's eyedropper (`pathTools.addObjectPicker`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/pathFromGLB.ts`                                                                                 | Runtime: a path from an animated camera or object (`fitPath`), or from a curve that `docs/public/backstage_paths.py` exported                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/lineHelpers.ts`                                                                                 | "Scene lines" helper: copies of lines/curves, skipping helpers and `userData.backstageIgnore`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/outlineSceneVisibility.ts`                                                                      | Multi-scene: hide inactive scenes' sheets from the Studio outline                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/config.ts`                                                                                      | Project-wide `configureBackstageThreejs()` defaults                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/colorUtils.ts`                                                                                  | Linear ↔ sRGB color conversion for Backstage rgba props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/persistence.ts`                                                                                 | Studio sheet object for persisted devtools state                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/sceneSavedStateDivergence.ts`                                                                   | Which scenes have unsaved changes, for the dots in the toolbar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/transformControlsSetup.ts`                                                                      | The gizmo of the selected object: attaching, modes, snapping, writing values                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `src/transformGizmo.ts`                                                                              | How every gizmo looks and where it can be grabbed (also the one on camera paths). Puts its own handles into the `gizmo` and `picker` groups of three's `TransformControls`, which keeps doing the maths and events and finds handles by axis name. `transformGizmo.test.ts` runs it on the installed three, so an upgrade that changes those groups fails there; without them it falls back to three's handles in our colours                                                                                                                                                                                                                                                          |
| `src/persistObjectTransform.ts`                                                                      | Gizmo → sheet writes; only components that changed during the drag                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/constants.ts`                                                                                   | `EXTENSION_ID`, `DEVTOOLS_SHEET_ID`, registry flags                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/types.ts`                                                                                       | Renderer types. Extension, toolbar and pane types are `import type`d from `@unseenco/backstage/studio`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `src/icons.ts`                                                                                       | SVG strings for toolbar Switch options                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `src/index.ts`                                                                                       | Public runtime exports (no Studio)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/extension.ts`                                                                                   | Public Studio extension exports (`buildExtension`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Commands (from repo root unless noted)

| Task                        | Command                                                    |
| --------------------------- | ---------------------------------------------------------- |
| Build this package only     | `yarn workspace @unseenco/backstage-threejs run build`     |
| Typecheck (via tsc project) | `yarn workspace @unseenco/backstage-threejs run typecheck` |
| Full monorepo typecheck     | `yarn typecheck`                                           |
| Manual test in browser      | `yarn playground` → open `/shared/threejs-scenes/`         |

The playground demo lives at `packages/playground/src/shared/threejs-scenes/`.
Vite resolves `@unseenco/backstage/threejs` and
`@unseenco/backstage/threejs/extension` to source via `tsconfig.base.json` — no
separate build step needed for playground dev.

## Integration pattern

```js
import studio from '@unseenco/backstage/studio'
import {buildExtension} from '@unseenco/backstage/threejs/extension'

let activeScene = scene

const devtools = buildExtension({
  renderer,
  scenes: [{scene, camera: sceneCamera}],
  studio,
  // Prefer config callbacks to receive persisted restore during init.
  onSceneSwitch(_name, scene) {
    activeScene = scene
  },
  onOrbitModeSwitch(enabled) {
    // e.g. pause gameplay camera while orbiting
  },
})
// Late subscribers also work via returned methods, but miss the init restore:
// devtools.onOrbitModeSwitch((enabled) => { ... })
studio.extend(devtools.extension)

// When the app switches scenes outside the toolbar flyout:
// devtools.switchScene('Scene 2')
// or: devtools.switchScene(1)

function loop() {
  requestAnimationFrame(loop)
  devtools.update()
  renderer.render(activeScene, devtools.getCamera())
}
```

`buildExtension` needs the **renderer** and at least one **scene/camera pair**
from the user's app. Scene switching in the render loop is user-driven via
`onSceneSwitch` — the extension does not call `renderer.render()` itself, except
for the Camera view pane of a page that doesn't use `render()`. It cannot
discover scenes automatically because `studio.extend()` only accepts a static
extension config object. Call `devtools.switchScene(nameOrIndex)` when the app
changes scenes outside the toolbar so persistence, orbit/helpers, and listeners
stay in sync.

## configureBackstageThreejs

Call once at project startup to set project-wide defaults for `autoAddObject`.
Per-call options are merged on top (excludes accumulate; includes accumulate).

```js
import {
  autoAddObject,
  configureBackstageThreejs,
} from '@unseenco/backstage/threejs'

configureBackstageThreejs({
  autoAddObject: {
    exclude: {
      uniforms: ['uTime'], // skip specific shader uniforms
      material: ['map'], // skip material props
      transform: ['visible'], // skip transform keys
    },
    // or a flat list applies to every category:
    // exclude: ['uTime'],
  },
})
```

Returns `{ reset() }` to restore the previous config (useful in tests).

## autoAddObject

Register a Three.js object on a Backstage sheet with auto-parsed transforms and
material properties:

```js
import {autoAddObject} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'

const sheetObject = autoAddObject(mesh, sheet, {
  objectKey: 'My Mesh', // default: mesh.name || 'Object'
  namespace: '', // optional prefix for objectKey
  exclude: {uniforms: ['uNoise']}, // merged with configureBackstageThreejs defaults
  include: [], // whitelist material props/uniforms
  trackMaterial: true, // default: true when mesh has material
})
```

Adding the same Object3D under the same key returns the existing sheet object. A
key that a helper made earlier is reconfigured, so rebuilding a scene works; a
key the app made itself keeps Backstage's "called twice" error
(`registrationGuard.ts`). `autoAddObject` registers the Object3D in an internal
registry used by `buildExtension` for bidirectional selection.

### Values are applied as a diff

`onValuesChange` hands over all of an object's values. Each applier runs them
through a `createChangeTracker()` first and writes only what is new, so values
the app drives itself (`uTime`) aren't reset. Everything counts as new on the
first run and when the target changes (a swapped material).

### Material props layout

`buildMaterialProps` passes `groups` to `types.compound()` for the collapsible
headings. **Prop paths never contain the group**, and saved paths are never
renamed. Colours above 1 get `<key>HdrIntensity`. Props replaced by a node
(`colorNode` → `color`) go to an "Overridden by nodes" group.

### Separate materials

`configureBackstageThreejs({materials: 'separate'})` registers every _named_
material under `Shared Materials / <name>` on first use, so nothing moves later.
Existing projects migrate with `moveMaterialState()`. The plan is to make it the
default at 1.0.

### Shared materials (auto-split)

When a second `autoAddObject` call uses the **same Material instance** as a
previously registered mesh:

1. Material props are removed from the first mesh (via `reconfigure`)
2. A dedicated Backstage object is created under
   `Shared Materials / <material.name>`
3. Both meshes get `showPropsOf([materialObject])` so material props appear in
   each mesh’s details pane

Unnamed materials log a warning and use a temporary
`Shared Materials / Material (<uuid>)` key — name the material for stable
persisted state. Pass `trackMaterial: false` to opt out of embedding/split. If
you already called `autoAddMaterial`, the first mesh skips embedding and links
via `showPropsOf` immediately.

### Shared objects, and one target on several sheets

- `shared` (`SharedOption` in `config.ts`) goes through
  `buildSheetObjectPathOptions()`, which expands `local` and drops paths the
  config doesn't have. Re-registering without it passes `shared: false`, so hot
  reload can stop sharing.
- **Materials have one registry entry per sheet**
  (`getMaterialEntry(material, sheet)`). When a second sheet uses a material,
  `splitOnOtherSheets()` moves it out of meshes that embed it, and
  `shareBetweenSheets()` gives all its objects one shared key: one the user
  gave, else `Shared Materials / <name>`. `shared: false` opts out. A mesh's
  `shared` option is passed on to its material.
- **Write through `connectWriter()`** (`sceneWriters.ts`), not `onValuesChange`.
  When writers for one target are on several sheets, only those of the rendered
  scene write (`Scene.prototype.onBeforeRender`, patched the first time this
  happens; the extension also calls `applyValuesOfScene()` on scene switch). A
  sheet's scenes are those of the objects that only it has. Switching writes
  only what differs from what Backstage last wrote, so app-driven values
  survive.
- **Build configs in `buildFromOriginalValues()`**: prop defaults are read from
  the target, which may have another sheet's saved values by then.
- `getSheetObjectForObject3D()` gives the link of the rendered scene. For all of
  them, use `getSheetObjectsForObject3D()`, or `getSheetObjectsInScene()` for
  one scene.

Covered by `src/sharedObjects.test.ts`. Playground: `/shared/shared-objects/`.

## autoAddMaterial

Register a Three.js material on a Backstage sheet with auto-parsed material
properties only (no transforms, no selection registry):

```js
import {autoAddMaterial} from '@unseenco/backstage/threejs'

const sheetObject = autoAddMaterial(material, sheet, {
  objectKey: 'Shared Material', // default: material.name || 'Material'
  namespace: '',
  exclude: {uniforms: ['uTime']}, // merged with configureBackstageThreejs defaults
  include: [],
})
```

Uses the same material parser as `autoAddObject` (`buildMaterialProps`). Prefer
this when you only need material props (e.g. a shared material used by multiple
meshes). Explicit `autoAddMaterial` also marks the material as shared so later
`autoAddObject` calls do not embed it.

### Texture props

Material texture slots (`map`, `normalMap`, etc.) and shader uniform textures
are registered as Backstage `types.image` props with `persist: false`, so
assignments apply for the current session only and are cleared on refresh. They
are also marked **transient** (excluded from exported project state JSON).

## TSL uniforms (`autoAddUniforms`, `uniforms` option)

`src/uniformProps.ts` holds the one uniform parser/applier for classic
`ShaderMaterial` uniforms and TSL nodes (`uniform()`, `texture()`): anything
shaped `{value}`, typed by duck flags (`isColor`, `isVector2/3/4`, `isTexture`,
TSL `nodeType` `'int'`/`'uint'`). **Never import `three/tsl` or `three/webgpu`
from package source** — the runtime bundle must stay WebGL-only for non-TSL
users. `autoAddUniforms(map, sheet)` puts props at the top level of its own
object; `autoAddObject` / `autoAddMaterial` `uniforms` + `uniformsGui` options
merge extra uniforms under `material.uniforms` (first material on multi-material
meshes). Uniforms named with `setName()` are discovered by walking the
material's nodes; `Fn()` bodies are opaque until build, so those stay a manual
list. `autoAddUniforms()` claims its uniforms, so register it before the meshes
or they show up twice. Tests import real nodes from `three/tsl`; root
`jest.config.js` transforms only `three/build/three.(tsl|webgpu|core).js`.
Playground: `/shared/webgpu-and-tsl/`. Other demos:
`/shared/materials-and-cameras/` and `/shared/react-three-fiber/`.

## Teardown (`detachAutoAdded`)

Every `autoAdd*` helper ties its cleanup to the core `sheetObject.onDetach()`
hook, so `detachAutoAdded(root | sheetObject)`, `sheet.detachObject()`,
`sheet.unload()` and `project.unloadSheet()` all: unsubscribe `onValuesChange`,
unregister that sheet object's own Object3D link, and release material registry
entries. Shared material entries track `users` (mesh sheet objects);
`autoCreated` (auto-split) entries detach with their last user, explicit
`autoAddMaterial` ones never do and unlink themselves from users' `showPropsOf`
on detach. Covered by `src/detachAutoAdded.test.ts`.

## Selection sync

When both `autoAddObject` and `buildExtension` are used:

- **Outline → viewport**: selecting a Backstage object shows a `BoxHelper` on
  the matching Three.js object (can be turned off: `selectionBox` config / View
  menu). Objects without bounds get a cube sized ~3% of their distance from the
  orbit camera.
- **Viewport → outline** (orbit mode only): click a registered object to select
  it in the outline. Only the primary button counts, and the pointerup must
  follow a pointerdown on the same element and pointerId, moving under 3px.
  Hidden objects (or under a hidden ancestor) are ignored. Line/point raycast
  thresholds are ~4px at the orbit target's distance. Clicks on the transform
  gizmo don't select (`isGizmoActive`; selectionSync's pointerup runs before
  TransformControls').
- A click on empty space keeps the selection. Escape clears it.
- Studio reports selection changes after the fact: the empty selection made for
  an unregistered object must not clear that object (`selectionSync` handles
  it).
- **No camera hitbox mesh any more.** Registered cameras, lights and empties
  (subtree without renderable geometry) are picked analytically: ray vs a ~10px
  sphere at their world position; nearest of these and mesh hits wins. Nothing
  is added to the user's scene for picking.
- **Inspected object**: `setInspectedObject(object)` shows the box on any object
  in the active scene. Registered → `studio.setSelection`; unregistered → Studio
  selection cleared and the box shown locally. Frame/isolate and their toolbar
  buttons use it. Internal API (for the scene inspector pane), not on
  `ThreejsDevtools`.
- `userData.backstageIgnore = true` hides an object's whole subtree from the
  scene-lines helper. Helpers (`type` ends in `Helper`, TransformControls,
  anything marked with `markDevtoolsObject`) are never lines, picks or bounds.

Selection state is ephemeral — not persisted to sheets.

### Multi-scene outline filtering

When `scenes` has more than one entry, the outline shows only sheets that have
registered objects in the **active** scene. Sheets belonging solely to other
scenes are hidden via `project.sheet(id, {visible})`. Sheets with objects in
multiple scenes stay visible whenever any of those scenes is active. An object
on several sheets counts only for those of its scene. Filtering re-runs on scene
switch and when the object registry changes.

## Persistence

Devtools state is stored on a **Studio project sheet**
(`studio.getStudioProject().sheet('Extension: backstage-threejs')`), one object
per scene (`Devtools: <scene name>`):

- `orbitEnabled` — scene vs orbit camera
- `position` / `target` — orbit camera pose (default: the scene camera's world
  position, target straight ahead of it)
- `cameraHelperEnabled`, `linesHelperEnabled`, `transformControlsEnabled`
- `fogEnabled` (default false: fog is hidden from the orbit camera)
- `selectionBoxEnabled` (default from config `selectionBox`, else true),
  `lightHelpersEnabled` (default false), `snapEnabled` (default false)
- `transformMode` (default `translate`), `transformSpace` (default `world`)
- `viewMode` (default `shaded`)
- `isolatedObject` — path of the isolated object (`src/objectPath.ts`), `''` for
  none. Cleared on leaving orbit mode or switching scene. Looked up every update
  until it's in the scene, since models load late
- `activeCameraName` — active camera of that scene; `''` is the default camera,
  unknown names fall back to it

New fields always have defaults so older saved state loads.

A shared object `Devtools: ActiveScene` stores `activeSceneName` so scene
switches sync between the main window and the remote editor popup. Each scene
keeps its own orbit/camera devtools state.

Rules:

- Use **non-undoable** transactions (`{undoable: false}`) so devtools state does
  not pollute undo history.
- Subscribe via `stateObj.onValuesChange()` — project state loads
  asynchronously; do not read values synchronously on init.
- Persist camera position/target on OrbitControls **`end`** event, not on
  `change` (avoids debounced stale saves and camera jumps).
- Persist each scalar with individual `set()` calls
  (`set(props.position.x, value)`), not a single object `set(props, {...})` —
  batched object sets cause partial `onValuesChange` callbacks and camera
  snapping.

`backstage/core/src/projects/initialiseProjectState.ts` uses `??=` when
initialising ahistoric state so extension sheet data is not wiped on project
attach.

## Remote editor behaviour

The package depends on Studio remote-editor APIs in
`backstage/studio/src/remoteEditor.ts`:

- `isRemoteEditorOpen()` — main window has a remote editor popup open
- `onRemoteEditorOpenChange(listener)` — subscribe to open/close
- `isRemoteEditorWindow()` from `@unseenco/backstage` — current window is the
  `#backstage-editor` popup

Intended behaviour (do not regress):

| Window     | Behaviour                                                                                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Main**   | Normal persist + apply. When remote opens: save current mode, switch to **scene camera** locally (not persisted). When remote closes: restore saved mode via `setOrbitMode()` (with persist). Ignore `onValuesChange` while remote is open or until close handler finishes (`modeBeforeRemoteEditor` guard). |
| **Remote** | Always opens in **orbit** mode. Applies position/target from sheet until user toggles locally. Does **not** persist toggles or camera drags — keeps main window state independent.                                                                                                                           |

Studio UI visibility: the main window calls `studio.ui.hide()` when opening
remote; persisted visibility must not hide Studio in the remote window (see
`backstage/studio/src/Studio.ts` and `UIRoot.tsx`).

## Device preview

In Studio's phone and tablet preview the page also runs in a frame
(`isPreviewWindow()`), with its own extension instance and no toolbar. What it
writes through `studio.transaction()`, `studio.scrub()` and
`studio.setSelection()` is sent to the window that owns the state
(`backstage/studio/src/devicePreview/sendEdits.ts`), and that window's toolbar
works on the frame through the persisted state. So anything the toolbar sets
must be persisted to work there.

The page underneath is covered: `studio.ui.isPageCovered` is true, and its loop
should skip rendering but keep calling `devtools.update()`.

## Toolbar

Order: scene Flyout (several scenes) → `Camera: <name>` Flyout (several cameras
in the active scene, `checked` items) → scene/orbit **Switch** (its `value` must
stay in sync with local `mode`). Orbit mode adds: camera helper, scene lines,
transform controls (+ translate/rotate/scale and world/local switches and a Snap
toggle when something is selected), **Frame selected** and **Isolate selected /
Show everything** (only while something is inspected or isolated), then the
**View** Flyout (Shaded / Wireframe / Normals / Clay, then Selection box and
Light helpers). The toolbar refreshes on inspected-object changes. The last
items (both camera modes) are `{type: 'Pane', pane: 'threejs-camera-view'}` and
`'threejs-inspector'`: Studio draws the pane's icon and title, selects it while
open and toggles it. Studio's historic/ahistoric atoms are only subscribed (for
unsaved dots) when there are several scenes.

## Viewport tools

- **Isolate** uses camera layer 31, never `visible` (Backstage animates
  `visible`). The orbit camera is set to layer 31 only; the subtree, all scene
  lights and the extension's own helpers/gizmo/box get the layer, and exactly
  those are restored on exit. Otherwise the orbit camera mirrors the scene
  camera's layer mask. Ends when leaving orbit mode or switching scene.
- **View modes** set `scene.overrideMaterial` on the active scene only in orbit
  mode, restoring the app's own. Extension materials set `allowOverride = false`
  (the field exists in newer three only).
- **Light helpers** use three's helper classes (+ `RectAreaLightHelper` from
  examples), ~4% of camera-to-target distance, rebuilt on toggle / scene switch
  / registry change. Lights that cast shadows also get a `CameraHelper` for the
  shadow camera.
- `controlsElement` config: element that receives orbit, gizmo and picking
  events (HTML above the canvas). Ray coordinates still use the canvas rect. A
  canvas with `pointer-events: none` is switched to `auto` in orbit mode.

## Docked canvas

The fitting lives in Studio: `backstage/studio/src/UI/dockedCanvas.ts`, public
as `studio.ui.fitDockedCanvas(canvas, {overlay, onResize})`.
`src/dockedCanvas.ts` here only resizes the renderer and updates camera aspects.

While docked, Studio makes `<body>` absolute at the docked rect and sets
`--backstage-dock-top/left/width/height` on `<html>`, but `position: fixed`,
`100vw/100vh` and `renderer.setSize(innerWidth, innerHeight)` canvases still
cover the window. On each dock change (once per frame): remove our
`data-backstage-dock-fit` marks, measure ancestors from the canvas (and
`overlay`, our `controlsElement`) up to `<body>` (window-covering fixed →
`fixed`; about window-wide/tall while the dock is narrower/shorter →
`width`/`height`), apply one injected `!important` stylesheet, dispatch one
window `resize` (re-entrancy guarded), then next frame call `onResize`, which
here does `renderer.setSize(w, h, false)` + camera aspect + `onViewportResize`,
only if the app didn't already match the canvas CSS size. Undock reverses it.
Does nothing if Studio never docks. Disable with `fitDockedCanvas: false`.

## Build / lint quirks

- Follow `packages/react` for package scaffolding: `devEnv/build.ts`,
  api-extractor, `tsconfig.json` with `composite: true`.
- Publish both CJS and ESM of `index`, `extension` and `r3f` (`dist/*.js`,
  `dist/*.mjs`) via `exports` so Vite/Nuxt share the consumer's `three` peer
  instead of nesting a second copy during CJS prebundling. Keep `three` /
  Backstage peers external in esbuild; target `es2020`.
- The package root must not import `@unseenco/backstage/studio` (runtime-only).
  Studio imports belong only in the `/extension` entry and files it pulls in
  (`buildExtension`, remote-editor helpers, etc.).
- `src/r3f.ts` imports the helpers as `@unseenco/backstage/threejs`, never by
  relative path. Otherwise its bundle gets its own `configureBackstageThreejs()`
  settings and registries, which only shows in published builds.
- Runtime, `/extension` and `/r3f` are separate esbuild bundles. Any
  module-level mutable state shared between them (today: `objectRegistry`,
  `materialRegistry`, `sceneWriters`) must live on `globalThis` (or an
  equivalent cross-bundle singleton), or selection sync will break in published
  builds while still working in the playground (source aliases).
- `devEnv/build.ts` must be covered by `devEnv/tsconfig.json`, or it isn't
  typechecked.
- `@unseenco/backstage/studio` must not import `@unseenco/backstage` value
  exports (lint rule) — remote-editor helpers live in
  `backstage/studio/src/remoteEditor.ts` with a local `isRemoteEditorWindow()`
  duplicate.
- This package **may** import `isRemoteEditorWindow` from `@unseenco/backstage`
  and remote-editor helpers (`isRemoteEditorOpen`, `onRemoteEditorOpenChange`)
  from `@unseenco/backstage/studio`.
- OrbitControls import path: `three/examples/jsm/controls/OrbitControls.js` (not
  `three/addons/...`).
- Register the package in root `devEnv/cli.ts`, `tsconfig.base.json`, and
  `devEnv/typecheck-all-projects/tsconfig.all.json` when adding new surface
  area.

## Monorepo touchpoints outside this folder

- `backstage/studio/src/remoteEditor.ts` — remote editor open/close tracking
  (extracted from `GlobalToolbar.tsx`)
- `backstage/core/src/coreExports.ts` — exports `isRemoteEditorWindow`
- `backstage/studio/src/index.ts` — exports `isRemoteEditorOpen`,
  `onRemoteEditorOpenChange`

## When extending

Future features (helpers, grid, etc.) should follow the same patterns:

1. Keep runtime state in the user's Three.js scene; use Studio sheets only for
   **devtools UI state** that should persist.
2. Respect main vs remote editor isolation — remote is for editing Backstage
   objects; the main window keeps rendering the scene.
3. Add toolbar tools via the `toolbars` extension API; `import type` its types
   from `@unseenco/backstage/studio`.
4. Test manually via the playground demo and remote editor flow (open popup,
   toggle cameras, drag orbit, close, refresh). Test `autoAddObject` selection
   by toggling orbit mode and clicking meshes.
