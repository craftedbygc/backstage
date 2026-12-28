---
title: Add it to a React Three Fiber project
order: 5
---

# Add it to a React Three Fiber project

Start with an empty React project and end with an object you animated in Studio,
saved to a file and ready to ship. The
[React Three Fiber reference](../integrations/react-three-fiber.md) has every
hook and prop.

## Create the project

```bash
npm create vite@latest my-scene -- --template react-ts
cd my-scene
npm install @unseenco/backstage three @react-three/fiber
npm install -D @types/three
```

## Build the scene

Replace `src/App.tsx` with:

```tsx
import { getProject } from '@unseenco/backstage'
import { BackstageDevtools, useAutoAdd } from '@unseenco/backstage/threejs/r3f'
import { Canvas } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { Mesh } from 'three'

const project = getProject('R3F scene')
const sheet = project.sheet('Main')

function Knot() {
  const ref = useRef<Mesh>(null)
  useAutoAdd(ref, sheet, { objectKey: 'Torus knot' })
  return (
    <mesh ref={ref}>
      <torusKnotGeometry args={[1, 0.35, 128, 32]} />
      <meshStandardMaterial color="#ff7a3d" />
    </mesh>
  )
}

export default function App() {
  // Visitors see the animation on a loop. You drive it from Studio.
  useEffect(() => {
    if (import.meta.env.DEV) return
    project.ready.then(() => sheet.sequence.play({ iterationCount: Infinity }))
  }, [])

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas camera={{ position: [0, 0, 6] }}>
        {import.meta.env.DEV && <BackstageDevtools />}
        <ambientLight intensity={0.5} />
        <directionalLight position={[3, 4, 5]} intensity={3} />
        <Knot />
      </Canvas>
    </div>
  )
}
```

`useAutoAdd` registers the mesh while the component is mounted.
`<BackstageDevtools />` loads Studio and the Three.js tools, and your rendering
needs no changes.

The first time you open the page, the console may say that `config.state` is
empty: Studio took over a second to load. Ignore it until you ship.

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

## Publish and ship

Add `backstage.config.json` in the project's root:

```json
{ "projects": { "R3F scene": "src/backstage/scene.json" } }
```

Add the dev server to the plugins in `vite.config.ts`:

```ts
import { backstageDevServer } from '@unseenco/backstage/dev-server/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [react(), backstageDevServer()] })
```

Restart `npm run dev` and press **Publish** in Studio's toolbar. Then load the
file it wrote, in `App.tsx`:

```ts
import state from './backstage/scene.json'

const project = getProject('R3F scene', { state })
```

`npm run build` makes a build that doesn't run Studio. More in
[Saving and shipping](../ship/saving.md).

## Next

- [React Three Fiber reference](../integrations/react-three-fiber.md)
- [React hooks](../integrations/react.md): read values in your components.

<DemoLink name="react-three-fiber">
  A finished scene: hooks register its objects, and one component adds the devtools.
</DemoLink>
