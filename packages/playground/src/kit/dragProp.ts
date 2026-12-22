import type {ISheetObject} from '@unseenco/backstage'
import type {IStudio} from '@unseenco/backstage/studio'

/**
 * Lets a DOM element move its sheet object: a click selects the object in
 * Studio, a drag scrubs its x and y as one undoable change.
 *
 * `scale` is how much the element's parent is scaled on screen, so the element
 * stays under the pointer.
 */
export function dragToMove(opts: {
  element: HTMLElement
  studio: Pick<IStudio, 'scrub' | 'setSelection'>
  object: ISheetObject<any>
  /** Reads the current position. */
  get: () => {x: number; y: number}
  /** The pointer to an `{x, y}` compound, or to the object's own props. */
  pointer: any
  scale: () => number
}): () => void {
  const {element, studio, object, get, pointer, scale} = opts
  element.style.cursor = 'grab'
  element.style.touchAction = 'none'

  const onPointerDown = (down: PointerEvent) => {
    if (down.button !== 0) return
    down.preventDefault()
    element.setPointerCapture(down.pointerId)
    studio.setSelection([object])

    const start = get()
    const factor = 1 / (scale() || 1)
    let scrub: ReturnType<IStudio['scrub']> | undefined

    const onMove = (move: PointerEvent) => {
      const dx = (move.clientX - down.clientX) * factor
      const dy = (move.clientY - down.clientY) * factor
      if (!scrub && Math.hypot(dx, dy) < 3) return
      scrub ??= studio.scrub()
      element.style.cursor = 'grabbing'
      scrub.capture(({set}) => {
        set(pointer.x, Math.round(start.x + dx))
        set(pointer.y, Math.round(start.y + dy))
      })
    }
    const onEnd = (event: PointerEvent) => {
      element.removeEventListener('pointermove', onMove)
      element.removeEventListener('pointerup', onEnd)
      element.removeEventListener('pointercancel', onEnd)
      element.style.cursor = 'grab'
      if (event.type === 'pointercancel') scrub?.discard()
      else scrub?.commit()
    }
    element.addEventListener('pointermove', onMove)
    element.addEventListener('pointerup', onEnd)
    element.addEventListener('pointercancel', onEnd)
  }

  element.addEventListener('pointerdown', onPointerDown)
  return () => element.removeEventListener('pointerdown', onPointerDown)
}
