// The drag handle between the scene inspector's tree and its details.
import type {Dom} from './sceneInspectorDom'

const MIN_DETAILS = 80
const KEY_STEP = 20

export type DetailsResizer = {
  element: HTMLElement
  dispose(): void
}

export function createDetailsResizer({
  dom: {el},
  container,
  above,
  details,
  height,
  onChange,
}: {
  dom: Dom
  /** Holds `above`, the handle and `details`. */
  container: HTMLElement
  above: HTMLElement
  details: HTMLElement
  /** The saved height in px; null keeps the default share. */
  height: number | null
  /** Called when a resize ends, with null on reset. */
  onChange: (height: number | null) => void
}): DetailsResizer {
  const handle = el('div', 'bs3-resize')
  handle.setAttribute('role', 'separator')
  handle.setAttribute('aria-orientation', 'horizontal')
  handle.setAttribute('aria-label', 'Resize details')
  handle.tabIndex = 0

  let current = height

  const apply = (next: number | null) => {
    current = next
    if (next === null) {
      delete details.dataset.sized
      details.style.removeProperty('--bs3-details-h')
    } else {
      details.dataset.sized = ''
      details.style.setProperty('--bs3-details-h', `${next}px`)
    }
  }
  apply(height)

  /** Leaves the tree some room. No layout (jsdom) means no upper limit. */
  const clamp = (next: number) => {
    const rest =
      container.offsetHeight - above.offsetHeight - details.offsetHeight
    const room = container.offsetHeight - rest - MIN_DETAILS
    const max = container.offsetHeight > 0 ? room : Infinity
    return Math.round(Math.max(MIN_DETAILS, Math.min(next, max)))
  }

  let drag: {y: number; from: number; scale: number} | null = null

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    const from = details.offsetHeight
    // Studio's UI scale is CSS zoom: pointer positions are in screen px.
    const scale = from ? details.getBoundingClientRect().height / from : 1
    drag = {y: event.clientY, from, scale: scale || 1}
    handle.dataset.dragging = ''
    handle.setPointerCapture?.(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!drag) return
    apply(clamp(drag.from + (drag.y - event.clientY) / drag.scale))
  }

  const end = () => {
    if (!drag) return
    drag = null
    delete handle.dataset.dragging
    onChange(current)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const step =
      event.key === 'ArrowUp'
        ? KEY_STEP
        : event.key === 'ArrowDown'
          ? -KEY_STEP
          : 0
    if (!step) return
    event.preventDefault()
    event.stopPropagation()
    apply(clamp(details.offsetHeight + step))
    onChange(current)
  }

  const reset = () => {
    apply(null)
    onChange(null)
  }

  handle.addEventListener('pointerdown', onPointerDown)
  handle.addEventListener('pointermove', onPointerMove)
  handle.addEventListener('pointerup', end)
  handle.addEventListener('lostpointercapture', end)
  handle.addEventListener('keydown', onKeyDown)
  handle.addEventListener('dblclick', reset)

  return {
    element: handle,
    dispose() {
      drag = null
      handle.remove()
    },
  }
}
