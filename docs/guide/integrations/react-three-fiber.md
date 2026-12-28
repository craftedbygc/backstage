---
title: React Three Fiber
order: 5
---

# React Three Fiber

`@unseenco/backstage/threejs/r3f` has a component for the devtools and two hooks
that register objects. It needs `@react-three/fiber` 8 or later. To set up a
project from nothing, see
[Add it to a React Three Fiber project](../start/react-three-fiber.md).

<Demo name="react-three-fiber" panes="outline" />

```tsx
import { getProject } from '@unseenco/backstage'
import { BackstageDevtools, useAutoAdd } from '@unseenco/backstage/threejs/r3f'
import { Canvas } from '@react-three/fiber'
import { useRef } from 'react'
import type { Mesh } from 'three'

const sheet = getProject('R3F scene').sheet('Main')

function Box() {
  const ref = useRef<Mesh>(null)
  useAutoAdd(ref, sheet, { objectKey: 'Box' })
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
      <ambientLight />
      <Box />
    </Canvas>
  )
}
```

The hooks are safe to ship. Keep `<BackstageDevtools />` behind a development
check, so Studio stays out of your production bundle.

## Hooks

| Hook                                     | Registers                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `useAutoAdd(ref, sheet, options)`        | One object or camera, with the options of [`autoAddObject`](./three-js.md#autoaddobject)         |
| `useAutoAddObjects(ref, sheet, options)` | Everything below an object, with the options of [`autoAddObjects`](./three-js.md#autoaddobjects) |

Both take a ref or the object itself, and detach when the component unmounts.

```tsx
import { useGLTF } from '@react-three/drei'
import { useAutoAddObjects } from '@unseenco/backstage/threejs/r3f'

function Car() {
  const { scene } = useGLTF('/car.glb')
  useAutoAddObjects(scene, sheet, { namespace: 'Car / ' })
  return <primitive object={scene} />
}
```

- Options are read when the component mounts, and again when the sheet or
  `objectKey` (for `useAutoAddObjects`, `namespace`) changes.
- Objects added under the root later are not picked up.
- With `<Canvas frameloop="demand">`, a frame is drawn whenever a registered
  value changes. While the devtools are mounted the loop runs all the time.

For materials, uniforms and the renderer, call the
[`autoAdd*` helpers](./three-js.md) from an effect, and detach what they return
with `detachAutoAdded()` in its cleanup.

## BackstageDevtools

Put it inside `<Canvas>`. It loads Studio and the extension, starts Studio if
your app hasn't, and adds the canvas's scene and camera to it. Effect composers
that hold the camera need no changes, and it skips drawing while Studio's
[phone and tablet preview](../studio/page-sizes.md#phone-and-tablet-preview)
covers the page.

It takes the [options of `buildExtension()`](./three-js.md#devtools-options) as
props, except `renderer`, `studio` and `scenes`, plus:

| Prop             | Purpose                                                                             |
| ---------------- | ----------------------------------------------------------------------------------- |
| `name`           | The scene's name in the toolbar. Default: `Scene`.                                  |
| `cameras`        | [More cameras](./three-js-cameras.md#several-cameras-per-scene) for the Camera menu |
| `cameraSwitcher` | From [`autoAddCameraSwitcher()`](./three-js-cameras.md#autoaddcameraswitcher)       |
| `onReady`        | Called with the devtools, once they exist                                           |

## React values

To read a sheet object's values in a component, use the
[React hooks](./react.md). They don't depend on Three.js.
