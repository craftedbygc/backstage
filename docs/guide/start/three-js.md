---
title: 'Add it to a Three.js project'
order: 4
---

# Add it to a Three.js project

Start with an empty Vite project and end with a spinning object you animated in
Studio, saved to a file and ready to ship. The
[Three.js integration](../integrations/three-js.md) pages have the full
reference.

## Create the project

```bash
npm create vite@latest my-scene -- --template vanilla-ts
cd my-scene
npm install @unseenco/backstage three
npm install -D @types/three
```

## Build the scene

Replace `src/main.ts` with:

```ts
import { getProject } from '@unseenco/backstage'
import { autoAddObject } from '@unseenco/backstage/threejs'
import type { ThreejsDevtools } from '@unseenco/backstage/threejs/extension'
import {
  AmbientLight,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  TorusKnotGeometry,
  WebGLRenderer,
} from 'three'

const renderer = new WebGLRenderer({ antialias: true })
renderer.setSize(innerWidth, innerHeight)
document.body.style.margin = '0'
document.body.replaceChildren(renderer.domElement)

const scene = new Scene()
const camera = new PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100)
camera.position.z = 6

const knot = new Mesh(
  new TorusKnotGeometry(1, 0.35, 128, 32),
  new MeshStandardMaterial({ color: '#ff7a3d' }),
)
knot.name = 'Torus knot'
const light = new DirectionalLight('#ffffff', 3)
light.position.set(3, 4, 5)
scene.add(knot, light, new AmbientLight('#ffffff', 0.5))

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

// Studio, in development only.
let devtools: ThreejsDevtools | undefined

if (import.meta.env.DEV) {
  const [{ default: studio }, { buildExtension }] = await Promise.all([
    import('@unseenco/backstage/studio'),
    import('@unseenco/backstage/threejs/extension'),
  ])
  studio.initialize()
  devtools = buildExtension({ renderer, studio, scenes: [{ scene, camera }] })
  studio.extend(devtools.extension)
}

// Make the mesh editable.
const project = getProject('Three scene')
const sheet = project.sheet('Main')
autoAddObject(knot, sheet)

// Visitors see the animation on a loop. You drive it from Studio.
if (!import.meta.env.DEV) {
  project.ready.then(() => sheet.sequence.play({ iterationCount: Infinity }))
}

renderer.setAnimationLoop(() => {
  if (devtools) {
    devtools.update()
    devtools.render((view) => renderer.render(scene, view))
  } else {
    renderer.render(scene, camera)
  }
})
```

`autoAddObject` registers the mesh with its transform and material, using
`mesh.name` as its name in Studio. `devtools.render()` draws with your camera,
or with the orbit camera when you switch to orbit mode. Studio loads before
`getProject()`, so the project doesn't warn that it has no saved state yet.

## Add your first keyframes

Run `npm run dev` and open the page. Then in Studio:

1. Select **Torus knot** in the outline.
2. In the Details pane, open **transform**, then **rotation**. Right-click `y` →
   **Sequence**.
3. With the playhead at the start, click the diamond beside `y` to add a
   keyframe.
4. Click `4s` on the sequencer's ruler, then set `y` to `360`.
5. Press `Space` to play.

See the [Sequencer](../studio/sequencer.md) and
[3D viewport](../studio/viewport.md) for what else you can do.

## Publish

Publishing writes your edits into a JSON file in the project. Add
`backstage.config.json` in the project's root:

```json
{ "projects": { "Three scene": "src/backstage/scene.json" } }
```

Add the dev server in a new `vite.config.ts`:

```ts
import { backstageDevServer } from '@unseenco/backstage/dev-server/vite'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [backstageDevServer()] })
```

Restart `npm run dev` and press **Publish** in Studio's toolbar. It creates
`src/backstage/scene.json`. More in [Saving and shipping](../ship/saving.md).

## Ship

Load the file when you create the project, in `src/main.ts`:

```ts
import state from './backstage/scene.json'

const project = getProject('Three scene', { state })
```

Run `npm run build`. The build doesn't run Studio, and plays the sequence on a
loop. `npm run preview` shows it.

## Next

- [Three.js reference](../integrations/three-js.md): lights, whole models,
  materials, cameras.
- [Camera paths](../studio/camera-paths.md)

<DemoLink name="threejs-scenes">
  Three scenes with cameras, instancing, shared materials and shaders.
</DemoLink>
