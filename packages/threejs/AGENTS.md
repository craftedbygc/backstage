# AGENTS.md — `@unseenco/backstage/threejs`

Agent-facing notes for developing this package. See the repo root `AGENTS.md` for monorepo-wide toolchain and CI.

## What this package is

A **Studio extension** (dev-time only, AGPL-3.0) that adds Three.js scene inspection tools. It also exports runtime helpers (`autoAddObject()`, `autoAddMaterial()`, `autoAddCamera()`) that bind Three.js objects and materials to Backstage sheets. Consumers still use `@unseenco/backstage` for animation; these helpers automate the manual `sheet.object()` + `onValuesChange` wiring.

The main entry points are:

- Package root (`@unseenco/backstage/threejs`) — runtime helpers: `autoAddObject()`, `autoAddMaterial()`, `autoAddCamera()`, `configureBackstageThreejs()` (no Studio)
- `@unseenco/backstage/threejs/extension` — `buildExtension()` Studio devtools (cameras, orbit controls, selection sync)

`buildExtension()` returns:

- `extension` — pass to `studio.extend()`
- `getCamera()` — active camera for `renderer.render(scene, camera)` (active scene camera or internal OrbitControls camera)
- `isOrbitMode()` — whether the OrbitControls camera is currently active
- `onSceneSwitch(callback)` / config `onSceneSwitch` — subscribe to scene changes; callback receives `(name, scene)` with the original `Scene` reference from init. Pass via `buildExtension({ onSceneSwitch })` to receive persisted restore during init; the returned `onSceneSwitch()` only gets later changes.
- `switchScene(nameOrIndex)` — programmatically switch the active scene by configured name or index (same path as the toolbar flyout: persist, side effects, notify). No-op if already active or unknown.
- `getActiveSceneName()` — current active scene name
- `onOrbitModeSwitch(callback)` / config `onOrbitModeSwitch` — subscribe to orbit/scene camera toggles; callback receives `(enabled)`. Pass via `buildExtension({ onOrbitModeSwitch })` to receive persisted restore during init; the returned `onOrbitModeSwitch()` only gets later changes.
- `update()` — call each frame when orbit mode is active
- `dispose()` — tear down listeners and controls

`three` and `@unseenco/backstage` are **peer dependencies** (use `@unseenco/backstage/core-lite` instead for Backstage Lite apps — do not install both in one bundle). `@unseenco/backstage/studio` and `@unseenco/backstage/studio-lite` are **optional** peers (required only for `/extension`; use studio-lite with core-lite). The bundle marks them external in `devEnv/build.ts`.

## Source layout

| File | Role |
| --- | --- |
| `src/buildExtension.ts` | Core logic: cameras, OrbitControls, toolbar, remote-editor behaviour, selection sync |
| `src/autoAddObject.ts` | Register Three.js objects on Backstage sheets |
| `src/autoAddMaterial.ts` | Register Three.js materials on Backstage sheets (material props only) |
| `src/autoAddUniforms.ts` | Register a map of TSL / classic uniforms on a sheet |
| `src/uniformProps.ts` | Shared uniform prop config + applier (classic and TSL, duck-typed) |
| `src/detachAutoAdded.ts` | Public teardown helper for auto-added objects |
| `src/buildTransformProps.ts` | Transform prop config + applier |
| `src/buildMaterialProps.ts` | Material prop introspection + applier |
| `src/textureUtils.ts` | Texture slot detection, settings copy, async loading |
| `src/objectRegistry.ts` | Object3D ↔ ISheetObject registry (singleton on `globalThis` so runtime + `/extension` bundles share it) |
| `src/selectionSync.ts` | Bidirectional outline ↔ orbit selection via BoxHelper + raycasting |
| `src/outlineSceneVisibility.ts` | Multi-scene: hide inactive scenes' sheets from the Studio outline |
| `src/config.ts` | Project-wide `configureBackstageThreejs()` defaults |
| `src/colorUtils.ts` | Linear ↔ sRGB color conversion for Backstage rgba props |
| `src/persistence.ts` | Studio sheet object for persisted devtools state |
| `src/constants.ts` | `EXTENSION_ID`, `DEVTOOLS_SHEET_ID`, registry flags |
| `src/types.ts` | Local `BackstageExtension` / toolbar types (avoids pulling full Studio types at build time) |
| `src/icons.ts` | SVG strings for toolbar Switch options |
| `src/index.ts` | Public runtime exports (no Studio) |
| `src/extension.ts` | Public Studio extension exports (`buildExtension`) |

## Commands (from repo root unless noted)

| Task | Command |
| --- | --- |
| Build this package only | `yarn workspace @unseenco/backstage/threejs run build` |
| Typecheck (via tsc project) | `yarn workspace @unseenco/backstage/threejs run typecheck` |
| Full monorepo typecheck | `yarn typecheck` |
| Manual test in browser | `yarn playground` → open `/shared/three-basic-vanilla-devtools/` |

The playground demo lives at `packages/playground/src/shared/three-basic-vanilla-devtools/`. Vite resolves `@unseenco/backstage/threejs` and `@unseenco/backstage/threejs/extension` to source via `tsconfig.base.json` — no separate build step needed for playground dev.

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

`buildExtension` needs the **renderer** and at least one **scene/camera pair** from the user's app. Scene switching in the render loop is user-driven via `onSceneSwitch` — the extension does not call `renderer.render()` itself. It cannot discover scenes automatically because `studio.extend()` only accepts a static extension config object. Call `devtools.switchScene(nameOrIndex)` when the app changes scenes outside the toolbar so persistence, orbit/helpers, and listeners stay in sync.

## configureBackstageThreejs

Call once at project startup to set project-wide defaults for `autoAddObject`. Per-call options are merged on top (excludes accumulate; includes accumulate).

```js
import {autoAddObject, configureBackstageThreejs} from '@unseenco/backstage/threejs'

configureBackstageThreejs({
  autoAddObject: {
    exclude: {
      uniforms: ['uTime'],       // skip specific shader uniforms
      material: ['map'],         // skip material props
      transform: ['visible'],    // skip transform keys
    },
    // or a flat list applies to all three categories:
    // exclude: ['uTime'],
  },
})
```

Returns `{ reset() }` to restore the previous config (useful in tests).

## autoAddObject

Register a Three.js object on a Backstage sheet with auto-parsed transforms and material properties:

```js
import {autoAddObject} from '@unseenco/backstage/threejs'
import {buildExtension} from '@unseenco/backstage/threejs/extension'

const sheetObject = autoAddObject(mesh, sheet, {
  objectKey: 'My Mesh',   // default: mesh.name || 'Object'
  namespace: '',           // optional prefix for objectKey
  exclude: {uniforms: ['uNoise']}, // merged with configureBackstageThreejs defaults
  include: [],             // whitelist material props/uniforms
  trackMaterial: true,     // default: true when mesh has material
})
```

`autoAddObject` calls `sheet.object()` without `reconfigure` — same `objectKey` returns the existing instance per Backstage's normal rules. It registers the Object3D in an internal registry used by `buildExtension` for bidirectional selection.

### Shared materials (auto-split)

When a second `autoAddObject` call uses the **same Material instance** as a previously registered mesh:

1. Material props are removed from the first mesh (via `reconfigure`)
2. A dedicated Backstage object is created under `Shared Materials / <material.name>`
3. Both meshes get `showPropsOf([materialObject])` so material props appear in each mesh’s details pane

Unnamed materials log a warning and use a temporary `Shared Materials / Material (<uuid>)` key — name the material for stable persisted state. Pass `trackMaterial: false` to opt out of embedding/split. If you already called `autoAddMaterial`, the first mesh skips embedding and links via `showPropsOf` immediately.

## autoAddMaterial

Register a Three.js material on a Backstage sheet with auto-parsed material properties only (no transforms, no selection registry):

```js
import {autoAddMaterial} from '@unseenco/backstage/threejs'

const sheetObject = autoAddMaterial(material, sheet, {
  objectKey: 'Shared Material', // default: material.name || 'Material'
  namespace: '',
  exclude: {uniforms: ['uTime']}, // merged with configureBackstageThreejs defaults
  include: [],
})
```

Uses the same material parser as `autoAddObject` (`buildMaterialProps`). Prefer this when you only need material props (e.g. a shared material used by multiple meshes). Explicit `autoAddMaterial` also marks the material as shared so later `autoAddObject` calls do not embed it.

### Texture props

Material texture slots (`map`, `normalMap`, etc.) and shader uniform textures are registered as Backstage `types.image` props with `persist: false`, so assignments apply for the current session only and are cleared on refresh. They are also marked **transient** (excluded from exported project state JSON).

## TSL uniforms (`autoAddUniforms`, `uniforms` option)

`src/uniformProps.ts` holds the one uniform parser/applier for classic `ShaderMaterial` uniforms and TSL nodes (`uniform()`, `texture()`): anything shaped `{value}`, typed by duck flags (`isColor`, `isVector2/3/4`, `isTexture`, TSL `nodeType` `'int'`/`'uint'`). **Never import `three/tsl` or `three/webgpu` from package source** — the runtime bundle must stay WebGL-only for non-TSL users. `autoAddUniforms(map, sheet)` puts props at the top level of its own object; `autoAddObject` / `autoAddMaterial` `uniforms` + `uniformsGui` options merge extra uniforms under `material.uniforms` (first material on multi-material meshes). No node-graph discovery (Fn() bodies are opaque until build). Tests import real nodes from `three/tsl`; root `jest.config.js` transforms only `three/build/three.(tsl|webgpu|core).js`. Playground: `/shared/three-tsl-uniforms/`.

## Teardown (`detachAutoAdded`)

Every `autoAdd*` helper ties its cleanup to the core `sheetObject.onDetach()` hook, so `detachAutoAdded(root | sheetObject)`, `sheet.detachObject()`, `sheet.unload()` and `project.unloadSheet()` all: unsubscribe `onValuesChange`, unregister the Object3D link (only if it still points at that sheet object), and release material registry entries. Shared material entries track `users` (mesh sheet objects); `autoCreated` (auto-split) entries detach with their last user, explicit `autoAddMaterial` ones never do and unlink themselves from users' `showPropsOf` on detach. Covered by `src/detachAutoAdded.test.ts`.

## Selection sync

When both `autoAddObject` and `buildExtension` are used:

- **Outline → viewport**: selecting a Backstage object shows a `BoxHelper` on the matching Three.js object
- **Viewport → outline** (orbit mode only): click a registered object to select it in the outline (uses raycasting; ignores OrbitControls drags via a 3px movement threshold)

Selection state is ephemeral — not persisted to sheets.

### Multi-scene outline filtering

When `scenes` has more than one entry, the outline shows only sheets that have registered objects in the **active** scene. Sheets belonging solely to other scenes are hidden via `project.sheet(id, {visible})`. Sheets with objects in multiple scenes stay visible whenever any of those scenes is active. Filtering re-runs on scene switch and when the object registry changes.

## Persistence

Devtools state is stored on a **Studio project sheet** (`studio.getStudioProject().sheet('Extension: backstage-threejs')`), one object per scene (`Devtools: <scene name>`):

- `orbitEnabled` — scene vs orbit camera
- `position` / `target` — orbit camera pose

A shared object `Devtools: ActiveScene` stores `activeSceneName` so scene switches sync between the main window and the remote editor popup. Each scene keeps its own orbit/camera devtools state.

Rules:

- Use **non-undoable** transactions (`{undoable: false}`) so devtools state does not pollute undo history.
- Subscribe via `stateObj.onValuesChange()` — project state loads asynchronously; do not read values synchronously on init.
- Persist camera position/target on OrbitControls **`end`** event, not on `change` (avoids debounced stale saves and camera jumps).
- Persist each scalar with individual `set()` calls (`set(props.position.x, value)`), not a single object `set(props, {...})` — batched object sets cause partial `onValuesChange` callbacks and camera snapping.

`backstage/core/src/projects/initialiseProjectState.ts` uses `??=` when initialising ahistoric state so extension sheet data is not wiped on project attach.

## Remote editor behaviour

The package depends on Studio remote-editor APIs in `backstage/studio/src/remoteEditor.ts`:

- `isRemoteEditorOpen()` — main window has a remote editor popup open
- `onRemoteEditorOpenChange(listener)` — subscribe to open/close
- `isRemoteEditorWindow()` from `@unseenco/backstage` — current window is the `#editor` popup

Intended behaviour (do not regress):

| Window | Behaviour |
| --- | --- |
| **Main** | Normal persist + apply. When remote opens: save current mode, switch to **scene camera** locally (not persisted). When remote closes: restore saved mode via `setOrbitMode()` (with persist). Ignore `onValuesChange` while remote is open or until close handler finishes (`modeBeforeRemoteEditor` guard). |
| **Remote** | Always opens in **orbit** mode. Applies position/target from sheet until user toggles locally. Does **not** persist toggles or camera drags — keeps main window state independent. |

Studio UI visibility: the main window calls `studio.ui.hide()` when opening remote; persisted visibility must not hide Studio in the remote window (see `backstage/studio/src/Studio.ts` and `UIRoot.tsx`).

## Toolbar

The extension registers a global toolbar **Flyout** (when multiple scenes are configured) for scene switching and a **Switch** for scene/orbit camera. Switch `value` must stay in sync with local `mode`.

## Build / lint quirks

- Follow `packages/react` for package scaffolding: `devEnv/build.ts`, api-extractor, `tsconfig.json` with `composite: true`.
- Publish both CJS (`dist/index.js`, `dist/extension.js`) and ESM (`dist/index.mjs`, `dist/extension.mjs`) via `exports` so Vite/Nuxt share the consumer's `three` peer instead of nesting a second copy during CJS prebundling. Keep `three` / Backstage peers external in esbuild; target `es2020`.
- The package root must not import `@unseenco/backstage/studio` (runtime-only). Studio imports belong only in the `/extension` entry and files it pulls in (`buildExtension`, remote-editor helpers, etc.).
- `@unseenco/backstage/studio` is an optional peer (`peerDependenciesMeta`); required only when importing `/extension`.
- Runtime and `/extension` are separate esbuild bundles. Any module-level mutable state shared between them (today: `objectRegistry`) must live on `globalThis` (or an equivalent cross-bundle singleton), or selection sync will break in published builds while still working in the playground (source aliases).
- `devEnv/build.ts` must be covered by `devEnv/tsconfig.json` or ESLint pre-commit fails.
- `@unseenco/backstage/studio` must not import `@unseenco/backstage` value exports (lint rule) — remote-editor helpers live in `backstage/studio/src/remoteEditor.ts` with a local `isRemoteEditorWindow()` duplicate.
- This package **may** import `isRemoteEditorWindow` from `@unseenco/backstage` and remote-editor helpers (`isRemoteEditorOpen`, `onRemoteEditorOpenChange`) from `@unseenco/backstage/studio`.
- OrbitControls import path: `three/examples/jsm/controls/OrbitControls.js` (not `three/addons/...`).
- Register the package in root `devEnv/cli.ts`, `tsconfig.base.json`, and `devEnv/typecheck-all-projects/tsconfig.all.json` when adding new surface area.

## Monorepo touchpoints outside this folder

- `backstage/studio/src/remoteEditor.ts` — remote editor open/close tracking (extracted from `GlobalToolbar.tsx`)
- `backstage/core/src/coreExports.ts` — exports `isRemoteEditorWindow`
- `backstage/studio/src/index.ts` — exports `isRemoteEditorOpen`, `onRemoteEditorOpenChange`
- `packages/playground/package.json` — workspace devDependency for the demo

## When extending

Future features (helpers, grid, etc.) should follow the same patterns:

1. Keep runtime state in the user's Three.js scene; use Studio sheets only for **devtools UI state** that should persist.
2. Respect main vs remote editor isolation — remote is for editing Backstage objects; the main window keeps rendering the scene.
3. Add toolbar tools via the `toolbars` extension API; keep types in `src/types.ts` if Studio types are awkward to import.
4. Test manually via the playground demo and remote editor flow (open popup, toggle cameras, drag orbit, close, refresh). Test `autoAddObject` selection by toggling orbit mode and clicking meshes.
