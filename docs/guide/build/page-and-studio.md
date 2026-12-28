---
title: Fitting your page to Studio
order: 14
---

# Fitting your page to Studio

Studio runs on your page. It can shrink it, cover it with a phone-sized copy, or
move to a second window. Most pages need no code for this. A full-window canvas,
a render loop and side effects such as analytics might.

## Fitting your canvas to docked mode

Studio opens **docked**: it shrinks `<body>` into the space between its panes. A
canvas that is `position: fixed`, `100vw` / `100vh`, or sized from
`window.innerWidth` still covers the whole window, so the panes sit on top of
it.

`studio.ui.fitDockedCanvas()` fixes that for any canvas: WebGL, 2D, OGL, Pixi.
While docked it fits the canvas's layout to the docked area and fires a window
`resize` so your own sizing code runs again. Then it calls `onResize` with the
canvas's CSS size. It never changes `canvas.width` or `canvas.height`: that is
your job in `onResize`. It does nothing until Studio docks, and you can fit
several canvases at once.

```ts
import studio from '@unseenco/backstage/studio'

const stop = studio.ui.fitDockedCanvas(canvas, {
  overlay: uiLayer, // optional: an element over the canvas that gets events
  onResize({ width, height }) {
    const dpr = window.devicePixelRatio
    canvas.width = width * dpr
    canvas.height = height * dpr
    draw()
  },
})

// later: stop() removes everything it added
```

The [Three.js extension](../integrations/three-js-rendering.md#docked-mode) does
this for you.

To lay something else out yourself, `studio.ui.isDocked` and `dockedViewport`
say where the page is, and `onDockedToggle()` and `onDockedResize()` tell you
when that changes.

## Pausing the page behind the preview

During the
[phone and tablet preview](../studio/page-sizes.md#phone-and-tablet-preview),
your page runs twice: in a frame, and in the window underneath. Studio pauses
`<video>` and `<audio>` in the one underneath, but only your code can stop its
rendering. Skip drawing while `studio.ui.isPageCovered` is true, and keep
updating the rest, so that values stay in step:

```ts
function loop() {
  requestAnimationFrame(loop)
  update()
  if (studio.ui.isPageCovered) return
  renderer.render(scene, camera)
}
```

`studio.ui.onPageCoveredToggle(listener)` tells you when it changes, for sound
you play with Web Audio, say. `<BackstageDevtools />` in
[React Three Fiber](../integrations/react-three-fiber.md) stops drawing for you.

## Inside the preview

In the framed copy, `isPreviewWindow()` returns `true`. Studio shows no UI there
and saves nothing. Use it to leave out what should happen once per visit:

```ts
import { isPreviewWindow } from '@unseenco/backstage'

if (!isPreviewWindow()) startAnalytics()
```

## The remote editor window

[**Open in remote mode**](../studio/settings-and-layout.md#remote-editor-window)
opens your page a second time, in a window with Studio in it, and hides Studio
in the first. Values, the playhead, selection and scroll stay in sync. Two
functions tell the windows apart:

| Where the code runs     | `isRemoteEditorWindow()` | `isRemoteEditorOpen()` |
| ----------------------- | ------------------------ | ---------------------- |
| the editor window       | `true`                   | `false`                |
| the page that opened it | `false`                  | `true`                 |
| any other time          | `false`                  | `false`                |

- **In the editor window,** treat the page as a working view: show helpers and
  guides there, and leave out analytics. Effects that aren't Backstage values,
  such as playing a sound, happen only in the window whose code runs them. For
  Details buttons, see
  [`runInPage`](../extend/details-buttons.md#remote-editor-window).
- **In the page,** treat it as the clean view: hide your own editing overlays
  while the editor is open.

```ts
import { isRemoteEditorWindow } from '@unseenco/backstage'
import { onRemoteEditorOpenChange } from '@unseenco/backstage/studio'

helpers.hidden = !isRemoteEditorWindow()

// called at once, then when the editor window opens or closes
const stop = onRemoteEditorOpenChange((isOpen) => {
  overlay.hidden = isOpen
})
```

`isRemoteEditorOpen()` and `onRemoteEditorOpenChange()` come from
`@unseenco/backstage/studio`, so keep them in code that only loads with Studio.

## API

[`isPreviewWindow`, `isRemoteEditorWindow`](/api/backstage-core),
[`isRemoteEditorOpen`, `onRemoteEditorOpenChange`, `IStudioUI`](/api/backstage-studio)
