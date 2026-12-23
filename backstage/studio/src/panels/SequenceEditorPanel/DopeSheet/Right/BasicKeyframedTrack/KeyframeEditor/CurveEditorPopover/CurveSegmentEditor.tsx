import {getStudioRect} from '@unseenco/backstage/studio/styles/studioScale'
import React, {useLayoutEffect, useState} from 'react'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import clamp from 'lodash-es/clamp'
import type {CubicBezierHandles, Easing} from './shared'
import {easePoints} from '@unseenco/backstage-shared/sequence/keyframeEase'
import type {KeyframeEase} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {useFreezableMemo} from './useFreezableMemo'
import styles from './CurveEditorPopover.module.css'

type ICurveSegmentEditorProps = {
  onCurveChange: (newHandles: CubicBezierHandles) => void
  onCancelCurveChange: () => void
  easing: Easing
  /** Drawn behind the curve. */
  otherEasings: Easing[]
  /** Keep the handles' values between 0 and 1. */
  clampValues: boolean
}

/**
 * The easing curve (`.ez-cv` on Tray-Timeline). It is drawn in CSS pixels,
 * not a stretched 0..1 viewBox, so the handles stay round.
 */
const CurveSegmentEditor: React.FC<ICurveSegmentEditorProps> = (props) => {
  const {easing, otherEasings} = props
  const isCurve = Array.isArray(easing)
  // Without handles, nothing is drawn or dragged at these.
  const [x1, y1, x2, y2] = isCurve ? easing : [0, 0, 1, 1]
  // Calculations towards keeping the handles in the box. The extremum space
  // of this editor vertically scales to keep the handles in view. This
  // produces a nice "stretching space" effect while you are dragging the
  // handles.
  // Demo: https://user-images.githubusercontent.com/11082236/164542544-f1f66de2-f62e-44dd-b4cb-05b5f6e73a52.mp4
  const values = easing !== 'hold' && !isCurve ? valuesOf(easing) : [y1, y2]
  const minY = Math.min(0, ...values.map((v) => 1 - v))
  const maxY = Math.max(1, ...values.map((v) => 1 - v))
  const h = Math.max(1, maxY - minY)

  const toExtremumSpace = (y: number) => (y - minY) / h

  const [refSVG, nodeSVG] = useRefAndState<SVGSVGElement | null>(null)
  const size = useElementSize(nodeSVG)
  const x = (u: number) => u * size.width
  const y = (u: number) => toExtremumSpace(u) * size.height

  const limitY = (v: number) => (props.clampValues ? clamp(v, 0, 1) : v)

  const [refLeft, nodeLeft] = useRefAndState<SVGCircleElement | null>(null)
  const isDraggingLeft = useKeyframeDrag(nodeLeft, props, (dx, dy) => {
    const handleX = clamp(x1 + dx / size.width, 0, 1)
    const handleY = limitY(y1 - (dy / size.height) * h)
    return [handleX, handleY, x2, y2]
  })

  const [refRight, nodeRight] = useRefAndState<SVGCircleElement | null>(null)
  const isDraggingRight = useKeyframeDrag(nodeRight, props, (dx, dy) => {
    const handleX = clamp(x2 + dx / size.width, 0, 1)
    const handleY = limitY(y2 - (dy / size.height) * h)
    return [x1, y1, handleX, handleY]
  })

  const pathOf = (easing: Easing) => {
    if (easing === 'hold') return `M0 ${y(1)}H${x(1)}V${y(0)}`
    if (!Array.isArray(easing)) {
      const points = easePoints(easing).map(
        ([time, value]) => `${x(time)} ${y(1 - value)}`,
      )
      return `M${points.join('L')}`
    }
    return `M0 ${y(1)}C${x(easing[0])} ${y(1 - easing[1])} ${x(easing[2])} ${y(
      1 - easing[3],
    )} ${x(1)} ${y(0)}`
  }

  const leftHandle = {x: x(x1), y: y(1 - y1)}
  const rightHandle = {x: x(x2), y: y(1 - y2)}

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
          {isCurve && (
            <path
              className={styles.handleLine}
              d={`M0 ${y(1)}L${leftHandle.x} ${leftHandle.y}M${x(1)} ${y(
                0,
              )}L${rightHandle.x} ${rightHandle.y}`}
            />
          )}
          {/* Other selected segments with different curves */}
          {otherEasings.map((other, i) => (
            <path key={i} className={styles.otherCurve} d={pathOf(other)} />
          ))}
          <path className={styles.line} d={pathOf(easing)} />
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
          {isCurve && (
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

const valuesOf = (ease: KeyframeEase) => easePoints(ease).map(([, v]) => v)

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
