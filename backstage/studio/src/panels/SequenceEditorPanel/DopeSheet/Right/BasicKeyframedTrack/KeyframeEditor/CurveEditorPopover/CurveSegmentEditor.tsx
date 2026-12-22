import {getStudioRect} from '@unseenco/backstage/studio/styles/studioScale'
import React, {useLayoutEffect, useState} from 'react'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import clamp from 'lodash-es/clamp'
import type {CubicBezierHandles} from './shared'
import {useFreezableMemo} from './useFreezableMemo'
import styles from './CurveEditorPopover.module.css'
import type {KeyframeConnectionWithAddress} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selections'

type ICurveSegmentEditorProps = {
  onCurveChange: (newHandles: CubicBezierHandles) => void
  onCancelCurveChange: () => void
  curveConnection: KeyframeConnectionWithAddress
  backgroundConnections: Array<KeyframeConnectionWithAddress>
}

/**
 * The easing curve (`.ez-cv` on Tray-Timeline). It is drawn in CSS pixels,
 * not a stretched 0..1 viewBox, so the handles stay round.
 */
const CurveSegmentEditor: React.FC<ICurveSegmentEditorProps> = (props) => {
  const {
    curveConnection: {left, right},
    backgroundConnections,
  } = props
  // Calculations towards keeping the handles in the box. The extremum space
  // of this editor vertically scales to keep the handles in view. This
  // produces a nice "stretching space" effect while you are dragging the
  // handles.
  // Demo: https://user-images.githubusercontent.com/11082236/164542544-f1f66de2-f62e-44dd-b4cb-05b5f6e73a52.mp4
  const minY = Math.min(0, 1 - right.handles[1], 1 - left.handles[3])
  const maxY = Math.max(1, 1 - right.handles[1], 1 - left.handles[3])
  const h = Math.max(1, maxY - minY)

  const toExtremumSpace = (y: number) => (y - minY) / h

  const [refSVG, nodeSVG] = useRefAndState<SVGSVGElement | null>(null)
  const size = useElementSize(nodeSVG)
  const x = (u: number) => u * size.width
  const y = (u: number) => toExtremumSpace(u) * size.height

  const [refLeft, nodeLeft] = useRefAndState<SVGCircleElement | null>(null)
  const isDraggingLeft = useKeyframeDrag(nodeLeft, props, (dx, dy) => {
    const handleX = clamp(left.handles[2] + dx / size.width, 0, 1)
    const handleY = left.handles[3] - (dy / size.height) * h
    return [handleX, handleY, right.handles[0], right.handles[1]]
  })

  const [refRight, nodeRight] = useRefAndState<SVGCircleElement | null>(null)
  const isDraggingRight = useKeyframeDrag(nodeRight, props, (dx, dy) => {
    const handleX = clamp(right.handles[0] + dx / size.width, 0, 1)
    const handleY = right.handles[1] - (dy / size.height) * h
    return [left.handles[2], left.handles[3], handleX, handleY]
  })

  const curvePath = (connection: KeyframeConnectionWithAddress) =>
    `M0 ${y(1)}C${x(connection.left.handles[2])} ${y(
      1 - connection.left.handles[3],
    )} ${x(connection.right.handles[0])} ${y(
      1 - connection.right.handles[1],
    )} ${x(1)} ${y(0)}`

  const isBezier = !left.type || left.type === 'bezier'

  const leftHandle = {x: x(left.handles[2]), y: y(1 - left.handles[3])}
  const rightHandle = {x: x(right.handles[0]), y: y(1 - right.handles[1])}

  return (
    <svg className={styles.curve} ref={refSVG} aria-hidden="true">
      {size.width > 0 && (
        <>
          {/* The 0 and 1 values, apart once a handle stretches the space */}
          {h > 1 && (
            <path
              className={styles.bound}
              d={`M0 ${y(0)}H${x(1)}M0 ${y(1)}H${x(1)}`}
            />
          )}
          {isBezier ? (
            <>
              <path
                className={styles.handleLine}
                d={`M0 ${y(1)}L${leftHandle.x} ${leftHandle.y}M${x(1)} ${y(
                  0,
                )}L${rightHandle.x} ${rightHandle.y}`}
              />
              {/* Other selected segments with different curves */}
              {backgroundConnections.map((connection) => (
                <path
                  key={connection.objectKey + '/' + connection.left.id}
                  className={styles.otherCurve}
                  d={curvePath(connection)}
                />
              ))}
              <path
                className={styles.line}
                d={curvePath(props.curveConnection)}
              />
            </>
          ) : (
            <path className={styles.line} d={`M0 ${y(1)}H${x(1)}V${y(0)}`} />
          )}
          <rect
            className={styles.end}
            width={8}
            height={8}
            rx={2}
            x={-4}
            y={y(1) - 4}
          />
          <rect
            className={styles.end}
            width={8}
            height={8}
            rx={2}
            x={x(1) - 4}
            y={y(0) - 4}
          />
          {isBezier && (
            <>
              <circle
                className={styles.hit}
                ref={refLeft}
                cx={leftHandle.x}
                cy={leftHandle.y}
              />
              <circle
                className={styles.handle}
                cx={leftHandle.x}
                cy={leftHandle.y}
                data-active={isDraggingLeft || undefined}
              />
              <circle
                className={styles.hit}
                ref={refRight}
                cx={rightHandle.x}
                cy={rightHandle.y}
              />
              <circle
                className={styles.handle}
                cx={rightHandle.x}
                cy={rightHandle.y}
                data-active={isDraggingRight || undefined}
              />
            </>
          )}
        </>
      )}
    </svg>
  )
}
export default CurveSegmentEditor

function useElementSize(node: Element | null): {
  width: number
  height: number
} {
  const [size, setSize] = useState({width: 0, height: 0})
  useLayoutEffect(() => {
    if (!node) return
    const read = () => {
      const {width, height} = getStudioRect(node)
      setSize((s) =>
        s.width === width && s.height === height ? s : {width, height},
      )
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])
  return size
}

function useKeyframeDrag(
  node: SVGCircleElement | null,
  props: ICurveSegmentEditorProps,
  setHandles: (dx: number, dy: number) => CubicBezierHandles,
): boolean {
  const handlers = useFreezableMemo<Parameters<typeof useDrag>[1]>(
    (setFrozen) => ({
      debugName: 'CurveSegmentEditor/useKeyframeDrag',
      lockCSSCursorTo: 'move',
      onDragStart() {
        setFrozen(true)
        return {
          onDrag(dx, dy) {
            props.onCurveChange(setHandles(dx, dy))
          },
          onDragEnd(dragHappened) {
            setFrozen(false)
            props.onCancelCurveChange()
          },
        }
      },
    }),
    [setHandles, props.onCurveChange, props.onCancelCurveChange],
  )

  const [isDragging] = useDrag(node, handlers)
  return isDragging
}
