import type {IPane, PaneClassDefinition} from '@unseenco/backstage/studio'
import {Matrix4} from 'three'
import type {Camera, Scene} from 'three'
import {setupCameraDrag} from './cameraDrag'
import type {CameraDragMode} from './cameraDrag'
import {editablePartsOf, startCameraEdit} from './cameraEdit'
import {aimViewIcon, cameraViewIcon, moveViewIcon, pageShapeIcon} from './icons'
import {getRegistryVersion} from './objectRegistry'
import type {StudioLike} from './persistence'
import {createDom} from './sceneInspectorDom'
import type {NamedCamera} from './sceneCameras'
import type {ThreejsRenderer} from './types'

export const CAMERA_VIEW_PANE_CLASS = 'threejs-camera-view'

/** At most 30 a second: it is a preview, and each frame is another render. */
const FRAME_INTERVAL_MS = 1000 / 30
/** Timers and display refreshes are never exactly on time. */
const EARLY_MS = 4
const NOTHING_DRAWN_MS = 1500
/** A picture smaller than this shows nothing, so it isn't drawn. */
const MIN_SIDE = 24

/** What the pane remembers when it's closed, docked or hot reloaded. */
export type CameraViewState = {
  /** The name of a camera, or '' for the active one. */
  camera: string
  /** What dragging in the picture does to the camera. */
  drag: CameraDragMode
  /**
   * `pane`: the picture is as if the page's canvas had the pane's shape.
   * `page`: it has the shape the canvas has now.
   */
  shape?: 'pane' | 'page'
}

export type CameraViewDeps = {
  studio: StudioLike
  renderer: ThreejsRenderer
  getScene: () => Scene
  /** The cameras of the active scene. */
  getCameras: () => NamedCamera[]
  getActiveCamera: () => Camera
  /**
   * Whether the page itself shows a scene camera. Then the pane copies what is
   * drawn, instead of drawing it again.
   */
  isSceneView: () => boolean
  /** Calls `draw` with the scene as visitors see it: without helpers and view modes. */
  asVisitorsSeeIt: (draw: () => void) => void
}

export type CameraViewPane = {
  definition: PaneClassDefinition<CameraViewState>
  /**
   * Call once per frame, before rendering. Draws the scene itself for apps that
   * don't draw the page through `render()`.
   */
  update(): void
  /**
   * Draws a frame of the page with `draw`, and the pane's before it when it
   * needs one. `drawAs` draws the same frame with a scene camera.
   */
  render<T>(draw: () => T, drawAs: (camera: Camera) => void): T
  /** Inside a frame for the pane. */
  isDrawing(): boolean
  dispose(): void
}

/** What both renderers have that isn't in every version's types. */
type RendererLike = {
  domElement: HTMLCanvasElement
  autoClear?: boolean
  clear?(): void
  render(scene: Scene, camera: Camera): void
  getRenderTarget?(): unknown
  setRenderTarget?(target: unknown): void
  /** `WebGPURenderer` only. */
  _initialized?: boolean
  _nodes?: {nodeFrame?: {frameId?: number}} | null
}

/**
 * Lets `WebGPURenderer` draw another picture in the same frame of the browser.
 * TSL's `pass()` and other nodes work once per frame, and would show the page
 * what they drew for the pane.
 */
function startNextNodeFrame({_nodes}: RendererLike) {
  const nodeFrame = _nodes?.nodeFrame
  if (typeof nodeFrame?.frameId === 'number') nodeFrame.frameId++
}

const TOOL_HINTS = {
  move: 'Drag the picture to move the camera, scroll to go nearer (Shift to aim)',
  aim: 'Drag the picture to turn the camera, scroll to go nearer (Shift to move)',
}

/** A thinner sliver of a pane shows a sliver of this shape. */
const MAX_ASPECT = 4

type Size = {width: number; height: number}

/** How the pane makes one frame. */
type Framing = {
  /** The size of the picture in the pane. */
  size: Size
  /** How much smaller to draw what the camera sees. 1 for the page's frame. */
  zoom: number
  /** The part of the page's canvas that goes in the picture, in its pixels. */
  crop: {x: number; y: number; width: number; height: number}
}

/**
 * What to take from a canvas of `canvas` pixels to show what it would if it
 * had `aspect`. As when a site's canvas is resized, the camera sees as much from
 * top to bottom, and more or less at the sides. So a narrower picture is the
 * middle of the canvas, and a wider one is the middle band of a frame drawn
 * zoomed out. The renderer keeps its size, and nothing is stretched.
 */
export function cropToAspect(
  canvas: Size,
  aspect: number,
): Pick<Framing, 'zoom' | 'crop'> {
  const {width, height} = canvas
  const share = (aspect * height) / width
  // A pixel of rounding isn't worth another render
  if (share <= 1.005) {
    const cropped = Math.min(width, width * share)
    return {
      zoom: 1,
      crop: {x: (width - cropped) / 2, y: 0, width: cropped, height},
    }
  }
  const cropped = height / share
  return {
    zoom: 1 / share,
    crop: {x: 0, y: (height - cropped) / 2, width, height: cropped},
  }
}

/**
 * Calls `draw` with everything the camera sees scaled about the middle of the
 * canvas, and puts its projection back. Not `camera.zoom`, which scales about
 * the middle of the lens: that is elsewhere for a camera with a view offset.
 */
function drawZoomed(camera: Camera, zoom: number, draw: () => void) {
  if (zoom === 1) return draw()
  const projected = camera as Camera & {updateProjectionMatrix?(): void}
  const {projectionMatrix, projectionMatrixInverse} = camera
  // Copied, not computed again: an app may have written its own
  const before = projectionMatrix.clone()
  const inverseBefore = projectionMatrixInverse.clone()

  const scale = new Matrix4().makeScale(zoom, zoom, 1)
  const apply = () => {
    projectionMatrix.premultiply(scale)
    projectionMatrixInverse.copy(projectionMatrix).invert()
  }
  // Effects that jitter the camera, and WebGPURenderer, compute it again
  const update = projected.updateProjectionMatrix
  const isOwn = Object.prototype.hasOwnProperty.call(
    projected,
    'updateProjectionMatrix',
  )
  try {
    if (update) {
      projected.updateProjectionMatrix = () => {
        update.call(projected)
        apply()
      }
    }
    apply()
    draw()
  } finally {
    if (isOwn) projected.updateProjectionMatrix = update
    else delete projected.updateProjectionMatrix
    projectionMatrix.copy(before)
    projectionMatrixInverse.copy(inverseBefore)
  }
}

type Instance = {
  /** Brings its controls up to date, and gives the camera to show. */
  takeCamera(): Camera
  /** False while it is too small to show anything. */
  isShown(): boolean
  /** Undefined while the page's canvas has no size. */
  frame(source: HTMLCanvasElement): Framing | undefined
  copy(source: HTMLCanvasElement, framing: Framing): void
  unmount(): void
}

const STYLE = `
.bs3-view{position:absolute;inset:0;overflow:hidden;display:flex;flex-direction:column;font-family:var(--studio-font);font-size:var(--studio-fs);line-height:var(--studio-lh);color:var(--studio-text)}
.bs3-view [hidden]{display:none!important}
.bs3-view-bar{flex:none;display:flex;flex-wrap:wrap;gap:4px;padding:8px 8px 0}
.bs3-view-bar .bs-button{padding:0 9px 0 7px}
.bs3-view-bar .bs-button svg{width:14px;height:14px;display:block}
.bs3-view-bar .bs-input{flex:0 1 160px;margin-left:auto}
.bs3-view-stage{position:relative;flex:1 1 0;min-height:0;margin:8px;overflow:hidden}
.bs3-view-stage>canvas{position:absolute;inset:0;margin:auto;display:block;border-radius:var(--studio-r-sm)}
.bs3-view-stage>canvas[data-drag]{cursor:grab;touch-action:none}
.bs3-view-stage>canvas[data-drag]:active{cursor:grabbing}
.bs3-view-empty{position:absolute;inset:0;display:grid;place-items:center;padding:12px;text-align:center;color:var(--studio-text-3)}
`

/** The size of something with `aspect` that just fits in the box. */
export function fitInside(
  aspect: number,
  box: {width: number; height: number},
): {width: number; height: number} {
  const width = Math.min(box.width, box.height * aspect)
  return {width, height: width / aspect}
}

function createInstance(
  deps: CameraViewDeps,
  node: HTMLElement,
  pane: IPane<CameraViewState>,
): Instance {
  const {el, icon} = createDom(node.ownerDocument)
  const root = el('div', 'bs3-view')

  const bar = el('div', 'bs3-view-bar')
  const tools = (
    [
      ['move', 'Move', moveViewIcon],
      ['aim', 'Aim', aimViewIcon],
    ] as const
  ).map(([mode, label, svg]) => {
    const button = el('button', 'bs-button')
    button.type = 'button'
    button.append(icon(svg), label)
    button.addEventListener('click', () => {
      pane.setState({drag: pane.state.drag === mode ? 'off' : mode})
      syncTools()
    })
    bar.append(button)
    return {mode, button}
  })

  const pageShape = el('button', 'bs-button')
  pageShape.type = 'button'
  pageShape.append(icon(pageShapeIcon), 'Page shape')
  pageShape.title =
    'Show the shape of the page’s canvas, not what it would show at the shape of this pane'
  const syncShape = () => {
    pageShape.setAttribute('aria-pressed', String(pane.state.shape === 'page'))
  }
  pageShape.addEventListener('click', () => {
    pane.setState({shape: pane.state.shape === 'page' ? 'pane' : 'page'})
    syncShape()
  })
  syncShape()
  bar.append(pageShape)

  const select = el('select', 'bs-input')
  select.setAttribute('aria-label', 'Camera')
  select.addEventListener('change', () => pane.setState({camera: select.value}))
  bar.append(select)

  const stage = el('div', 'bs3-view-stage')
  const canvas = el('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'What the camera sees')
  const empty = el(
    'div',
    'bs3-view-empty',
    'Nothing to show yet. The page has to call devtools.update() each frame.',
  )
  empty.hidden = true
  stage.append(canvas, empty)
  root.append(el('style', undefined, STYLE), bar, stage)
  node.append(root)

  const context = canvas.getContext('2d')
  const emptyTimer = setTimeout(() => {
    empty.hidden = false
  }, NOTHING_DRAWN_MS)

  // Not in Studio's scaled pixels, and without a layout on every frame
  let box = {width: stage.offsetWidth, height: stage.offsetHeight}
  const observer =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(() => {
          box = {width: stage.offsetWidth, height: stage.offsetHeight}
        })
  observer?.observe(stage)

  let shownCameras = ''
  const takeCamera = () => {
    const cameras = deps.getCameras()
    const names = cameras.map(({name}) => name)
    const {camera} = pane.state
    const chosen = names.includes(camera) ? camera : ''
    const key = JSON.stringify([names, chosen])
    if (key !== shownCameras) {
      shownCameras = key
      select.hidden = names.length < 2
      select.replaceChildren(
        ...['', ...names].map((name) => {
          const option = el('option', undefined, name || 'Active camera')
          option.value = name
          return option
        }),
      )
      select.value = chosen
    }
    shown =
      cameras.find(({name}) => name === chosen)?.camera ??
      deps.getActiveCamera()
    syncTools()
    return shown
  }

  let shown = deps.getActiveCamera()
  let editable = editablePartsOf(shown)
  let editableOf: {camera: Camera; version: number} | undefined
  const getMode = (): CameraDragMode => {
    const {drag = 'off'} = pane.state
    return drag !== 'off' && editable[drag] ? drag : 'off'
  }
  let shownTools = ''
  const syncTools = () => {
    const version = getRegistryVersion()
    if (editableOf?.camera !== shown || editableOf.version !== version) {
      editableOf = {camera: shown, version}
      editable = editablePartsOf(shown)
    }
    const mode = getMode()
    const key = JSON.stringify([mode, editable])
    if (key === shownTools) return
    shownTools = key
    canvas.toggleAttribute('data-drag', mode !== 'off')
    for (const tool of tools) {
      const isEditable = editable[tool.mode]
      tool.button.disabled = !isEditable
      tool.button.setAttribute('aria-pressed', String(mode === tool.mode))
      tool.button.title = isEditable
        ? TOOL_HINTS[tool.mode]
        : `Backstage doesn't have this camera's ${tool.mode === 'move' ? 'position' : 'rotation'}. Add the camera with autoAddCamera().`
    }
  }
  syncTools()

  /** The picture's width, as a share of what the camera sees at its height. */
  let widthShare = 1

  const cameraDrag = setupCameraDrag({
    element: canvas,
    picture: canvas,
    getWidthShare: () => widthShare,
    getScene: deps.getScene,
    getCamera: () => shown,
    getMode,
    startEdit: (camera) => startCameraEdit(camera, deps.studio),
  })

  return {
    takeCamera,
    isShown: () => box.width >= MIN_SIDE && box.height >= MIN_SIDE,
    frame(source) {
      if (!source.width || !source.height) return undefined
      const sourceAspect = source.width / source.height
      const paneAspect = Math.min(
        MAX_ASPECT,
        Math.max(1 / MAX_ASPECT, box.width / box.height),
      )
      const aspect = pane.state.shape === 'page' ? sourceAspect : paneAspect
      widthShare = aspect / sourceAspect
      return {size: fitInside(aspect, box), ...cropToAspect(source, aspect)}
    },
    copy(source, {size, crop}) {
      if (!context) return
      clearTimeout(emptyTimer)
      empty.hidden = true
      const pixelRatio = Math.min(
        node.ownerDocument.defaultView?.devicePixelRatio ?? 1,
        crop.width / size.width,
      )
      const width = Math.max(1, Math.round(size.width * pixelRatio))
      const height = Math.max(1, Math.round(size.height * pixelRatio))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      } else {
        context.clearRect(0, 0, width, height)
      }
      canvas.style.width = `${size.width}px`
      canvas.style.height = `${size.height}px`
      // It is often a lot smaller, which looks jagged otherwise
      context.imageSmoothingQuality = 'high'
      context.drawImage(
        source,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        width,
        height,
      )
    },
    unmount() {
      clearTimeout(emptyTimer)
      cameraDrag.dispose()
      observer?.disconnect()
      root.remove()
    },
  }
}

/**
 * A pane with what a scene camera sees, while the page shows the orbit camera or
 * another one. It costs nothing while it's closed.
 *
 * It has the page draw a frame with the scene camera first, and copies the
 * canvas. So the picture has the page's own post-processing, and it works the
 * same with WebGL and WebGPU.
 */
export function createCameraViewPane(deps: CameraViewDeps): CameraViewPane {
  const renderer = deps.renderer as unknown as RendererLike
  let mounted: {paneId: string; instance: Instance} | undefined
  let disposed = false
  let lastFrame = -Infinity
  let drawing = false
  /** Whether the page drew its canvas through `render()` in the last frame. */
  let pageDraws = false

  const unmount = () => {
    mounted?.instance.unmount()
    mounted = undefined
  }

  /** What to show and how, when it's time for another frame. */
  const takeFrame = (): {camera: Camera; framing: Framing} | undefined => {
    if (!mounted) return undefined
    const now = performance.now()
    if (now - lastFrame < FRAME_INTERVAL_MS - EARLY_MS) return undefined
    lastFrame = now
    const camera = mounted.instance.takeCamera()
    if (!mounted.instance.isShown()) return undefined
    const framing = mounted.instance.frame(renderer.domElement)
    return framing && {camera, framing}
  }

  const copy = (framing: Framing) =>
    mounted?.instance.copy(renderer.domElement, framing)

  const drawFrame = (
    {camera, framing}: {camera: Camera; framing: Framing},
    draw: () => void,
  ) => {
    drawing = true
    try {
      drawZoomed(camera, framing.zoom, () => deps.asVisitorsSeeIt(draw))
      copy(framing)
    } finally {
      startNextNodeFrame(renderer)
      drawing = false
    }
  }

  const drawScene = (camera: Camera) => {
    if (renderer._initialized === false) return
    const target = renderer.getRenderTarget?.() ?? null
    renderer.setRenderTarget?.(null)
    if (renderer.autoClear === false) renderer.clear?.()
    renderer.render(deps.getScene(), camera)
    renderer.setRenderTarget?.(target)
  }

  return {
    definition: {
      class: CAMERA_VIEW_PANE_CLASS,
      title: 'Camera view',
      icon: cameraViewIcon,
      defaultSize: {width: 360, height: 250},
      defaultPosition: 'right',
      defaultState: {camera: '', drag: 'off', shape: 'pane'},
      mount({paneId, node, pane}) {
        if (disposed) return
        unmount()
        lastFrame = -Infinity
        mounted = {paneId, instance: createInstance(deps, node, pane)}
        return () => {
          if (mounted?.paneId === paneId) unmount()
        }
      },
    },
    update() {
      const drawsItself = !pageDraws
      pageDraws = false
      if (!mounted || !drawsItself) return
      const frame = takeFrame()
      if (frame) drawFrame(frame, () => drawScene(frame.camera))
    },
    render(draw, drawAs) {
      // A pass of an effect composer, which isn't a picture of its own
      const isPass = !!renderer.getRenderTarget?.()
      if (drawing || isPass) return draw()
      pageDraws = true
      if (!mounted) return draw()
      const frame = takeFrame()
      if (!frame) return draw()
      const {camera, framing} = frame
      const isOnPage = deps.isSceneView() && camera === deps.getActiveCamera()
      if (isOnPage && framing.zoom === 1) {
        const result = draw()
        copy(framing)
        return result
      }
      drawFrame(frame, () => drawAs(camera))
      return draw()
    },
    isDrawing: () => drawing,
    dispose() {
      disposed = true
      unmount()
    },
  }
}
