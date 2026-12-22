import {Vector2} from 'three'
import type {PerspectiveCamera, WebGLRenderer} from 'three'
import type {DemoShell} from './demoShell'

/**
 * Points a camera's frame at the part of the page Studio leaves free, and lets
 * the scene carry on behind the panels. Call it every frame: it does nothing
 * until the free area changes.
 */
export function createSafeAreaCamera(
  shell: DemoShell,
  cameras: PerspectiveCamera[],
) {
  let last = ''
  return () => {
    const {x, y, width, height} = shell.freeArea()
    const {clientWidth, clientHeight} = shell.root
    if (width < 1 || height < 1) return
    const key = [x, y, width, height, clientWidth, clientHeight].join()
    if (key === last) return
    last = key
    for (const camera of cameras) {
      camera.aspect = width / height
      camera.setViewOffset(width, height, -x, -y, clientWidth, clientHeight)
    }
  }
}

/**
 * Like {@link createSafeAreaCamera}, for demos with the Studio extension: it
 * leaves `camera.aspect` alone, because the extension sets it to the canvas's.
 * `minAspect` is the narrowest view the scene is composed for; a narrower page
 * stands back instead of cropping the sides. Call it every frame.
 */
export function frameFreeArea(
  shell: DemoShell,
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  minAspect: number,
) {
  const {x, y, width, height} = shell.freeArea()
  const {clientWidth, clientHeight} = canvas
  if (height < 1 || clientHeight < 1) return
  const fullHeight = Math.min(height, width / minAspect)
  const fullWidth = camera.aspect * fullHeight
  camera.setViewOffset(
    fullWidth,
    fullHeight,
    fullWidth / 2 - (x + width / 2),
    fullHeight / 2 - (y + height / 2),
    clientWidth,
    clientHeight,
  )
}

const size = new Vector2()

/** Sizes the renderer to its canvas. Call it every frame. */
export function fitRenderer(renderer: WebGLRenderer) {
  const {clientWidth, clientHeight} = renderer.domElement
  const ratio = Math.min(devicePixelRatio, 2)
  renderer.getSize(size)
  if (
    size.x === clientWidth &&
    size.y === clientHeight &&
    renderer.getPixelRatio() === ratio
  ) {
    return
  }
  renderer.setPixelRatio(ratio)
  renderer.setSize(clientWidth, clientHeight, false)
}
