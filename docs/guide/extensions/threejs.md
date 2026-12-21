# Three.js extension

`@unseenco/backstage/threejs` provides runtime helpers and a Studio extension entry point.

## Install

```bash
yarn add @unseenco/backstage three
```

> **Backstage Lite:** Peer `@unseenco/backstage/core-lite` and `@unseenco/backstage/studio-lite` instead for static + variant workflows. Runtime helpers and `/extension` work the same; see [Three.js with Backstage Lite](../backstage-lite/three-js.md).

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
renderer.render(scene, devtools.getCamera())
```

Breaking change from upstream Backstage: **`buildExtension()` lives on `/extension`**, not the package root ([0.1.8 changelog](https://github.com/craftedbygc/backstage/blob/main/CHANGELOG.md)).

## autoAddObject

Registers a `THREE.Object3D` on a sheet with parsed transform, material, shader uniform, and texture props:

```ts
import {autoAddObject, configureBackstageThreejs} from '@unseenco/backstage/threejs'

configureBackstageThreejs({
  autoAddObject: {
    exclude: ['matrixAutoUpdate'],
    transient: ['material.map'], // session-only texture slots
    static: ['renderOrder'],
  },
})

const sheetObject = autoAddObject(mesh, sheet, {
  objectKey: 'Hero mesh',
  // Merged with configureBackstageThreejs() defaults (dot or array paths)
  transient: ['someSessionFlag'],
  static: ['renderOrder'],
})
```

- **`transient`** / **`static`** — same semantics as `sheet.object()` ([Objects](../manual/objects.md)).
- Unit-interval material scalars (`opacity`, `roughness`, `metalness`, …) use a **0–1** Studio range.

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

Playground: **`/shared/three-vanilla-devtools/`** (three scenes, with instancing, a shared material and a shader).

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

Uniforms are not discovered from the node graph — uniforms used inside `Fn()` only exist once the renderer builds the material — so pass the ones you want to edit.

Playground: **`/shared/three-tsl-uniforms/`**.

## autoAddCamera

Registers camera transform and lens props (`focalLength`, `near`, `far`, `zoom`) plus a viewport hitbox for orbit-mode picking.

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

Multi-scene setups hide sheets that only contain objects in **inactive** scenes from the outline (updates on scene switch).

## Selection sync

With `buildExtension()` active, clicking a registered mesh in the viewport selects it in the outline; outline selection shows a `BoxHelper` in orbit mode.

## Production

Ship only `@unseenco/backstage/threejs` runtime imports (`autoAddObject`, …). Do not import `/extension` or `@unseenco/backstage/studio` in production.

## API

[@unseenco/backstage/threejs API](/api/backstage-threejs)
