import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {
  CommitOrDiscard,
  ITransactionPrivateApi,
} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {shouldDeferToDopeSheetMarqueeSelection} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/shouldDeferToDopeSheetMarqueeSelection'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'
import {
  limitGsapClipMoveStart,
  limitGsapClipResizeEndDuration,
  limitGsapClipResizeStart,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequenceEditLimits'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import type {DragOpts} from '@unseenco/backstage/studio/uiComponents/useDrag'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {valTracksByObjectForSheetVariant} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {useMemo, useRef} from 'react'
import {snapGsapClipDurationToCycles} from './GsapClipTrack/gsapClipCycles'
import {
  collectSequenceEditorSnapPositions,
  snapToNone,
  snapToSome,
} from './KeyframeSnapTarget'

type ClipTiming = {start: number; duration: number}

/** What a drag changes. A move leaves the length out. */
export type ClipTimingChange = {
  start?: number
  duration?: number
  cycleDuration?: number
}

type ClipBar = {
  debugName: string
  sheetObject: SheetObject
  trackId: SequenceTrackId
  sequenceVariant: string
  layoutP: Pointer<SequenceEditorPanelLayout>
  clip: ClipTiming
  /** A whole cycle of a looping clip, which its ends snap to. */
  readCycleDuration: () => number | undefined
  setTiming: (api: ITransactionPrivateApi, change: ClipTimingChange) => void
  /** Runs after each `setTiming`, with the clip's whole new timing. */
  onPreview?: (timing: ClipTiming & {cycleDuration?: number}) => void
  /** What dragging an end with Alt held does. Without it, Alt changes nothing. */
  trim?: (
    api: ITransactionPrivateApi,
    edge: 'start' | 'end',
    position: number,
    /** As it was when the drag started. */
    clip: ClipTiming,
  ) => void
}

type ClipBarNodes = {
  bar: HTMLElement | null
  startHandle: HTMLElement | null
  endHandle: HTMLElement | null
}

/**
 * Dragging a clip's bar on the timeline: the bar moves it, its ends resize it.
 * Used by every kind of clip.
 */
export function useClipBarDrag(clipBar: ClipBar, nodes: ClipBarNodes): void {
  const {bar, startHandle, endHandle} = nodes
  // The drags read the clip as it is when they start, not when they were set up.
  const latest = useRef(clipBar)
  latest.current = clipBar

  const [moveOpts, resizeStartOpts, resizeEndOpts] = useMemo(() => {
    const createDrag = (
      gesture: 'Move' | 'ResizeStart' | 'ResizeEnd',
      ignore: HTMLElement | null,
      createOnDrag: (
        clipBar: ClipBar,
        toUnitSpace: (px: number) => number,
        snap: (event: MouseEvent) => number | null | undefined,
        apply: (
          write: (api: ITransactionPrivateApi) => void,
          preview?: ClipTiming & {cycleDuration?: number},
        ) => void,
      ) => (dx: number, event: MouseEvent) => void,
    ): DragOpts => ({
      debugName: `${latest.current.debugName}${gesture}`,
      onDragStart(event) {
        if (shouldDeferToDopeSheetMarqueeSelection(event)) return false
        const atStart = latest.current
        selectSheetObjectInOutline(atStart.sheetObject)
        beginSnapping(atStart)
        let temp: CommitOrDiscard | undefined
        const onDrag = createOnDrag(
          atStart,
          val(atStart.layoutP.scaledSpace.toUnitSpace),
          (e) => DopeSnap.checkIfMouseEventSnapToPos(e, {ignore}),
          (write, preview) => {
            temp?.discard()
            temp = getStudio().tempTransaction(write)
            if (preview) atStart.onPreview?.(preview)
          },
        )
        return {
          onDrag: (dx, _dy, e) => onDrag(dx, e),
          onDragEnd(dragHappened) {
            if (dragHappened) temp?.commit()
            else temp?.discard()
            temp = undefined
            snapToNone()
          },
        }
      },
    })

    return [
      createDrag('Move', bar, (clipBar, toUnitSpace, snap, apply) => {
        const {clip, sheetObject, setTiming} = clipBar
        return (dx, event) => {
          const start = limitGsapClipMoveStart(
            Math.max(0, snap(event) ?? clip.start + toUnitSpace(dx)),
            clip.duration,
            sheetObject.sheet,
          )
          apply((api) => setTiming(api, {start}), {
            start,
            duration: clip.duration,
          })
        }
      }),
      createDrag(
        'ResizeStart',
        startHandle,
        (clipBar, toUnitSpace, snap, apply) => {
          const {clip, sheetObject, setTiming, trim} = clipBar
          const cycleDuration = clipBar.readCycleDuration()
          const fixedEnd = clip.start + clip.duration
          return (dx, event) => {
            const snapped = snap(event)
            if (event.altKey && trim) {
              const position = snapped ?? clip.start + toUnitSpace(dx)
              apply((api) => trim(api, 'start', position, clip))
              return
            }
            const {start, duration} = limitGsapClipResizeStart(
              Math.max(
                0,
                snapped ??
                  fixedEnd -
                    snapGsapClipDurationToCycles(
                      clip.duration - toUnitSpace(dx),
                      cycleDuration,
                      toUnitSpace,
                    ),
              ),
              fixedEnd,
              sheetObject.sheet,
            )
            const change = {start, duration, cycleDuration}
            apply((api) => setTiming(api, change), change)
          }
        },
      ),
      createDrag(
        'ResizeEnd',
        endHandle,
        (clipBar, toUnitSpace, snap, apply) => {
          const {clip, sheetObject, setTiming, trim} = clipBar
          const cycleDuration = clipBar.readCycleDuration()
          return (dx, event) => {
            const snapped = snap(event)
            if (event.altKey && trim) {
              const position =
                snapped ?? clip.start + clip.duration + toUnitSpace(dx)
              apply((api) => trim(api, 'end', position, clip))
              return
            }
            const duration = limitGsapClipResizeEndDuration(
              clip.start,
              snapped != null
                ? snapped - clip.start
                : snapGsapClipDurationToCycles(
                    clip.duration + toUnitSpace(dx),
                    cycleDuration,
                    toUnitSpace,
                  ),
              sheetObject.sheet,
            )
            apply((api) => setTiming(api, {duration, cycleDuration}), {
              start: clip.start,
              duration,
              cycleDuration,
            })
          }
        },
      ),
    ]
  }, [bar, startHandle, endHandle])

  const [isMoving] = useDrag(bar, moveOpts)
  const [isResizingStart] = useDrag(startHandle, resizeStartOpts)
  const [isResizingEnd] = useDrag(endHandle, resizeEndOpts)
  useCssCursorLock(
    isMoving || isResizingStart || isResizingEnd,
    'draggingGsapClip draggingPositionInSequenceEditor',
    'ew-resize',
  )
}

/** Everything on the sheet but the clip itself can be snapped to. */
function beginSnapping({sheetObject, sequenceVariant, trackId}: ClipBar) {
  const {address} = sheetObject
  const sheetStateP =
    getStudio().atomP.historic.coreByProject[address.projectId].sheetsById[
      address.sheetId
    ]
  snapToSome(
    collectSequenceEditorSnapPositions(
      valTracksByObjectForSheetVariant(sheetStateP, sequenceVariant) ?? {},
      {
        sheetAddress: address,
        shouldIncludeKeyframe: () => true,
        shouldIncludeClip: (_clip, track) => track.trackId !== trackId,
      },
    ),
  )
}
