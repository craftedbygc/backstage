---
title: 'Three.js materials and uniforms'
order: 2
---

# Three.js materials and uniforms

A mesh registered with [`autoAddObject`](./three-js.md#autoaddobject) has its
material's props. This page covers materials used by several meshes, and shader
uniforms.

## autoAddMaterial

Track a shared `Material` on its own sheet object (material props only—no mesh
transform):

```ts
import { autoAddMaterial } from '@unseenco/backstage/threejs'

autoAddMaterial(material, sheet, { objectKey: 'Glass' })
```

Call this before `autoAddObject()` when you want to choose the material object's
key. It takes `objectKey`, `namespace`, `exclude`, `include`, `transient`,
`static`, `shared`, `textureTransforms`, `uniforms` and `uniformsGui`.

## Shared materials

When a **second** `autoAddObject()` uses the same `Material` instance as an
earlier mesh:

1. Material props move to a dedicated object under
   **`Shared Materials / <name>`**.
2. Both meshes link that object via **`showPropsOf`**
   ([showPropsOf](../build/linked-props.md)).
3. The first mesh stops applying material props locally.

Unnamed materials warn and fall back to a UUID-based key. Pass
**`trackMaterial: false`** on `autoAddObject()` to keep material props on the
mesh, or call **`autoAddMaterial()`** first to own the shared object.

### Give every material its own object

Moving the props when a second mesh turns up has a cost: values you saved under
the first mesh no longer apply. To avoid it, give every named material its own
object from the start:

```ts
configureBackstageThreejs({ materials: 'separate' })
```

New projects should turn this on. In a project that already has material values
saved under its meshes, move them once with `moveMaterialState()`:

```ts
import { moveMaterialState } from '@unseenco/backstage/threejs'

const project = getProject('Shop', { state: moveMaterialState(state, scene) })
```

Publish or export from Studio, then remove the call. It reads the material names
from the scene, using each mesh's name as its object key. If your keys are
different, pass a map instead: `{ 'Hero mesh': 'Glass' }`. The state you pass in
isn't changed.

### One material in several scenes

If meshes on different sheets use the same `Material`, each sheet gets its own
`Shared Materials / <name>` object, and they
[share their values](../build/shared-objects.md). You don't need an option for
this. A colour changed in one scene changes in all of them, unless you override
it on one sheet.

- Name the material. Its name is the shared key.
- The props move out of the first mesh when a second sheet uses the material. If
  that scene loads later, call
  `autoAddMaterial(material, sheet, { shared: true })` for the first one up
  front, or use `materials: 'separate'` with `shared: true` on the mesh.
  Otherwise the first scene misses the shared values until the second one loads.
- `autoAddMaterial(material, sheet, { shared: false })` keeps a sheet's values
  to itself.

<DemoLink name="materials-and-cameras">
  Separate materials, morph targets, an HDR colour and a pattern that slides over a vase.
</DemoLink>

## ShaderMaterial uniforms

The uniforms of a `ShaderMaterial` are props under `material.uniforms`. A `gui`
field on a uniform gives its range and step:

```ts
const material = new ShaderMaterial({
  uniforms: { uProgress: { value: 0, gui: { min: 0, max: 1, step: 0.01 } } },
})
```

Leave out uniforms your code drives, such as `uTime`, with
`exclude: { uniforms: ['uTime'] }`.

## Gradients

`gradientTexture()` turns a [gradient prop](../build/prop-types.md#gradients)
into a texture to read colours from in a shader, such as a sky by height:

```ts
import { types } from '@unseenco/backstage'
import { gradientTexture } from '@unseenco/backstage/threejs'

const sky = sheet.object('Sky', {
  colors: types.gradient([
    { color: '#ffd9a0', at: 0 },
    { color: '#2a1450', at: 1 },
  ]),
})

const ramp = gradientTexture(sky.value.colors)
const material = new ShaderMaterial({ uniforms: { uSky: { value: ramp } } })

// In the shader: texture2D(uSky, vec2(height, 0.5))
sky.onValuesChange(({ colors }) => {
  gradientTexture(colors, ramp)
})
```

It's 256 pixels wide and one high, with the start of the gradient at the left.
Give it the texture it made before, and it draws in that one.

## TSL uniforms (WebGPU / node materials)

TSL `uniform()` and `texture()` nodes are driven directly — Backstage writes
each node's `.value`, so no shim is needed.

**A map of uniforms** (e.g. shared by several materials) gets its own object:

```ts
import { Color } from 'three'
import { uniform, texture } from 'three/tsl'
import { autoAddUniforms } from '@unseenco/backstage/threejs'

const uniforms = {
  uProgress: uniform(0),
  uTint: uniform(new Color('#ff7a3d')),
  uNoise: texture(noiseTexture),
}

autoAddUniforms(uniforms, sheet, {
  objectKey: 'Hero / Shader', // default: 'Uniforms'
  gui: { uProgress: { min: 0, max: 1 } }, // range/step per uniform
  exclude: ['uTime'],
})
```

**Per-mesh uniforms** go on the mesh's object, under `material.uniforms` (same
place as `ShaderMaterial` uniforms):

```ts
autoAddObject(mesh, sheet, {
  uniforms: { uGlow: uniform(0.5), uStripes: uniform(8, 'int') },
  uniformsGui: { uGlow: { min: 0, max: 2 } },
})
// autoAddMaterial(material, sheet, { uniforms, uniformsGui }) works the same way
```

| Uniform value                                       | Backstage prop                               |
| --------------------------------------------------- | -------------------------------------------- |
| number (`'int'`/`'uint'` nodes round and step by 1) | number                                       |
| boolean                                             | boolean                                      |
| `Color`                                             | rgba (sRGB in Studio, linear on the uniform) |
| `Vector2` / `Vector3` / `Vector4`                   | compound `x y z w`                           |
| texture                                             | image (session-only, like material textures) |

Matrices and arrays are skipped. Colors and vectors are updated in place. Both
helpers accept classic `{ value }` uniforms too,. Nothing here imports
`three/tsl` or `three/webgpu`: uniforms are recognised by shape, so WebGL-only
apps pay nothing extra.

**Named uniforms are found for you.** Give a uniform a name with `setName()` and
`autoAddObject()` or `autoAddMaterial()` finds it in the material's nodes:

```ts
// `color` and `uniform` come from 'three/tsl'
const uGlow = uniform(0.5).setName('uGlow')
material.emissiveNode = color('#ff7a3d').mul(uGlow)
autoAddObject(mesh, sheet) // has material.uniforms.uGlow
```

A uniform used only inside an `Fn()` can't be found, because the function runs
when the renderer builds the shader. Pass those in `uniforms`. Uniforms you
register with `autoAddUniforms()` first aren't repeated on each mesh.

**Overridden props.** Once a material has a `colorNode`, its `color` does
nothing. Props that a node replaces are listed under **Overridden by nodes** at
the end of the material.
