# Three.js package: findings and what was built

Read this before working on `packages/threejs`. Branch: `worktree-threejs-improvements`.

## Bugs found

Found by reading the code against three r185. "Fixed" means fixed on this branch.

| # | Bug | Where |
| --- | --- | --- |
| 1 | `switchScene(99)` throws. The docs say it does nothing. | `buildExtension` |
| 2 | Grid, axes, skeleton, box and light helpers are copied as "scene lines" | `lineHelpers` |
| 3 | Clicking in orbit mode selects hidden objects, since a three raycast ignores `visible` | `selectionSync` |
| 4 | Lines and points are picked from 1 world unit away (the raycaster's default threshold) | `selectionSync` |
| 5 | Clicking the gizmo without dragging, right-clicking, or releasing a drag that began elsewhere changes the selection | `selectionSync` |
| 6 | Moving an object with the gizmo also writes its rotation and scale, so it adds keyframes to props you didn't touch | `persistObjectTransform` |
| 7 | `autoAddCamera` puts a 1-unit box mesh on the camera **in production**: an extra draw call, and app raycasts hit it. It stays after detaching. | `cameraHitbox` |
| 8 | Changing `side`, `transparent` or `blending` often has no visible effect, because the shader isn't rebuilt | `buildMaterialProps` |
| 9 | `exclude` / `include` are ignored for `side`, `blending`, `transparent`, `depthTest`, `depthWrite`, `colorWrite`, `alphaTest` and `wireframe` | `buildMaterialProps` |
| 10 | Negative `displacementBias`, `displacementScale` and `bumpScale` are clamped to 0 | `buildMaterialProps` |
| 11 | Registering a material changes it: colours are rounded to 8 bits, HDR colours are clamped to 1, and `attenuationDistance: Infinity` becomes 1000 | `colorUtils`, `buildMaterialProps` |
| 12 | An image put in an empty `map` or `emissiveMap` slot has no colour space, so it looks washed out. `envMap` gets no equirectangular mapping. | `textureUtils` |
| 13 | Replacing a texture loses its UV `channel` and `mapping` | `textureUtils` |
| 14 | When a second mesh shares a material, the shared object uses the second call's options, so the first mesh's `uniforms` and `exclude` are lost | `autoAddObject` |
| 15 | `autoAddMaterial` after `autoAddObject` on the same material leaves two objects writing to it | `autoAddMaterial` |
| 16 | Calling `autoAddObject` twice on one mesh (hot reload, React strict mode) treats its own material as shared | `autoAddObject` |
| 17 | Transforms don't apply to objects with `matrixAutoUpdate = false` | `buildTransformProps` |
| 18 | A camera inside a rig gives the orbit camera the wrong start position (local, not world), and orbit always turns to face the origin | `buildExtension` |
| 19 | The orbit camera's aspect comes from the window, so it is wrong for any canvas that isn't full-window | `buildExtension` |
| 20 | Crashes with three before r169 (`TransformControls.getHelper`), though the peer range says `>=0.150` | `transformControlsSetup` |
| 21 | Every registered object re-walks all scenes, so adding _n_ objects costs _n²_ | `objectRegistry` |
| 22 | `instanceof` checks fail when a project ends up with two copies of three | several |
| 23 | Docs: `studio.onDockedResize()` should be `studio.ui.onDockedResize()`, and `static: ['renderOrder']` named a prop that didn't exist | `docs/guide` |
| 24 | Building the devtools twice without `dispose()` (hot reload) throws "called sheet.object twice" | `persistence` |
| 25 | A new extension pane opens behind the sequencer | Studio `PaneManager` |

## First steps (built on this branch)

**Properties (designer)**

- Lights: colour, intensity, distance, angle, penumbra, decay, ground colour, size, target, shadow settings.
- Scene: background, environment and fog. Renderer: tone mapping and exposure (`autoAddRenderer`).
- Missing material props: specular, shininess, anisotropy, dispersion, clearcoat normal scale, iridescence thickness, point size, dashes, flat shading, tone mapped and others.
- Shadows and render order on meshes.

**Setup (any project)**

- `autoAddObjects(root, sheet)` registers a whole model or scene.
- Docked mode works out how the canvas is positioned and sized, and fits it to the docked viewport.
- `controlsElement` for pages where HTML covers the canvas.

**Viewport (developer)**

- Several cameras per scene, with a toolbar menu.
- Frame and isolate the selected object.
- Pick and select lights, cameras and empties without adding meshes to the scene.
- View menu: selection box on/off, light helpers, and shaded / wireframe / normals / clay.
- Scene inspector pane: every object in the scene, with geometry, material and texture details, and renderer stats.

**Studio**

- Object types in the outline and the details header (`typeLabel` option on `sheet.object()`).
- Extension panes can set a `defaultSize`, and open above the other panes.

Material props are now listed looks first, then textures, then render state (saved paths are unchanged).

## Rules this work follows

- No imports from `three/webgpu` or `three/tsl`. Detect types by `is*` flags and shape.
- Nothing dev-only is added to the scene by the runtime entry.
- Isolation uses a camera layer, not `visible`, because Backstage animates `visible`.

## Second round (built on this branch)

Ash approved every recommendation from the first round, and asked for the inspector tree to match the outline and for the stats to be opt-in.

| # | What | How it turned out |
| --- | --- | --- |
| 1 | Values your app animates aren't overwritten | Only changed values are written. Projects that relied on Backstage resetting a value now have to do it themselves. |
| 2 | Named materials get their own object | `configureBackstageThreejs({materials: 'separate'})`, plus `moveMaterialState()` for existing state. Off by default. |
| 3 | Degrees | `types.number(x, {display: 'degrees'})` in core. State stays in radians. |
| 4 | HDR colours | `<colour>HdrIntensity` beside a colour that starts above 1 |
| 5 | Shader tools | Source on both backends. Compile errors on `WebGLRenderer` only: `WebGPURenderer` has no hook for them. |
| 6, 7 | Texture memory and viewer | A Textures view in the inspector, with channels and mip levels. No preview for cube and 3D textures. |
| 8, 9 | Empty clicks and keys | Empty clicks keep the selection. F, W, E, R and Escape work over the canvas in orbit mode. |
| 10 | Helpers | Shadow frustums with the light helpers, and gizmo snapping |
| 11 | Material groups | `types.compound(props, {groups})` in core. Paths don't change. |
| 12 | Texture repeat and offset | `textureTransforms: true` |
| 13 | TSL uniforms | Found when named with `setName()`, except inside `Fn()`. Props replaced by a node are listed as overridden. |
| 14 | Morph targets | `morphs`. Bones and single instances are left out. |
| 15 | Camera cuts | `autoAddCameraSwitcher()` |
| 16 | Finding cameras automatically | Not built, as recommended |
| 17 | React Three Fiber | `@unseenco/backstage/threejs/r3f` |
| 18 | Post-processing | `devtools.render(callback)` |
| 19 | Docked fitting | Moved to Studio: `studio.ui.fitDockedCanvas()` |

Playground: `materials-and-cameras` and `react-three-fiber` are new. `threejs-scenes` uses `devtools.render()` and `stats`. `webgpu-and-tsl` uses named uniforms.

### Left for later

- Make `materials: 'separate'` the default at 1.0.
- Warn when two different materials have the same name in separate mode.
- GPU time per frame and a graph of draw calls (the other half of 6).

### Three.js Inspector

Three's own Inspector works with `WebGPURenderer` only. It covers performance, memory, a timeline and node previews. It has no scene tree, property editing or picking. We don't need to copy it: 5, 6 and 7 are the parts you'd miss by choosing Backstage.
