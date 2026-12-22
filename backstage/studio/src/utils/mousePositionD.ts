import {prism} from '@unseenco/backstage/dataverse'

/**
 * Where the pointer last was, and what was under it. The path is copied while
 * the event is dispatching: `composedPath()` of a finished event is empty, and
 * this prism is read after dispatch.
 */
export type PointerSnapshot = {
  clientX: number
  clientY: number
  path: EventTarget[]
}

/**
 * A prism that holds the current pointer position. Uses pointermove: drags cancel pointerdown, which suppresses compat mousemove events and would freeze the position.
 */
const mousePositionD = prism((): PointerSnapshot | null => {
  const [pos, setPos] = prism.state<PointerSnapshot | null>('pos', null)
  prism.effect(
    'setupListeners',
    () => {
      const handleMouseMove = (e: PointerEvent) => {
        setPos({
          clientX: e.clientX,
          clientY: e.clientY,
          path: e.composedPath(),
        })
      }
      document.addEventListener('pointermove', handleMouseMove)
      return () => {
        document.removeEventListener('pointermove', handleMouseMove)
      }
    },
    [],
  )
  return pos
})

export default mousePositionD
