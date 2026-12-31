import {Raycaster, Vector2} from 'three'
import type {Camera, Scene} from 'three'
import type {CameraEdit} from './cameraEdit'
import {isUnderHelperObject} from './debugObjects'
import {isVisibleInHierarchy, worldUnitsPerPixel} from './picking'

/** What dragging in a camera's own view does to it. */
export type CameraDragMode = 'off' | 'move' | 'aim'

export type CameraDragConfig = {
  /** Gets the pointer events. */
  element: HTMLElement
  /** Shows what the camera sees. */
  picture: HTMLElement
  getScene: () => Scene
  /**
   * The picture's width as a share of what the camera's projection covers at
   * the same height. 1 unless the picture has another shape than the camera.
   */
  getWidthShare?: () => number
  getCamera: () => Camera
  getMode: () => CameraDragMode
  startEdit: (camera: Camera) => CameraEdit | undefined
}

/** A wheel has no end, so its edit ends when it has been still for this long. */
const WHEEL_END_MS = 350
/** How far a step of the wheel goes, as a share of the distance to the scene. */
const WHEEL_STEP = 0.0008

/**
 * Moving or turning a camera in the picture of what it sees. The scene is held
 * by the pointer. The wheel goes nearer, and Shift swaps moving and turning.
 */
export function setupCameraDrag(config: CameraDragConfig): {
  dispose(): void
} {
  const {element, picture, getScene, getCamera, getMode, startEdit} = config
  let endDrag: ((commit: boolean) => void) | undefined
  let wheel:
    {move: (amount: number) => void; end: () => void; timer: number} | undefined

  /** How far away what is under the pointer is. */
  const depthAt = (
    {clientX, clientY}: MouseEvent,
    rect: DOMRect,
    edit: CameraEdit,
  ): number => {
    const camera = getCamera()
    const raycaster = new Raycaster()
    raycaster.setFromCamera(
      new Vector2(
        (((clientX - rect.left) / rect.width) * 2 - 1) *
          (config.getWidthShare?.() ?? 1),
        1 - ((clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    )
    raycaster.layers.mask = camera.layers.mask
    const hit = raycaster
      .intersectObjects(getScene().children, true)
      .find(
        ({object}) =>
          isVisibleInHierarchy(object) && !isUnderHelperObject(object),
      )
    return hit?.distance ?? edit.usualDepth
  }

  const onPointerDown = (event: PointerEvent) => {
    const mode = getMode()
    if (event.button !== 0 || endDrag || mode === 'off') return
    endWheel()
    const camera = getCamera()
    const edit = startEdit(camera)
    if (!edit) return
    event.stopImmediatePropagation()
    event.preventDefault()

    const isMove = (mode === 'move') !== event.shiftKey
    const rect = picture.getBoundingClientRect()
    // At a depth of 1 this is also the tangent of the angle
    const depth = isMove ? depthAt(event, rect, edit) : 1
    const perPixel = worldUnitsPerPixel(camera, depth, rect.height)

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return
      e.stopImmediatePropagation()
      const dx = (e.clientX - event.clientX) * perPixel
      const dy = (e.clientY - event.clientY) * perPixel
      if (isMove) edit.moveBy(-dx, dy, 0)
      else edit.aimBy(-Math.atan(dx), Math.atan(dy))
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return
      e.stopImmediatePropagation()
      endDrag?.(e.type === 'pointerup')
    }
    element.setPointerCapture?.(event.pointerId)
    element.addEventListener('pointermove', onMove, true)
    element.addEventListener('pointerup', onUp, true)
    element.addEventListener('pointercancel', onUp, true)
    endDrag = (commit) => {
      endDrag = undefined
      element.removeEventListener('pointermove', onMove, true)
      element.removeEventListener('pointerup', onUp, true)
      element.removeEventListener('pointercancel', onUp, true)
      if (element.hasPointerCapture?.(event.pointerId)) {
        element.releasePointerCapture(event.pointerId)
      }
      edit.end(commit)
    }
  }

  const endWheel = () => wheel?.end()

  const onWheel = (event: WheelEvent) => {
    if (getMode() === 'off' || endDrag) return
    if (!wheel) {
      const edit = startEdit(getCamera())
      if (!edit) return
      const depth = depthAt(event, picture.getBoundingClientRect(), edit)
      let total = 0
      const current = {
        move(amount: number) {
          total += amount
          edit.moveBy(0, 0, total * depth * WHEEL_STEP)
        },
        end() {
          window.clearTimeout(current.timer)
          wheel = undefined
          edit.end(true)
        },
        timer: 0,
      }
      wheel = current
    }
    // Not for the page, which would scroll
    event.preventDefault()
    event.stopImmediatePropagation()
    // Lines and pages count as many px
    const unit = event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 16 : 400
    wheel.move(event.deltaY * unit)
    window.clearTimeout(wheel.timer)
    wheel.timer = window.setTimeout(endWheel, WHEEL_END_MS)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !endDrag) return
    event.preventDefault()
    event.stopImmediatePropagation()
    endDrag(false)
  }

  element.addEventListener('pointerdown', onPointerDown, true)
  element.addEventListener('wheel', onWheel, {capture: true, passive: false})
  window.addEventListener('keydown', onKeyDown, true)

  return {
    dispose() {
      endDrag?.(false)
      endWheel()
      element.removeEventListener('pointerdown', onPointerDown, true)
      element.removeEventListener('wheel', onWheel, {capture: true})
      window.removeEventListener('keydown', onKeyDown, true)
    },
  }
}
