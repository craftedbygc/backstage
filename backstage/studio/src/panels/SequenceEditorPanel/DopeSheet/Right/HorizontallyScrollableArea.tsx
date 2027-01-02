import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import {mapValues} from 'lodash-es'
import React, {useEffect, useLayoutEffect, useMemo, useRef} from 'react'
import {getSetting} from '@unseenco/backstage/studio/settings/settings'
import {useReceiveVerticalWheelEvent} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/VerticalScrollContainer'
import type {IRange} from '@unseenco/backstage-shared/utils/types'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {clampRangeToSequence} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/sequenceZoom'
import {SEQUENCE_EDITOR_CONTENT_WIDTH} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/sequenceEditorLayoutConstants'
import {useDragPlayheadHandlers} from './useDragPlayheadHandlers'
import styles from './HorizontallyScrollableArea.module.css'

const HorizontallyScrollableArea: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  height: number
  children: React.ReactNode
  /**
   * Absolute `left` within the positioned parent. Defaults to the sequencer
   * left-column width; use `0` when the parent is already inset (graph editor).
   */
  absoluteLeft?: number
}> = React.memo(({layoutP, children, height, absoluteLeft}) => {
  const {leftWidth, leftPadding, unitSpaceToScaledSpaceMultiplier} = usePrism(
    () => ({
      leftWidth:
        absoluteLeft !== undefined ? absoluteLeft : val(layoutP.leftDims.width),
      leftPadding: val(layoutP.scaledSpace.leftPadding),
      unitSpaceToScaledSpaceMultiplier: val(layoutP.scaledSpace.fromUnitSpace)(
        1,
      ),
    }),
    [layoutP, absoluteLeft],
  )

  const [containerRef, containerNode] = useRefAndState<HTMLDivElement | null>(
    null,
  )

  useHandlePanAndZoom(layoutP, containerNode)
  useDragPlayheadHandlers(layoutP, containerNode)
  useUpdateScrollFromClippedSpaceRange(layoutP, containerNode)

  return (
    <div
      ref={containerRef}
      className={styles.area}
      style={{
        left: leftWidth + 'px',
        height: height + 'px',
        // @ts-expect-error
        '--unitSpaceToScaledSpaceMultiplier': unitSpaceToScaledSpaceMultiplier,
        '--scaledSpaceLeftPadding': leftPadding + 'px',
      }}
    >
      {/* What `scrollLeft` scrolls over. A box with no height doesn't count, so
          the rows can't be relied on for it: there are none until something is
          sequenced, or while the filter matches nothing. */}
      <div
        className={styles.extent}
        style={{width: SEQUENCE_EDITOR_CONTENT_WIDTH + 'px', height: '1px'}}
      />
      {children}
    </div>
  )
})

export default HorizontallyScrollableArea

function useHandlePanAndZoom(
  layoutP: Pointer<SequenceEditorPanelLayout>,
  node: HTMLDivElement | null,
) {
  const receiveVerticalWheelEvent = useReceiveVerticalWheelEvent()
  const ctrlHeld = useCtrlHeld()
  useLayoutEffect(() => {
    if (!node) return

    const receiveWheelEvent = (event: WheelEvent) => {
      const wheelZooms = getSetting('sequencerWheel') === 'zoom'
      // A pinch arrives as Ctrl + wheel without the key; it always zooms.
      const zooms = event.ctrlKey
        ? !(wheelZooms && ctrlHeld.current)
        : wheelZooms && !event.shiftKey && !isSidewaysWheel(event)
      if (zooms) {
        event.preventDefault()
        event.stopPropagation()

        const pivotPointInClippedSpace = toStudioPx(
          event.clientX - node.getBoundingClientRect().left,
        )

        const pivotPointInUnitSpace = val(layoutP.clippedSpace.toUnitSpace)(
          pivotPointInClippedSpace,
        )

        const oldRange = val(layoutP.clippedSpace.range)
        const delta = normalize(event.deltaY, [-50, 50])
        // Exponential so zoom in/out are symmetric and a single mouse-wheel
        // notch (|deltaY| >= 50) is a modest ~22% step, never a halving.
        const scaleFactor = Math.exp(delta * 0.004)

        const newRange = mapValues(oldRange, (originalPos) => {
          return (
            (originalPos - pivotPointInUnitSpace) * scaleFactor +
            pivotPointInUnitSpace
          )
        })

        // Set maximum scroll points based on the sequence length.
        const sheet = val(layoutP.sheet)
        const pageMode = isSheetInPageMode(sheet)
        const sequenceLength = getStudioSequence(sheet).length
        const maxEnd = pageMode
          ? sequenceLength
          : sequenceLength + sequenceLength * 0.25

        const setRange = val(layoutP.clippedSpace.setRange)
        if (pageMode) {
          setRange(clampRangeToSequence(newRange, sequenceLength))
        } else {
          setRange(normalizeRange(newRange, [0, maxEnd]))
        }
        return
      }
      // panning
      else if (event.shiftKey) {
        event.preventDefault()
        event.stopPropagation()

        const sheet = val(layoutP.sheet)
        const pageMode = isSheetInPageMode(sheet)
        const sequenceLength = getStudioSequence(sheet).length
        const oldRange = val(layoutP.clippedSpace.range)
        const windowSize = oldRange.end - oldRange.start
        const speed = windowSize / sequenceLength

        // if there's no deltaY, the browser is probably assigning to deltaX because of the shiftKey
        // it appeared that Safari + Chrome continue to use deltaY with shiftKey, while FF on macOS
        // updates the deltaX with deltaY unchanged.
        // this is a little awkward with track pads + shift on macOS FF, but that's not a big deal
        // since scrolling horizontally with macOS track pads is not necessary to hold shift.
        const delta = normalize(event.deltaY || event.deltaX, [-50, 50])
        const scaleFactor = delta * 0.05 * speed

        const newRange = mapValues(
          oldRange,
          (originalPos) => originalPos + scaleFactor,
        )

        val(layoutP.clippedSpace.setRange)(
          pageMode ? clampRangeToSequence(newRange, sequenceLength) : newRange,
        )
        return
      } else {
        receiveVerticalWheelEvent(event)
        event.preventDefault()
        event.stopPropagation()

        const sheet = val(layoutP.sheet)
        const pageMode = isSheetInPageMode(sheet)
        const sequenceLength = getStudioSequence(sheet).length
        const scaledSpaceToUnitSpace = val(layoutP.scaledSpace.toUnitSpace)
        const deltaPos = scaledSpaceToUnitSpace(event.deltaX * 1)
        const oldRange = val(layoutP.clippedSpace.range)
        const newRange = mapValues(oldRange, (p) => p + deltaPos)

        const setRange = val(layoutP.clippedSpace.setRange)

        setRange(
          pageMode ? clampRangeToSequence(newRange, sequenceLength) : newRange,
        )

        return
      }
    }

    const listenerOptions = {
      capture: true,
      passive: false,
    }
    node.addEventListener('wheel', receiveWheelEvent, listenerOptions)

    return () => {
      node.removeEventListener('wheel', receiveWheelEvent, listenerOptions)
    }
  }, [node, layoutP])

  useDrag(
    node,
    useMemo<Parameters<typeof useDrag>[1]>(() => {
      return {
        onDragStart(e) {
          const oldRange = val(layoutP.clippedSpace.range)
          const setRange = val(layoutP.clippedSpace.setRange)
          const scaledSpaceToUnitSpace = val(layoutP.scaledSpace.toUnitSpace)
          e.preventDefault()
          e.stopPropagation()

          return {
            onDrag(dx, dy, _, __, deltaYFromLastEvent) {
              receiveVerticalWheelEvent({deltaY: -deltaYFromLastEvent})
              const delta = -scaledSpaceToUnitSpace(dx)

              const newRange = mapValues(
                oldRange,
                (originalPos) => originalPos + delta,
              )

              setRange(
                isSheetInPageMode(val(layoutP.sheet))
                  ? clampRangeToSequence(
                      newRange,
                      getStudioSequence(val(layoutP.sheet)).length,
                    )
                  : newRange,
              )
            },
          }
        },

        debugName: 'HorizontallyScrollableArea Middle Button Drag',
        buttons: [1],
        lockCSSCursorTo: 'grabbing',
      }
    }, [layoutP]),
  )
}

/** A trackpad swipe left or right, which pans even when the wheel zooms. */
function isSidewaysWheel(event: WheelEvent): boolean {
  return Math.abs(event.deltaX) > Math.abs(event.deltaY)
}

/** Whether the Ctrl key itself is down (a trackpad pinch only looks like it). */
function useCtrlHeld(): React.RefObject<boolean> {
  const held = useRef(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Control') held.current = e.type === 'keydown'
    }
    const release = () => {
      held.current = false
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onKey, true)
      window.removeEventListener('blur', release)
    }
  }, [])
  return held
}

function normalize(value: number, [min, max]: [min: number, max: number]) {
  return Math.max(Math.min(value, max), min)
}

function normalizeRange(
  range: IRange<number>,
  minMax: [min: number, max: number],
) {
  return mapValues(range, (pos) => normalize(pos, minMax))
}

function useUpdateScrollFromClippedSpaceRange(
  layoutP: Pointer<SequenceEditorPanelLayout>,
  node: HTMLDivElement | null,
) {
  useLayoutEffect(() => {
    if (!node) return

    const d = prism(() => {
      const range = val(layoutP.clippedSpace.range)
      const rangeStartInScaledSpace = val(layoutP.scaledSpace.fromUnitSpace)(
        range.start,
      )

      return rangeStartInScaledSpace
    })

    const update = () => {
      const rangeStartInScaledSpace = d.getValue()
      node.scrollLeft = rangeStartInScaledSpace
    }
    const untap = d.onStale(update)

    update()
    return untap
  }, [layoutP, node])
}
