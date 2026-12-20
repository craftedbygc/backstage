import {prism} from '@unseenco/backstage/dataverse'

/**
 * A prism that holds the current pointer position. Uses pointermove: drags cancel pointerdown, which suppresses compat mousemove events and would freeze the position.
 */
const mousePositionD = prism(() => {
  const [pos, setPos] = prism.state<PointerEvent | null>('pos', null)
  prism.effect(
    'setupListeners',
    () => {
      const handleMouseMove = (e: PointerEvent) => {
        setPos(e)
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
