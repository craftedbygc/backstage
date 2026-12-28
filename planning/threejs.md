# Three.js package

Read this before working on `packages/threejs` (and its `AGENTS.md`). Two rounds
of fixes and features are built and on `main`; the user docs are in
`docs/guide/integrations/three-js.md`.

## Rules

- No imports from `three/webgpu` or `three/tsl`. Detect types by `is*` flags and
  shape, not `instanceof`: a project can end up with two copies of three.
- Nothing dev-only is added to the scene by the runtime entry. Lights, cameras
  and empties are picked without adding meshes.
- Isolation uses a camera layer, not `visible`, because Backstage animates
  `visible`.
- Registering an object or material must not change it (no rounded or clamped
  colours, no lost texture settings).
- Only changed values are written, so values the app animates aren't
  overwritten. An app that wants a value reset does it itself.
- Moving an object with the gizmo writes only the props that moved.
- Paths don't change when props are regrouped
  (`types.compound(props, {groups})`) or listed in another order.
- Rotations show degrees (`display: 'degrees'`); state stays in radians.
- Renderer stats are opt-in, because projects often have their own. The
  inspector's tree matches the Studio outline.

## Limits

- Shader compile errors show on `WebGLRenderer` only: `WebGPURenderer` has no
  hook for them.
- The texture viewer has no preview for cube and 3D textures.
- TSL uniforms are found when named with `setName()`, except inside `Fn()`.
  Props replaced by a node are listed as overridden.
- Bones and single instances are left out of the morph and mesh props.
- Cameras aren't found automatically, on purpose.

## Left for later

- Make `materials: 'separate'` the default at 1.0. `moveMaterialState()` moves
  existing state.
- Warn when two different materials have the same name in separate mode.
- GPU time per frame and a graph of draw calls.

## Three.js Inspector

Three's own Inspector works with `WebGPURenderer` only. It covers performance,
memory, a timeline and node previews, but has no scene tree, property editing or
picking. Don't copy it: shader source, texture memory and the texture viewer are
the parts you'd miss by choosing Backstage, and those are built.
