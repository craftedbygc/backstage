---
name: backstage-threejs
description: Animate a Three.js scene with @unseenco/backstage - register objects, lights, materials, uniforms, cameras and the renderer with autoAddObject/autoAddObjects/autoAddMaterial/autoAddUniforms/autoAddCamera/autoAddRenderer, add the Three.js Studio extension in development, and clean up on teardown. Use when a project renders with three (including React Three Fiber) and Backstage should drive objects in it.
---

# Animate a Three.js scene with Backstage

Read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` first. The full reference is `dist/docs/guide/integrations/three-js.md`, with `three-js-materials.md`, `three-js-cameras.md` and `three-js-rendering.md` beside it, and the API is under `dist/docs/api/backstage-threejs*.md`. If Backstage itself isn't set up yet (project, Studio in dev, dev server), do the `backstage-setup` skill first.

## Steps

1. **Install.** `npm i @unseenco/backstage three`. Runtime helpers come from `@unseenco/backstage/threejs`. The Studio extension comes from `@unseenco/backstage/threejs/extension`: it is a named `buildExtension` export, not a default export.

2. **Register what should be editable** on a sheet, giving each a stable `objectKey`:
   - a model or whole scene: `autoAddObjects(root, sheet, {namespace, filter, getOptions})`. Keys come from node names, so pass `objectKey` through `getOptions` for objects that matter. It returns `{objects, detach}`.
   - one object: `autoAddObject(object, sheet, {objectKey})`. It makes `transform`, `rendering` (meshes), `light` (lights) and `scene` (scenes) props, plus material and uniform props. Cameras go to `autoAddCamera`.
   - a material shared between meshes: `autoAddMaterial(material, sheet, {objectKey})`, called before the meshes
   - TSL or classic uniforms: `autoAddUniforms(uniforms, sheet, {objectKey, gui})`, or `uniforms` on `autoAddObject`. TSL uniforms named with `.setName('uGlow')` are found by themselves, except inside an `Fn()`
   - the camera: `autoAddCamera(camera, sheet, {objectKey})`. To cut between cameras with keyframes: `autoAddCameraSwitcher(sheet, [{name, camera}])`, then render with its `getCamera()`
   - a camera move along a line: a `types.path()` prop on an object of its own, played on the camera by a clip that the person adds in Studio, or you with the `addClip` MCP tool. `pathFromGLB(gltf, {camera: 'Name'})` makes one from a Blender export. See the Camera paths guide
   - tone mapping and exposure: `autoAddRenderer(renderer, sheet)`
   - an environment map: a scene registered with `autoAddObject()` already has an `environment` prop, and dropping an `.hdr` file on it in Studio lights the scene. Production finds the file through `assets: {baseUrl}` on `getProject()`. For an `.hdr` elsewhere, such as a background, `hdrFile()` is the prop and `loadHdr(url)` the loader. See `dist/docs/guide/integrations/three-js.md#environment-maps`
   - what people may add themselves in Studio's outline: `addObjectFactories(scene, sheet)` for a point, a light and a mesh, or `addObjectFactory(scene, sheet, 'Tree', () => tree.clone())`. Register these in production too, and again after `detachAutoAdded(scene)`. See `dist/docs/guide/build/object-factories.md`

   For the same object in several scenes, register it on each sheet with `shared: true`, or `shared: {local: ['position']}` to place it per scene. One `Object3D` can be on several sheets, if each scene also has an object of its own. A material used on several sheets is shared by itself, so name it.

   Trim props with `exclude`, `include`, `transient` and `static`. A flat list applies to every category; use `{transform, material, uniforms, light, scene, rendering, morphs}` to be specific. A flat `include` only filters material props and uniforms. `configureBackstageThreejs()` sets defaults. In a new project add `materials: 'separate'`, so each named material has its own object; in an existing one, saved material values need `moveMaterialState()` first. Name materials, or they fall back to UUID keys. Don't exclude `matrixAutoUpdate` or `renderOrder` by hand: transforms already work with `matrixAutoUpdate = false`, and `renderOrder` is in `rendering`.

3. **Add the Studio extension in development only**, inside the same dev-only dynamic import as Studio:

   ```ts
   const [{default: studio}, {buildExtension}] = await Promise.all([
     import('@unseenco/backstage/studio'),
     import('@unseenco/backstage/threejs/extension'),
   ])
   studio.initialize()
   const devtools = buildExtension({
     renderer,
     studio,
     scenes: [{name: 'Main', scene, camera}],
   })
   studio.extend(devtools.extension)
   ```

   In the render loop, call `devtools.update()`, then render inside `devtools.render()`: `devtools.render((view) => renderer.render(scene, view))`, or `devtools.render(() => composer.render())` with post-processing. In orbit mode it draws the orbit view. The callback can run twice in a frame, so keep per-frame updates out of it. Between the two, `if (studio.ui.isPageCovered) return` skips drawing while Studio's phone or tablet preview covers the page. In production, render with your own camera and don't touch `devtools`.

   Options and API: `cameras` or `cameraSwitcher` per scene (with `switchCamera()`, `getActiveCameraName()`, `onCameraSwitch`), `selectionBox: false`, `snap`, `shortcuts: false`, `stats: true`, `frame()` and `isolate()`, `controlsElement` for a canvas behind HTML, `fitDockedCanvas: false`, and `onViewportResize` to resize post-processing buffers. In docked mode the canvas is fitted to Studio's viewport for you. The toolbar has orbit view tools (Frame, Isolate, a View menu with shaded, wireframe, normals and clay), a Camera view pane with what the scene camera sees, and a scene inspector pane for the object tree, geometry and material details, compiled shaders, shader errors and texture memory.

4. **Clean up.** When a scene or route goes away, call `detachAutoAdded(scene)`, or pass one sheet object. For hot reload also call `devtools.dispose()` and `studio.extend(devtools.extension, {reconfigure: true})`. See `dist/docs/guide/build/lifecycle.md`.

5. **React Three Fiber:** import from `@unseenco/backstage/threejs/r3f`. Put `{import.meta.env.DEV && <BackstageDevtools />}` in the `<Canvas>` (it loads Studio and the extension itself, so skip step 3), and call `useAutoAdd(ref, sheet, {objectKey})` or `useAutoAddObjects(object, sheet)` in components. They clean up on unmount. See `dist/docs/guide/start/react-three-fiber.md`.

## Check

- Production code imports only `@unseenco/backstage/threejs` (and `/threejs/r3f`), never `/threejs/extension` or `/studio`.
- Each registered object appears in Studio's outline under the expected key, and edits move it.
- `npx backstage validate` passes after Publish.
