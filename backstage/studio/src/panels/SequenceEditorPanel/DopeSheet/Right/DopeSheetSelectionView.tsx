import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import {matchesShortcut} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {getSequenceStateFromSheet} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useKeyDown from '@unseenco/backstage/studio/uiComponents/useKeyDown'
import useValToAtom from '@unseenco/backstage/studio/uiComponents/useValToAtom'
import mutableSetDeep from '@unseenco/backstage-shared/utils/mutableSetDeep'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {usePrism} from '@unseenco/backstage/react'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useEffect, useMemo, useRef} from 'react'
import {
  isStudioOrBodyTarget,
  isTextEditableTarget,
  targetOwnsArrowKeys,
} from '@unseenco/backstage/studio/UIRoot/useKeyboardShortcuts'
import type {ShortcutId} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {
  nudgeSelectedKeyframes,
  translateSelectedKeyframes,
} from './keyframeSelectionMoves'
import styles from './Track.module.css'
import type {
  DopeSheetSelection,
  SequenceEditorPanelLayout,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {
  SequenceEditorTree_AllRowTypes,
  SequenceEditorTree_PropWithChildren,
  SequenceEditorTree_ObjectNamespace,
  SequenceEditorTree_Sheet,
  SequenceEditorTree_SheetObject,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'
import {collectAggregateKeyframesInPrism} from './collectAggregateKeyframes'
import type {ILogger, IUtilLogger} from '@unseenco/backstage-shared/logger'
import {useLogger} from '@unseenco/backstage/studio/uiComponents/useLogger'
import {
  dopeSheetSelectionHasAnyKeyframes,
  getDopeSheetSelectionFromLayoutP,
  selectSheetInOutlineAfterDopeSheetKeyframeDeselect,
  syncOutlineSelectionFromDopeSheetKeyframeSelection,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/dopeSheetSelectionHighlight'
import {
  applyMarqueeSelectionEdgeScroll,
  SEQUENCE_EDITOR_VERTICAL_SCROLL_ATTR,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/marqueeSelectionEdgeScroll'
import {useVerticalScrollContainerScrollBy} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/VerticalScrollContainer'

const HITBOX_SIZE_PX = 5

/** Frames each nudge shortcut moves the selection by. */
const NUDGES: ReadonlyArray<[ShortcutId, number]> = [
  ['nudgeKeyframesLeft', -1],
  ['nudgeKeyframesRight', 1],
  ['nudgeKeyframesLeft10', -10],
  ['nudgeKeyframesRight10', 10],
]

const DopeSheetSelectionView: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  height: number
  children: React.ReactNode
}> = ({layoutP, children, height}) => {
  const [containerRef, containerNode] = useRefAndState<HTMLDivElement | null>(
    null,
  )
  const isShiftDown = useKeyDown('Shift')
  const scrollVerticalBy = useVerticalScrollContainerScrollBy()
  const selectionBounds = useCaptureSelection(
    layoutP,
    containerNode,
    scrollVerticalBy,
  )
  const selectionBoundsRef = useRef<typeof selectionBounds>(selectionBounds)
  selectionBoundsRef.current = selectionBounds

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !matchesShortcut(e, 'deleteKeyframes')) return
      if (isTextEditableTarget(e.composedPath()[0] ?? null)) return
      const selection = getDopeSheetSelectionFromLayoutP(layoutP)
      if (!selection || !dopeSheetSelectionHasAnyKeyframes(selection)) return
      e.preventDefault()
      e.stopPropagation()
      selection.delete()
      val(layoutP.selectionAtom).set({current: undefined})
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [layoutP])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      const nudge = NUDGES.find(([id]) => matchesShortcut(e, id))
      if (!nudge) return
      const path = e.composedPath()
      const target = path[0]
      if (isTextEditableTarget(target ?? null)) return
      if (!isStudioOrBodyTarget(path) || targetOwnsArrowKeys(target)) return
      const visibility = val(getStudio().atomP.ahistoric.visibilityState)
      if (visibility === 'everythingIsHidden') return
      const selection = getDopeSheetSelectionFromLayoutP(layoutP)
      if (!selection || !dopeSheetSelectionHasAnyKeyframes(selection)) return
      // Alt+arrows are the browser's back and forward
      e.preventDefault()
      e.stopPropagation()
      nudgeSelectedKeyframes(
        val(layoutP.sheet),
        selection.byObjectKey,
        nudge[1],
      )
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [layoutP])

  return (
    <div
      style={{height: height + 'px'}}
      ref={containerRef}
      data-shift={isShiftDown ? '' : undefined}
      className={styles.selectionView}
    >
      {selectionBounds && (
        <SelectionRectangle state={selectionBounds} layoutP={layoutP} />
      )}
      {children}
    </div>
  )
}

/**
 * The horizontal and vertical bounds of the selection, each represented by a tuple in the form of [from, to].
 */
type SelectionBounds = {
  /**
   * The horizontal bounds of the selection as a tuple of "from" and "to" coordinates, "from" representing the start of the drag.
   *
   * TODO - use nominal types here to clarify which space these numbers are in
   */
  h: [from: number, to: number]
  /**
   * The vertical bounds of the selection as a tuple of "from" and "to" coordinates, "from" representing the start of the drag.
   */
  v: [from: number, to: number]
}

function useCaptureSelection(
  layoutP: Pointer<SequenceEditorPanelLayout>,
  containerNode: HTMLDivElement | null,
  scrollVerticalBy: (deltaY: number) => void,
) {
  const [ref, state] = useRefAndState<SelectionBounds | null>(null)

  const logger = useLogger('useCaptureSelection')
  const scrollVerticalByRef = useRef(scrollVerticalBy)
  scrollVerticalByRef.current = scrollVerticalBy

  useDrag(
    containerNode,
    useMemo((): Parameters<typeof useDrag>[1] => {
      return {
        debugName: 'DopeSheetSelectionView/useCaptureSelection',
        dontBlockMouseDown: true,
        lockCSSCursorTo: 'cell',
        onDragStart(event) {
          if (!event.shiftKey || event.target instanceof HTMLInputElement) {
            return false
          }
          if (!containerNode) {
            return false
          }
          const rect = containerNode.getBoundingClientRect()

          // all the `val()` calls here are meant to be read cold

          const posInScaledSpace =
            toStudioPx(event.clientX - rect.left) -
            // selection is happening in left padded space, convert it to normal space
            val(layoutP.scaledSpace.leftPadding)

          const posInUnitSpace = val(layoutP.scaledSpace.toUnitSpace)(
            posInScaledSpace,
          )

          ref.current = {
            h: [posInUnitSpace, posInUnitSpace],
            v: [
              toStudioPx(event.clientY - rect.top),
              toStudioPx(event.clientY - rect.top),
            ],
          }

          const previousSelection = getDopeSheetSelectionFromLayoutP(layoutP)
          if (dopeSheetSelectionHasAnyKeyframes(previousSelection)) {
            selectSheetInOutlineAfterDopeSheetKeyframeDeselect(
              val(layoutP.sheet),
            )
          }

          val(layoutP.selectionAtom).set({current: undefined})

          let rafId = 0
          let latestPointerEvent: MouseEvent | null = null

          const updateSelectionFromPointer = (pointerEvent: MouseEvent) => {
            if (!containerNode || !ref.current) {
              return
            }
            const containerRect = containerNode.getBoundingClientRect()

            const pointerInScaledSpace =
              toStudioPx(pointerEvent.clientX - containerRect.left) -
              val(layoutP.scaledSpace.leftPadding)

            const pointerInUnitSpace = val(layoutP.scaledSpace.toUnitSpace)(
              pointerInScaledSpace,
            )

            ref.current = {
              h: [ref.current.h[0], pointerInUnitSpace],
              v: [
                ref.current.v[0],
                toStudioPx(pointerEvent.clientY - containerRect.top),
              ],
            }

            const selection = utils.boundsToSelection(
              logger,
              val(layoutP),
              ref.current,
            )
            val(layoutP.selectionAtom).set({current: selection})
          }

          const tick = () => {
            if (latestPointerEvent && containerNode) {
              applyMarqueeSelectionEdgeScroll({
                layoutP,
                clientX: latestPointerEvent.clientX,
                clientY: latestPointerEvent.clientY,
                horizontalViewportEl: containerNode.parentElement,
                verticalViewportEl: containerNode.closest(
                  `[${SEQUENCE_EDITOR_VERTICAL_SCROLL_ATTR}]`,
                ) as HTMLElement | null,
                scrollVerticalBy: (deltaY) =>
                  scrollVerticalByRef.current(deltaY),
              })
              updateSelectionFromPointer(latestPointerEvent)
            }
            rafId = requestAnimationFrame(tick)
          }
          rafId = requestAnimationFrame(tick)

          return {
            onDrag(_dx, _dy, pointerEvent) {
              latestPointerEvent = pointerEvent
              updateSelectionFromPointer(pointerEvent)
            },
            onDragEnd(_dragHappened) {
              cancelAnimationFrame(rafId)
              latestPointerEvent = null
              const layout = val(layoutP)
              syncOutlineSelectionFromDopeSheetKeyframeSelection(
                layout.sheet,
                getDopeSheetSelectionFromLayoutP(layoutP),
              )
              ref.current = null
            },
          }
        },
      }
    }, [layoutP, containerNode, ref, logger]),
  )

  return state
}

namespace utils {
  const collectForAggregatedChildren = (
    logger: IUtilLogger,
    layout: SequenceEditorPanelLayout,
    leaf:
      | SequenceEditorTree_SheetObject
      | SequenceEditorTree_PropWithChildren
      | SequenceEditorTree_ObjectNamespace
      | SequenceEditorTree_Sheet,
    bounds: SelectionBounds,
    selectionByObjectKey: DopeSheetSelection['byObjectKey'],
  ) => {
    const aggregatedKeyframes = collectAggregateKeyframesInPrism(leaf)

    if (
      leaf.top + leaf.nodeHeight / 2 + HITBOX_SIZE_PX > bounds.v[0] &&
      leaf.top + leaf.nodeHeight / 2 - HITBOX_SIZE_PX < bounds.v[1]
    ) {
      for (const [position, keyframes] of aggregatedKeyframes.byPosition) {
        const hitboxWidth = layout.scaledSpace.toUnitSpace(HITBOX_SIZE_PX)
        const isHitboxOutsideSelection =
          position + hitboxWidth <= bounds.h[0] ||
          position - hitboxWidth >= bounds.h[1]
        if (isHitboxOutsideSelection) continue

        for (const keyframeWithTrack of keyframes) {
          mutableSetDeep(
            selectionByObjectKey,
            (selectionByObjectKeyP) =>
              // convenience for accessing a deep path which might not actually exist
              // through the use of pointer proxy (so we don't have to deal with undeifned )
              selectionByObjectKeyP[
                keyframeWithTrack.track.sheetObject.address.objectKey
              ].byTrackId[keyframeWithTrack.track.id].byKeyframeId[
                keyframeWithTrack.kf.id
              ],
            true,
          )
        }
      }
    }

    collectChildren(logger, layout, leaf, bounds, selectionByObjectKey)
  }

  const collectorByLeafType: {
    [K in SequenceEditorTree_AllRowTypes['type']]?: (
      logger: IUtilLogger,
      layout: SequenceEditorPanelLayout,
      leaf: Extract<SequenceEditorTree_AllRowTypes, {type: K}>,
      bounds: SelectionBounds,
      selectionByObjectKey: DopeSheetSelection['byObjectKey'],
    ) => void
  } = {
    sheet(logger, layout, leaf, bounds, selectionByObjectKey) {
      collectForAggregatedChildren(
        logger,
        layout,
        leaf,
        bounds,
        selectionByObjectKey,
      )
    },
    objectNamespace(logger, layout, leaf, bounds, selectionByObjectKey) {
      collectForAggregatedChildren(
        logger,
        layout,
        leaf,
        bounds,
        selectionByObjectKey,
      )
    },
    propWithChildren(logger, layout, leaf, bounds, selectionByObjectKey) {
      collectForAggregatedChildren(
        logger,
        layout,
        leaf,
        bounds,
        selectionByObjectKey,
      )
    },
    sheetObject(logger, layout, leaf, bounds, selectionByObjectKey) {
      collectForAggregatedChildren(
        logger,
        layout,
        leaf,
        bounds,
        selectionByObjectKey,
      )
    },
    // The keyframes unfolded in it are on another sheet
    sequenceClip() {},
    primitiveProp(logger, layout, leaf, bounds, selectionByObjectKey) {
      const {sheetObject, trackId} = leaf
      const sheetState = val(
        getStudio().atomP.historic.coreByProject[sheetObject.address.projectId]
          .sheetsById[sheetObject.address.sheetId],
      )
      const activeVariant = getStudioActiveSequenceVariant(
        sheetObject.sheet.address,
      )
      const trackVariant =
        sheetObject.template.getSequenceVariantOwningTrack(
          trackId,
          activeVariant,
        ) ?? activeVariant
      const trackData = getSequenceStateFromSheet(sheetState, trackVariant)
        ?.tracksByObject[sheetObject.address.objectKey]?.trackData[trackId]

      if (!trackData || trackData.type !== 'BasicKeyframedTrack') return

      if (
        bounds.v[0] >
          leaf.top + leaf.heightIncludingChildren / 2 + HITBOX_SIZE_PX ||
        leaf.top + leaf.heightIncludingChildren / 2 - HITBOX_SIZE_PX >
          bounds.v[1]
      ) {
        return
      }

      for (const kf of trackData.keyframes) {
        if (
          kf.position + layout.scaledSpace.toUnitSpace(HITBOX_SIZE_PX) <=
          bounds.h[0]
        )
          continue
        if (
          kf.position - layout.scaledSpace.toUnitSpace(HITBOX_SIZE_PX) >=
          bounds.h[1]
        )
          break

        mutableSetDeep(
          selectionByObjectKey,
          (selectionByObjectKeyP) =>
            // convenience for accessing a deep path which might not actually exist
            // through the use of pointer proxy (so we don't have to deal with undeifned )
            selectionByObjectKeyP[sheetObject.address.objectKey].byTrackId[
              trackId
            ].byKeyframeId[kf.id],
          true,
        )
      }
    },
  }

  const collectChildren = (
    logger: IUtilLogger,
    layout: SequenceEditorPanelLayout,
    leaf: SequenceEditorTree_AllRowTypes,
    bounds: SelectionBounds,
    selectionByObjectKey: DopeSheetSelection['byObjectKey'],
  ) => {
    if ('children' in leaf) {
      for (const sub of leaf.children) {
        collectFromAnyLeaf(logger, layout, sub, bounds, selectionByObjectKey)
      }
    }
  }

  function collectFromAnyLeaf(
    logger: IUtilLogger,
    layout: SequenceEditorPanelLayout,
    leaf: SequenceEditorTree_AllRowTypes,
    bounds: SelectionBounds,
    selectionByObjectKey: DopeSheetSelection['byObjectKey'],
  ) {
    // don't collect from non rendered rows, but still walk their children
    if (!leaf.shouldRender) {
      collectChildren(logger, layout, leaf, bounds, selectionByObjectKey)
      return
    }

    if (
      bounds.v[0] > leaf.top + leaf.heightIncludingChildren ||
      leaf.top > bounds.v[1]
    ) {
      return
    }
    const collector = collectorByLeafType[leaf.type]
    if (collector) {
      collector(
        logger,
        layout,
        leaf as $IntentionalAny,
        bounds,
        selectionByObjectKey,
      )
    } else {
      collectChildren(logger, layout, leaf, bounds, selectionByObjectKey)
    }
  }

  export function boundsToSelection(
    logger: ILogger,
    layout: SequenceEditorPanelLayout,
    bounds: SelectionBounds,
  ): DopeSheetSelection {
    const selectionByObjectKey: DopeSheetSelection['byObjectKey'] = {}
    bounds = sortBounds(bounds)

    const tree = layout.tree
    collectFromAnyLeaf(
      logger.utilFor.internal(),
      layout,
      tree,
      bounds,
      selectionByObjectKey,
    )

    const sheet = layout.tree.sheet
    const activeVariant = getStudioActiveSequenceVariant(sheet.address)
    return {
      type: 'DopeSheetSelection',
      byObjectKey: selectionByObjectKey,
      getDragHandlers(origin) {
        return {
          debugName: 'DopeSheetSelectionView/boundsToSelection',
          onDragStart() {
            let tempTransaction: CommitOrDiscard | undefined

            const toUnitSpace = layout.scaledSpace.toUnitSpace

            return {
              onDrag(dx, _, event) {
                if (tempTransaction) {
                  tempTransaction.discard()
                  tempTransaction = undefined
                }

                const snapPos = DopeSnap.checkIfMouseEventSnapToPos(event, {
                  ignore: origin.domNode,
                })

                const delta =
                  snapPos != null
                    ? snapPos - origin.positionAtStartOfDrag
                    : toUnitSpace(dx)

                tempTransaction = getStudio().tempTransaction(
                  ({stateEditors}) => {
                    translateSelectedKeyframes(stateEditors, {
                      sheet,
                      byObjectKey: selectionByObjectKey,
                      translate: delta,
                      sequenceVariant: activeVariant,
                    })
                  },
                )
              },
              onDragEnd(dragHappened) {
                if (dragHappened) tempTransaction?.commit()
                else tempTransaction?.discard()
              },
            }
          },
        }
      },
      delete() {
        getStudio().transaction(({stateEditors}) => {
          const deleteKeyframes =
            stateEditors.coreByProject.historic.sheetsById.sequence
              .deleteKeyframes

          for (const objectKey of Object.keys(selectionByObjectKey)) {
            const {byTrackId} = selectionByObjectKey[objectKey]!
            for (const trackId of Object.keys(byTrackId)) {
              const {byKeyframeId} = byTrackId[trackId]!
              deleteKeyframes({
                ...sheet.address,
                objectKey,
                trackId,
                keyframeIds: Object.keys(byKeyframeId),
                sequenceVariant: activeVariant,
              })
            }
          }
        })
      },
    }
  }
}

const sortBounds = (b: SelectionBounds): SelectionBounds => {
  return {
    h: [...b.h].sort((a, b) => a - b) as SelectionBounds['h'],
    v: [...b.v].sort((a, b) => a - b) as SelectionBounds['v'],
  }
}

const SelectionRectangle: React.FC<{
  state: SelectionBounds
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({state, layoutP}) => {
  const atom = useValToAtom(state)

  return usePrism(() => {
    const state = val(atom.pointer)
    const sorted = sortBounds(state)

    const unitSpaceToScaledSpace = val(layoutP.scaledSpace.fromUnitSpace)
    const leftPadding = val(layoutP.scaledSpace.leftPadding)

    const positionsInScaledSpace = sorted.h
      .map(unitSpaceToScaledSpace)
      // bounds are in normal space, convert them left-padded space
      .map((coord) => coord + leftPadding)

    const top = sorted.v[0]
    const height = sorted.v[1] - sorted.v[0]

    const left = positionsInScaledSpace[0]
    const width = positionsInScaledSpace[1] - positionsInScaledSpace[0]

    return (
      <div
        className={styles.marquee}
        style={{
          top: top + 'px',
          height: height + 'px',
          left: left + 'px',
          width: width + 'px',
        }}
      />
    )
  }, [layoutP, atom])
}

export default DopeSheetSelectionView
