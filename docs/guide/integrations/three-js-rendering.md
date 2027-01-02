---
title: 'Three.js rendering and hot reload'
order: 4
---

# Three.js rendering and hot reload

The renderer's own settings, WebGPU, Studio's docked mode, post-processing and
hot reload. Setup is in [Three.js](./three-js.md).

## autoAddRenderer

Registers the renderer's tone mapping and exposure. It works with
`WebGLRenderer` and `WebGPURenderer`:

```ts
import { autoAddRenderer } from '@unseenco/backstage/threejs'

autoAddRenderer(renderer, sheet) // key: 'Renderer'
```

The object has two props, `toneMapping` (a menu) and `toneMappingExposure`. The
menu lists the tone mappings your three.js version has. Options are `objectKey`,
`namespace`, `additionalConfig`, `transient`, `static` and
[`shared`](./three-js.md#the-same-object-in-several-scenes).

## WebGPU

`WebGPURenderer` works with the helpers and the devtools. Await
`renderer.init()` before your first render, as three.js requires:

```ts
import { WebGPURenderer } from 'three/webgpu'

const renderer = new WebGPURenderer({ antialias: true })
await renderer.init()
```

Create the devtools and draw through `devtools.render()` as with WebGL. TSL
uniforms are in
[Materials and uniforms](./three-js-materials.md#tsl-uniforms-webgpu-node-materials).

<DemoLink name="webgpu-and-tsl">
  A scene on <code>WebGPURenderer</code>. It needs a browser with WebGPU.
</DemoLink>

## Docked mode

Studio's docked mode shrinks your page into the space between the panes. The
extension fits the canvas into that space for you: it finds the ancestors of the
canvas that still lay out against the whole window, sizes them to the docked
viewport, resizes the renderer and updates each camera's aspect. Nothing changes
when Studio is floating.

```ts
const devtools = buildExtension({
  renderer,
  studio,
  scenes,
  // Resize anything that has its own buffers, such as post-processing.
  onViewportResize: ({ width, height }) => composer.setSize(width, height),
})
```

- The fitting itself is part of Studio. For a canvas that isn't three.js, call
  [`studio.ui.fitDockedCanvas()`](../build/page-and-studio.md#fitting-your-canvas-to-docked-mode).
- Pass `fitDockedCanvas: false` if your layout already adapts to the docked
  page, and you handle `studio.ui.onDockedResize()` yourself.
- **`controlsElement`**: when HTML sits above the canvas and takes the pointer
  events, pass the element that covers it. Orbit, the gizmo and picking use that
  element instead of the canvas, and it is fitted like the canvas.

## Recipes

### Post-processing

Wrap the composer in `devtools.render()`, and keep its size in step with the
docked viewport:

```ts
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'

const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))

const devtools = buildExtension({
  renderer,
  studio,
  scenes: [{ name: 'Main', scene, camera }],
  onViewportResize: ({ width, height }) => composer.setSize(width, height),
})
studio.extend(devtools.extension)

function render() {
  devtools.update()
  devtools.render(() => composer.render())
  requestAnimationFrame(render)
}
render()
```

In orbit mode your camera looks through the orbit camera while the callback
runs, and is put back afterwards. Passes that hold your camera, including TSL's
`pass()`, need no changes. Render synchronously inside the callback, and keep
anything that has to happen once per frame outside it: the callback runs twice
in some frames while the [Camera view](../studio/viewport.md#camera-view) is
open. In production, call `composer.render()` directly.

### The Camera view pane

[Camera view](../studio/viewport.md#camera-view) draws the page once more with
the scene camera, up to 30 times a second, so `render()` can call its callback
twice in a frame. While the pane is closed, or shows the same camera as the page
and is no wider than it for its height, nothing is drawn twice. It works with
`WebGLRenderer` and `WebGPURenderer`.

The pane never resizes your renderer. For a shape narrower than the canvas it
shows the middle of the frame; for a wider one it draws with the camera's
projection scaled down and shows the middle band. Either way the camera is put
back afterwards.

The pane shows your post-processing if you render inside `devtools.render()`. If
you use `devtools.getCamera()` instead, or a composer in React Three Fiber, it
shows the scene without it.

### Hot reload

When a module that builds the devtools is replaced, dispose the old devtools,
detach what it registered, and extend again with `reconfigure`:

```ts
import { autoAddObjects, detachAutoAdded } from '@unseenco/backstage/threejs'
import type { ThreejsDevtools } from '@unseenco/backstage/threejs/extension'

let devtools: ThreejsDevtools | undefined

function setup() {
  devtools?.dispose()
  detachAutoAdded(scene)
  autoAddObjects(scene, sheet)

  devtools = buildExtension({ renderer, studio, scenes: [{ scene, camera }] })
  studio.extend(devtools.extension, { reconfigure: true })
}

setup()
import.meta.hot?.accept(setup)
```

`dispose()` leaves orbit mode, removes the helpers and listeners, and takes the
docked fit off the canvas. Your saved values stay, and come back when the same
keys are registered again. See [Runtime lifecycle](../build/lifecycle.md).
