import type {PageSize} from '@unseenco/backstage-shared/devServerProtocol'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {usePaneDragActive} from '@unseenco/backstage/studio/utils/paneDragActive'
import React, {useMemo, useRef, useState} from 'react'
import {clampSide} from './previewDevices'
import styles from './ResizeHandles.module.css'

type Edge = 'right' | 'bottom' | 'corner'

const cursors: Record<Edge, string> = {
  right: 'ew-resize',
  bottom: 'ns-resize',
  corner: 'nwse-resize',
}

type HandleProps = {
  size: PageSize
  /** Studio px per px of the page. */
  scale: number
  onStart: () => void
  /** Every size on the way, then the last one again with `done`. */
  onResize: (size: PageSize, done: boolean) => void
  onEnd: () => void
}

const Handle: React.FC<HandleProps & {edge: Edge}> = ({edge, ...props}) => {
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const propsRef = useRef(props)
  propsRef.current = props

  const dragOpts = useMemo(
    (): Parameters<typeof useDrag>[1] => ({
      debugName: 'DevicePreview/ResizeHandles',
      lockCSSCursorTo: cursors[edge],
      onDragStart() {
        const {size: start, scale, onStart} = propsRef.current
        let size = start
        onStart()
        return {
          onDrag(dx, dy) {
            // The preview is centred: its edges move half of what it grows.
            const side = (from: number, delta: number) =>
              clampSide(from + (2 * delta) / scale)
            size = {
              width: edge === 'bottom' ? start.width : side(start.width, dx),
              height: edge === 'right' ? start.height : side(start.height, dy),
            }
            propsRef.current.onResize(size, false)
          },
          onDragEnd(dragHappened) {
            if (dragHappened) propsRef.current.onResize(size, true)
            propsRef.current.onEnd()
          },
        }
      },
    }),
    [edge],
  )
  const [isDragging] = useDrag(node, dragOpts)
  usePaneDragActive(isDragging)

  return (
    <div
      ref={setNode}
      className={styles.handle}
      style={{cursor: cursors[edge]}}
      data-edge={edge}
      data-dragging={isDragging || undefined}
      data-testid={`DevicePreview-Resize-${edge}`}
    />
  )
}

/** Resize the preview by its right and bottom edges, and the corner. */
export const ResizeHandles: React.FC<HandleProps> = (props) => (
  <>
    <Handle edge="right" {...props} />
    <Handle edge="bottom" {...props} />
    <Handle edge="corner" {...props} />
  </>
)
