---
name: backstage-threejs
description: Animate a Three.js scene with @unseenco/backstage - register meshes, materials, uniforms and cameras with autoAddObject/autoAddMaterial/autoAddUniforms/autoAddCamera, add the Three.js Studio extension in development, and clean up on teardown. Use when a project renders with three (including React Three Fiber) and Backstage should drive objects in it.
---

# Animate a Three.js scene with Backstage

Read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` first. The full reference is `dist/docs/guide/extensions/threejs.md`, and the API is under `dist/docs/api/backstage-threejs*.md`. If Backstage itself isn't set up yet (project, Studio in dev, dev server), do the `backstage-setup` skill first.

## Steps

1. **Install.** `npm i @unseenco/backstage three`. Runtime helpers come from `@unseenco/backstage/threejs`. The Studio extension comes from `@unseenco/backstage/threejs/extension`: it is a named `buildExtension` export, not a default export.

2. **Register what should be editable** on a sheet, giving each a stable `objectKey`:
   - meshes and groups: `autoAddObject(mesh, sheet, {objectKey})`, for transform, material, uniform and texture props
   - a material shared between meshes: `autoAddMaterial(material, sheet, {objectKey})`, called before the meshes
   - TSL or classic uniforms: `autoAddUniforms(uniforms, sheet, {objectKey, gui})`, or `uniforms` on `autoAddObject`
   - the camera: `autoAddCamera(camera, sheet, {objectKey})`

   Use `exclude`, `transient` and `static` to trim props; `configureBackstageThreejs()` sets defaults. Name materials, or they fall back to UUID keys.

3. **Add the Studio extension in development only**, inside the same dev-only dynamic import as Studio:
   ```ts
   const [{default: studio}, {buildExtension}] = await Promise.all([
     import('@unseenco/backstage/studio'),
     import('@unseenco/backstage/threejs/extension'),
   ])
   studio.initialize()
   const devtools = buildExtension({renderer, studio, scenes: [{name: 'Main', scene, camera}]})
   studio.extend(devtools.extension)
   ```
   In the render loop, call `devtools.update()` and render with `devtools.getCamera()`, which is the orbit camera while orbit mode is on. In production, render with your own camera and don't touch `devtools`.

4. **Clean up.** When a scene or route goes away, call `detachAutoAdded(scene)`, or pass one sheet object. See `dist/docs/guide/manual/runtime-lifecycle.md`.

5. **React Three Fiber:** there is no `@theatre/r3f` equivalent. Call the same helpers on refs in an effect. See `dist/docs/guide/getting-started/with-react-three-fiber.md`.

## Check

- Production code imports only `@unseenco/backstage/threejs`, never `/threejs/extension` or `/studio`.
- Each registered object appears in Studio's outline under the expected key, and edits move it.
- `npx backstage validate` passes after Publish.
