# With React Three Fiber

`@unseenco/backstage/threejs/r3f` connects Backstage to [React Three Fiber](https://r3f.docs.pmnd.rs) 8 or later.

## Set up

1. Install:

```bash
yarn add @unseenco/backstage three @react-three/fiber react react-dom
```

2. Register the objects you want to edit, and add the devtools in development:

```tsx
import {useRef} from 'react'
import {Canvas} from '@react-three/fiber'
import type {Mesh} from 'three'
import {getProject} from '@unseenco/backstage'
import {BackstageDevtools, useAutoAdd} from '@unseenco/backstage/threejs/r3f'

const sheet = getProject('R3F scene').sheet('Main')

function Box() {
  const ref = useRef<Mesh>(null)
  useAutoAdd(ref, sheet, {objectKey: 'Box'})
  return (
    <mesh ref={ref}>
      <boxGeometry />
      <meshStandardMaterial />
    </mesh>
  )
}

export function App() {
  return (
    <Canvas>
      {import.meta.env.DEV && <BackstageDevtools />}
      <Box />
    </Canvas>
  )
}
```

For a loaded model, register everything at once with `useAutoAddObjects(gltf.scene, sheet, {namespace: 'Car / '})`.

3. Export the project state and pass `{state}` to `getProject` for production, as in the [THREE.js guide](./with-three-js.md).

All the props and options are in the [Three.js extension guide](../extensions/threejs.md#react-three-fiber).

## Coming from `@theatre/r3f`

There is no `editable` component (`<e.mesh theatreKey="Box">`). Use a normal `<mesh>` with a ref and `useAutoAdd`. `<SheetProvider>` isn't needed either: pass the sheet to the hook, or put it in a context of your own. React bindings that don't depend on three.js, such as `useVal`, are in `@unseenco/backstage/react`.

## Next steps

- [Three.js extension](../extensions/threejs.md)
- [With THREE.js](./with-three-js.md) — core concepts without React
