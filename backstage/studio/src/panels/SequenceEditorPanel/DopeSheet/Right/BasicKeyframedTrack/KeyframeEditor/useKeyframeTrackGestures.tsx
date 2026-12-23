import React, {useEffect, useMemo, useRef, useState} from 'react'
import {val} from '@unseenco/backstage/dataverse'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {usePrism} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {DragOpts} from '@unseenco/backstage/studio/uiComponents/useDrag'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import useRequestContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useRequestContextMenu'
import ContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/ContextMenu/ContextMenu'
import type {IContextMenuItem} from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/ContextMenu/ContextMenu'
import {contextMenuShownContext} from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import {useLockFrameStampPosition} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'
import type {KeyframeConnectionWithAddress} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selections'
import {
  copyableKeyframesFromSelection,
  selectedKeyframeConnections,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selections'
import {
  collectSequenceEditorSnapPositions,
  snapToNone,
  snapToSome,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/KeyframeSnapTarget'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
  getStudioTrackSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {clampSequenceEditorPosition} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequenceEditLimits'
import {valTracksByObjectForSheetVariant} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {shouldDeferToDopeSheetMarqueeSelection} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/shouldDeferToDopeSheetMarqueeSelection'
import CurveEditorPopover from './CurveEditorPopover/CurveEditorPopover'
import TweenNameEditorPopover from './TweenNameEditorPopover'
import {useKeyframeInlineEditorPopover} from './useSingleKeyframeInlineEditorPopover'
import type {KeyframeInTrack} from './singleKeyframeEditorTypes'

const POPOVER_MARGIN = 5

/** What a track knows when one of its keyframes or connectors is used. */
type KeyframeTrackContext = Omit<
  KeyframeInTrack,
  'index' | 'keyframe' | 'selection'
> & {
  selection: KeyframeInTrack['selection']
  selectedKeyframeIds: {[id: string]: true | undefined}
}

type Hit = {kind: 'kf' | 'conn'; index: number; el: HTMLElement}

function findHit(
  container: HTMLElement | null,
  target: EventTarget | null,
): Hit | undefined {
  if (!container || !(target instanceof Element)) return undefined
  const el = target.closest<HTMLElement>('[data-kf-index],[data-conn-index]')
  if (!el || !container.contains(el)) return undefined
  const kf = el.getAttribute('data-kf-index')
  if (kf !== null) return {kind: 'kf', index: Number(kf), el}
  return {kind: 'conn', index: Number(el.getAttribute('data-conn-index')), el}
}

function keyframeInTrack(
  ctx: KeyframeTrackContext,
  index: number,
): KeyframeInTrack | undefined {
  const keyframe = ctx.track.data.keyframes[index]
  if (!keyframe) return undefined
  return {
    index,
    keyframe,
    track: ctx.track,
    layoutP: ctx.layoutP,
    leaf: ctx.leaf,
    selection:
      ctx.selectedKeyframeIds[keyframe.id] === true ? ctx.selection : undefined,
  }
}

/**
 * Everything a keyframe track's dots and connectors do, handled once for the
 * track instead of by each dot: dragging (a keyframe, a connector or the
 * selection), clicking (the value popover, the easing popover), right-click
 * menus (keyframe, tween, track) and the popovers they open. The dots and
 * connectors are plain elements, found by `data-kf-index` and
 * `data-conn-index`; only the keyframe or connector whose popover is open
 * re-renders.
 *
 * Returns the nodes to render (popovers, menu) and what is open, for the
 * dots' `data-active`, the connectors' open state and the track's `.hl`.
 */
export function useKeyframeTrackGestures(
  container: HTMLDivElement | null,
  ctx: KeyframeTrackContext,
  trackMenuItems: () => IContextMenuItem[],
): {
  node: React.ReactNode
  activeKeyframeId: string | undefined
  openConnectorKeyframeId: string | undefined
  isTrackMenuOpen: boolean
} {
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  const keyframeById = (id: string | undefined) =>
    id === undefined
      ? undefined
      : ctx.track.data.keyframes.findIndex((kf) => kf.id === id)

  // --- the keyframe value popover ---

  const [valueKeyframeId, setValueKeyframeId] = useState<string>()
  const valueIndex = keyframeById(valueKeyframeId)
  const valueTarget =
    valueIndex !== undefined && valueIndex >= 0
      ? keyframeInTrack(ctx, valueIndex)
      : undefined
  const valuePopover = useKeyframeInlineEditorPopover(
    valueTarget
      ? [
          {
            type: 'primitiveProp',
            keyframe: valueTarget.keyframe,
            pathToProp: ctx.leaf.pathToProp,
            propConfig: ctx.leaf.propConf,
            sheetObject: ctx.leaf.sheetObject,
            trackId: ctx.leaf.trackId,
          },
        ]
      : null,
  )
  const toggleValuePopover = (
    event: MouseEvent,
    keyframeId: string,
    el: Element,
  ) => {
    if (valuePopover.isOpen && valueKeyframeId === keyframeId) {
      valuePopover.close('toggled')
    } else {
      setValueKeyframeId(keyframeId)
      valuePopover.open(event, el)
    }
  }

  // --- the connector's easing popover ---

  const [curveKeyframeId, setCurveKeyframeId] = useState<string>()
  const curveIndex = keyframeById(curveKeyframeId)
  const curveTarget =
    curveIndex !== undefined && curveIndex >= 0
      ? keyframeInTrack(ctx, curveIndex)
      : undefined
  const curvePopover = usePopover(
    () => {
      const rightDims = val(ctxRef.current.layoutP.rightDims)
      return {
        debugName: 'Connector',
        constraints: {
          minX: rightDims.screenX + POPOVER_MARGIN,
          maxX: rightDims.screenX + rightDims.width - POPOVER_MARGIN,
        },
      }
    },
    () =>
      curveTarget && curveTarget.track.data.keyframes[curveTarget.index + 1] ? (
        <SingleCurveEditorPopover
          {...curveTarget}
          closePopover={curvePopover.close}
        />
      ) : (
        <></>
      ),
  )

  // --- the tween name popover ---

  const [tweenKeyframeId, setTweenKeyframeId] = useState<string>()
  const tweenIndex = keyframeById(tweenKeyframeId)
  const tweenKeyframe =
    tweenIndex !== undefined && tweenIndex >= 0
      ? ctx.track.data.keyframes[tweenIndex]
      : undefined
  const tweenPopover = usePopover({debugName: 'TweenNamePopover'}, () => (
    <BasicPopover showPopoverEdgeTriangle>
      {tweenKeyframe ? (
        <TweenNameEditorPopover
          targets={[
            {
              sheetObject: ctx.leaf.sheetObject,
              trackId: ctx.leaf.trackId,
              keyframe: tweenKeyframe,
            },
          ]}
          onRequestClose={tweenPopover.close}
        />
      ) : null}
    </BasicPopover>
  ))
  const openTweenNameEditor = (keyframeId: string) => {
    const el = container?.querySelector(
      `[data-conn-index="${ctxRef.current.track.data.keyframes.findIndex(
        (kf) => kf.id === keyframeId,
      )}"]`,
    )
    if (!el) return
    const rect = el.getBoundingClientRect()
    setTweenKeyframeId(keyframeId)
    tweenPopover.open(
      {clientX: rect.left + rect.width / 2, clientY: rect.top},
      el,
    )
  }

  // --- dragging ---

  const dragRef = useRef<{kind: 'kf' | 'conn'; keyframeId: string}>(undefined)
  const onClickKeyframeRef =
    useRef<(e: MouseEvent, hit: Hit) => void>(undefined)
  onClickKeyframeRef.current = (event, hit) => {
    const target = keyframeInTrack(ctxRef.current, hit.index)
    if (!target) return
    selectSheetObjectInOutline(target.leaf.sheetObject)
    toggleValuePopover(event, target.keyframe.id, hit.el)
  }

  const dragOpts = useMemo<DragOpts>(
    () => ({
      debugName: 'KeyframeTrack/drag',
      keepTouchAction: true,
      onDragStart(event) {
        const hit = findHit(container, event.target)
        if (!hit) return false
        if (shouldDeferToDopeSheetMarqueeSelection(event)) return false
        const target = keyframeInTrack(ctxRef.current, hit.index)
        if (!target) return false
        dragRef.current = {kind: hit.kind, keyframeId: target.keyframe.id}
        return hit.kind === 'kf'
          ? keyframeDragHandlers(event, hit.el, target, (e) =>
              onClickKeyframeRef.current?.(e, hit),
            )
          : connectorDragHandlers(event, hit.el, target)
      },
    }),
    [container],
  )
  const [isDragging] = useDrag(container, dragOpts)

  const drag = isDragging ? dragRef.current : undefined
  const draggedIndex =
    drag?.kind === 'kf' ? (keyframeById(drag.keyframeId) ?? -1) : -1
  // Lock the frame stamp to the dragged keyframe rather than the pointer, so
  // it sits centred above the keyframe wherever in its hit zone it was grabbed.
  useLockFrameStampPosition(
    draggedIndex >= 0,
    draggedIndex >= 0 ? ctx.track.data.keyframes[draggedIndex].position : 0,
  )
  useCssCursorLock(
    drag?.kind === 'kf',
    'draggingPositionInSequenceEditor',
    'ew-resize',
  )
  useCssCursorLock(drag?.kind === 'conn', 'dragging', 'ew-resize')

  // --- right-click menus ---

  const menuHitRef = useRef<Hit | undefined>(undefined)
  useEffect(() => {
    if (!container) return
    // Runs before the menu's own listener (capture), so the menu knows what
    // was right-clicked.
    const onContextMenu = (event: MouseEvent) => {
      menuHitRef.current = findHit(container, event.target)
    }
    container.addEventListener('contextmenu', onContextMenu, true)
    return () =>
      container.removeEventListener('contextmenu', onContextMenu, true)
  }, [container])

  const [menuStatus, closeMenu] = useRequestContextMenu(container, {})
  const [, addContextMenu] = React.useContext(contextMenuShownContext)
  useEffect(() => {
    if (!menuStatus.isOpen) return
    return addContextMenu()
  }, [menuStatus.isOpen])

  const menuHit = menuStatus.isOpen ? menuHitRef.current : undefined
  const menuTarget = menuHit && keyframeInTrack(ctx, menuHit.index)
  const menu = !menuStatus.isOpen ? null : (
    <ContextMenu
      items={() =>
        !menuHit || !menuTarget
          ? trackMenuItems()
          : menuHit.kind === 'kf'
            ? keyframeMenuItems(menuTarget)
            : connectorMenuItems(menuTarget, () =>
                openTweenNameEditor(menuTarget.keyframe.id),
              )
      }
      displayName={
        !menuHit || !menuTarget
          ? 'Keyframe Track'
          : menuHit.kind === 'kf'
            ? 'Keyframe'
            : 'Tween'
      }
      clickPoint={menuStatus.event}
      onRequestClose={closeMenu}
    />
  )

  // A click on a connector opens its easing popover (a drag doesn't: the drag
  // blocks the click).
  useEffect(() => {
    if (!container) return
    const onClick = (event: MouseEvent) => {
      // `useDrag` (registered first) cancels the click that ends a drag.
      if (event.defaultPrevented) return
      const hit = findHit(container, event.target)
      if (!hit || hit.kind !== 'conn') return
      const target = keyframeInTrack(ctxRef.current, hit.index)
      if (!target) return
      selectSheetObjectInOutline(target.leaf.sheetObject)
      openCurveRef.current?.(event, target.keyframe.id, hit.el)
    }
    container.addEventListener('click', onClick)
    return () => container.removeEventListener('click', onClick)
  }, [container])
  const openCurveRef =
    useRef<(event: MouseEvent, keyframeId: string, el: Element) => void>(
      undefined,
    )
  openCurveRef.current = (event, keyframeId, el) => {
    if (curvePopover.isOpen && curveKeyframeId === keyframeId) {
      curvePopover.close('toggled')
    } else {
      setCurveKeyframeId(keyframeId)
      curvePopover.open(event, el)
    }
  }

  return {
    node: (
      <>
        {valuePopover.node}
        {curvePopover.node}
        {tweenPopover.node}
        {menu}
      </>
    ),
    activeKeyframeId: valuePopover.isOpen ? valueKeyframeId : undefined,
    openConnectorKeyframeId: curvePopover.isOpen ? curveKeyframeId : undefined,
    isTrackMenuOpen: menuStatus.isOpen && !menuHit,
  }
}

// --- keyframe drag ---

function keyframeDragHandlers(
  event: MouseEvent,
  node: HTMLElement,
  props: KeyframeInTrack,
  onClick: (event: MouseEvent) => void,
): ReturnType<DragOpts['onDragStart']> {
  const sheetStatePointer =
    getStudio()!.atomP.historic.coreByProject[
      props.leaf.sheetObject.address.projectId
    ].sheetsById[props.leaf.sheetObject.address.sheetId]

  const tracksByObject =
    valTracksByObjectForSheetVariant(
      sheetStatePointer,
      getStudioActiveSequenceVariant(props.leaf.sheetObject.sheet.address),
    ) ?? {}

  // Every keyframe is a snap target except this one and the selection it is
  // part of.
  snapToSome(
    collectSequenceEditorSnapPositions(tracksByObject, {
      sheetAddress: props.leaf.sheetObject.address,
      shouldIncludeKeyframe(keyframe, {trackId, objectKey}) {
        return (
          keyframe.id !== props.keyframe.id &&
          !(
            props.selection &&
            props.selection.byObjectKey[objectKey]?.byTrackId[trackId]
              ?.byKeyframeId[keyframe.id]
          )
        )
      },
    }),
  )

  if (props.selection) {
    const {selection, leaf} = props
    const handlers = selection
      .getDragHandlers({
        ...leaf.sheetObject.address,
        domNode: node,
        positionAtStartOfDrag: props.keyframe.position,
      })
      .onDragStart(event)

    // A click opens the keyframe's value popover, as without a selection.
    return (
      handlers && {
        ...handlers,
        onClick,
        onDragEnd: (...args) => {
          handlers.onDragEnd?.(...args)
          snapToNone()
        },
      }
    )
  }

  const toUnitSpace = val(props.layoutP.scaledSpace.toUnitSpace)
  let tempTransaction: CommitOrDiscard | undefined

  return {
    onDrag(dx, dy, event) {
      const original = props.track.data.keyframes[props.index]
      const newPosition = clampSequenceEditorPosition(
        DopeSnap.checkIfMouseEventSnapToPos(event, {ignore: node}) ??
          original.position + toUnitSpace(dx),
        val(props.layoutP.sheet),
      )

      tempTransaction?.discard()
      tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
        stateEditors.coreByProject.historic.sheetsById.sequence.replaceKeyframes(
          {
            ...props.leaf.sheetObject.address,
            trackId: props.leaf.trackId,
            keyframes: [{...original, position: newPosition}],
            snappingFunction: getStudioSequence(val(props.layoutP.sheet))
              .closestGridPosition,
            sequenceVariant: getStudioTrackSequenceVariant(
              props.leaf.sheetObject,
              props.leaf.trackId,
            ),
          },
        )
      })
    },
    onDragEnd(dragHappened) {
      if (dragHappened) {
        tempTransaction?.commit()
      } else {
        tempTransaction?.discard()
      }
      snapToNone()
    },
    onClick,
  }
}

// --- connector drag: moves both of its keyframes ---

function connectorDragHandlers(
  event: MouseEvent,
  node: HTMLElement,
  props: KeyframeInTrack,
): ReturnType<DragOpts['onDragStart']> {
  if (props.selection) {
    return props.selection
      .getDragHandlers({
        ...props.leaf.sheetObject.address,
        domNode: node,
        positionAtStartOfDrag: props.keyframe.position,
      })
      .onDragStart(event)
  }

  const sequence = getStudioSequence(val(props.layoutP.sheet))
  const toUnitSpace = val(props.layoutP.scaledSpace.toUnitSpace)
  const next = props.track.data.keyframes[props.index + 1]
  let tempTransaction: CommitOrDiscard | undefined

  return {
    onDrag(dx) {
      tempTransaction?.discard()
      tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
        stateEditors.coreByProject.historic.sheetsById.sequence.transformKeyframes(
          {
            ...props.leaf.sheetObject.address,
            trackId: props.leaf.trackId,
            keyframeIds: [props.keyframe.id, next.id],
            translate: toUnitSpace(dx),
            scale: 1,
            origin: 0,
            snappingFunction: sequence.closestGridPosition,
          },
        )
      })
    },
    onDragEnd(dragHappened) {
      if (dragHappened) {
        tempTransaction?.commit()
      } else {
        tempTransaction?.discard()
      }
    },
  }
}

// --- menus ---

function copyCallback(
  props: KeyframeInTrack,
  ownKeyframes: Keyframe[],
): IContextMenuItem {
  const copyableKeyframes = copyableKeyframesFromSelection(
    props.leaf.sheetObject.address.projectId,
    props.leaf.sheetObject.address.sheetId,
    props.selection,
  )
  return {
    type: 'normal',
    label: copyableKeyframes.length > 0 ? 'Copy (selection)' : 'Copy',
    callback: () => {
      getStudio()!.transaction((api) => {
        api.stateEditors.studio.ahistoric.setClipboardKeyframes(
          copyableKeyframes.length > 0
            ? copyableKeyframes
            : ownKeyframes.map((keyframe) => ({
                keyframe,
                pathToProp: props.leaf.pathToProp,
              })),
        )
      })
    },
  }
}

function keyframeMenuItems(props: KeyframeInTrack): IContextMenuItem[] {
  return [
    copyCallback(props, [props.keyframe]),
    {
      type: 'normal',
      label: props.selection !== undefined ? 'Delete (selection)' : 'Delete',
      callback: () => {
        if (props.selection) {
          props.selection.delete()
        } else {
          getStudio()!.transaction(({stateEditors}) => {
            stateEditors.coreByProject.historic.sheetsById.sequence.deleteKeyframes(
              {
                ...props.leaf.sheetObject.address,
                keyframeIds: [props.keyframe.id],
                trackId: props.leaf.trackId,
                sequenceVariant: getStudioTrackSequenceVariant(
                  props.leaf.sheetObject,
                  props.leaf.trackId,
                ),
              },
            )
          })
        }
      },
    },
  ]
}

function connectorMenuItems(
  props: KeyframeInTrack,
  openTweenNameEditor: () => void,
): IContextMenuItem[] {
  const cur = props.keyframe
  const next = props.track.data.keyframes[props.index + 1]
  if (!next) return []

  const tweenNameMenuItems: IContextMenuItem[] = cur.tweenLabel
    ? [
        {
          type: 'normal',
          label: 'Edit tween name',
          callback: openTweenNameEditor,
        },
        {
          type: 'normal',
          label: 'Clear tween name',
          callback: () => {
            getStudio().transaction(({stateEditors}) => {
              stateEditors.coreByProject.historic.sheetsById.sequence.setTweenLabel(
                {
                  ...props.leaf.sheetObject.address,
                  trackId: props.leaf.trackId,
                  keyframeId: cur.id,
                  tweenLabel: undefined,
                },
              )
            })
          },
        },
      ]
    : [{type: 'normal', label: 'Name tween', callback: openTweenNameEditor}]

  return [
    ...tweenNameMenuItems,
    copyCallback(props, [cur, next]),
    {
      type: 'normal',
      label: props.selection ? 'Delete (selection)' : 'Delete',
      callback: () => {
        if (props.selection) {
          props.selection.delete()
        } else {
          getStudio().transaction(({stateEditors}) => {
            stateEditors.coreByProject.historic.sheetsById.sequence.deleteKeyframes(
              {
                ...props.leaf.sheetObject.address,
                keyframeIds: [cur.id, next.id],
                trackId: props.leaf.trackId,
              },
            )
          })
        }
      },
    },
  ]
}

// --- the easing popover's content ---

const SingleCurveEditorPopover: React.FC<
  KeyframeInTrack & {
    closePopover: (reason: string) => void
    /** Set by `PopoverPositioner`, which places the popover. */
    ref?: React.Ref<HTMLDivElement>
    style?: React.CSSProperties
  }
> = ({ref, style, ...props}) => {
  const {index, track, selection} = props
  const cur = track.data.keyframes[index]
  const next = track.data.keyframes[index + 1]
  const address = props.leaf.sheetObject.address

  const selectedConnections = usePrism(
    () =>
      selectedKeyframeConnections(
        address.projectId,
        address.sheetId,
        selection,
      ).getValue(),
    [address, selection],
  )

  const curveConnection: KeyframeConnectionWithAddress = {
    left: cur,
    right: next,
    trackId: props.leaf.trackId,
    ...address,
  }

  return (
    <BasicPopover ref={ref} style={style}>
      <CurveEditorPopover
        curveConnection={curveConnection}
        additionalConnections={selectedConnections}
        unit={isSheetInPageMode(props.leaf.sheetObject.sheet) ? '%' : 's'}
        onRequestClose={props.closePopover}
      />
    </BasicPopover>
  )
}
