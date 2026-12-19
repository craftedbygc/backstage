import React, {useMemo, useRef} from 'react'
import styled from 'styled-components'

import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import type {DragOpts} from '@unseenco/backstage/studio/uiComponents/useDrag'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {val} from '@unseenco/backstage/dataverse'
import {useLockFrameStampPosition} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'

import type {ISingleKeyframeEditorProps} from './singleKeyframeEditorTypes'
import {absoluteDims} from '@unseenco/backstage/studio/utils/absoluteDims'
import {useLogger} from '@unseenco/backstage/studio/uiComponents/useLogger'
import type {ILogger} from '@unseenco/backstage-shared/logger'
import {copyableKeyframesFromSelection} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selections'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import {
  collectSequenceEditorSnapPositions,
  snapToNone,
  snapToSome,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/KeyframeSnapTarget'
import {useKeyframeInlineEditorPopover} from './useSingleKeyframeInlineEditorPopover'
import usePresence, {
  PresenceFlag,
} from '@unseenco/backstage/studio/uiComponents/usePresence'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
  getStudioTrackSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {clampSequenceEditorPosition} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequenceEditLimits'
import {valTracksByObjectForSheetVariant} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {shouldDeferToDopeSheetMarqueeSelection} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/shouldDeferToDopeSheetMarqueeSelection'
import {singleKeyframeEditorPropsAreEqual} from './keyframeDopeSheetVisualEqual'

export const DOT_SIZE_PX = 6
const DOT_HOVER_SIZE_PX = DOT_SIZE_PX + 2

const dotTheme = {
  normalColor:
    'var(--sequencer-kf-dot-normal, var(--studio-legacy-accent-soft))',
  selectedColor: 'var(--sequencer-kf-dot-selected, #F2C95C)',
  inlineEditorOpenColor: 'var(--sequencer-kf-dot-inline-open, #FCF3DC)',
  selectedAndInlineEditorOpenColor:
    'var(--sequencer-kf-dot-selected-inline-open, var(--studio-accent-soft-tint))',
}

const selectBackgroundForDiamond = ({
  isSelected,
  isInlineEditorPopoverOpen,
}: IDiamond) => {
  if (isSelected && isInlineEditorPopoverOpen) {
    return dotTheme.inlineEditorOpenColor
  } else if (isSelected) {
    return dotTheme.selectedColor
  } else if (isInlineEditorPopoverOpen) {
    return dotTheme.selectedAndInlineEditorOpenColor
  } else {
    return dotTheme.normalColor
  }
}

type IDiamond = {
  isSelected: boolean
  isInlineEditorPopoverOpen: boolean
  flag: PresenceFlag | undefined
}

function diamondVisualStyle({
  isSelected,
  isInlineEditorPopoverOpen,
  flag,
}: IDiamond): React.CSSProperties {
  return {
    background: selectBackgroundForDiamond({
      isSelected,
      isInlineEditorPopoverOpen,
      flag,
    }),
    ...(flag === PresenceFlag.Primary
      ? {outline: '2px solid white'}
      : undefined),
  }
}

/** The keyframe diamond ◆ */
const Diamond = styled.div`
  position: absolute;
  ${absoluteDims(DOT_SIZE_PX)}

  transform: rotateZ(45deg);

  z-index: 1;
  pointer-events: none;
`

const Square = styled.div`
  position: absolute;
  ${absoluteDims(DOT_SIZE_PX * 1.5)}

  z-index: 1;
  pointer-events: none;
`

const HitZone = styled.div`
  z-index: 1;
  cursor: ew-resize;

  position: absolute;
  ${absoluteDims(12)};
  ${pointerEventsAutoInNormalMode};

  & + ${Diamond} {
    ${absoluteDims(DOT_SIZE_PX)}
  }

  &:hover + ${Diamond} {
    ${absoluteDims(DOT_HOVER_SIZE_PX)}
  }

  &[data-inline-editor-open=''] + ${Diamond} {
    ${absoluteDims(DOT_HOVER_SIZE_PX)}
  }
`

type ISingleKeyframeDotProps = ISingleKeyframeEditorProps

/** The ◆ you can grab onto in "keyframe editor" (aka "dope sheet" in other programs) */
const SingleKeyframeDot: React.VFC<ISingleKeyframeDotProps> = React.memo(
  (props) => {
    const logger = useLogger('SingleKeyframeDot', props.keyframe.id)
    const presence = usePresence(props.itemKey)
    const [ref, node] = useRefAndState<HTMLDivElement | null>(null)

    const [contextMenu] = useSingleKeyframeContextMenu(node, logger, props)
    const {
      node: inlineEditorPopover,
      toggle: toggleEditor,
      isOpen: isInlineEditorPopoverOpen,
    } = useKeyframeInlineEditorPopover([
      {
        type: 'primitiveProp',
        keyframe: props.keyframe,
        pathToProp: props.leaf.pathToProp,
        propConfig: props.leaf.propConf,
        sheetObject: props.leaf.sheetObject,
        trackId: props.leaf.trackId,
      },
    ])
    const [isDragging] = useDragForSingleKeyframeDot(node, props, {
      onClickFromDrag(dragStartEvent) {
        selectSheetObjectInOutline(props.leaf.sheetObject)
        toggleEditor(dragStartEvent, ref.current!)
      },
    })

    const showDiamond = !props.keyframe.type || props.keyframe.type === 'bezier'

    return (
      <>
        <HitZone
          ref={ref}
          data-inline-editor-open={isInlineEditorPopoverOpen ? '' : undefined}
          {...presence.attrs}
        />
        {showDiamond ? (
          <Diamond
            style={diamondVisualStyle({
              isSelected: !!props.selection,
              isInlineEditorPopoverOpen,
              flag: presence.flag,
            })}
          />
        ) : (
          <Square
            style={diamondVisualStyle({
              isSelected: !!props.selection,
              isInlineEditorPopoverOpen,
              flag: presence.flag,
            })}
          />
        )}
        {inlineEditorPopover}
        {contextMenu}
      </>
    )
  },
  singleKeyframeEditorPropsAreEqual,
)

SingleKeyframeDot.displayName = 'SingleKeyframeDot'

export default SingleKeyframeDot

function useSingleKeyframeContextMenu(
  target: HTMLDivElement | null,
  logger: ILogger,
  props: ISingleKeyframeDotProps,
) {
  return useContextMenu(target, {
    displayName: 'Keyframe',
    menuItems: () => {
      const copyableKeyframes = copyableKeyframesFromSelection(
        props.leaf.sheetObject.address.projectId,
        props.leaf.sheetObject.address.sheetId,
        props.selection,
      )

      return [
        {
          type: 'normal',
          label: copyableKeyframes.length > 0 ? 'Copy (selection)' : 'Copy',
          callback: () => {
            if (copyableKeyframes.length > 0) {
              getStudio!().transaction((api) => {
                api.stateEditors.studio.ahistoric.setClipboardKeyframes(
                  copyableKeyframes,
                )
              })
            } else {
              getStudio!().transaction((api) => {
                api.stateEditors.studio.ahistoric.setClipboardKeyframes([
                  {keyframe: props.keyframe, pathToProp: props.leaf.pathToProp},
                ])
              })
            }
          },
        },
        {
          type: 'normal',
          label:
            props.selection !== undefined ? 'Delete (selection)' : 'Delete',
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
    },
    onOpen() {
      logger._debug('Show keyframe', props)
    },
  })
}

function useDragForSingleKeyframeDot(
  node: HTMLDivElement | null,
  props: ISingleKeyframeDotProps,
  options: {
    /**
     * hmm: this is a hack so we can actually receive the
     * {@link MouseEvent} from the drag event handler and use
     * it for positioning the popup.
     */
    onClickFromDrag(dragStartEvent: MouseEvent): void
  },
): [isDragging: boolean] {
  const propsRef = useRef(props)
  propsRef.current = props

  const {onClickFromDrag} = options

  const useDragOpts = useMemo<DragOpts>(() => {
    return {
      debugName: 'KeyframeDot/useDragKeyframe',
      onDragStart(event) {
        if (shouldDeferToDopeSheetMarqueeSelection(event)) {
          return false
        }
        const props = propsRef.current

        const sheetStatePointer =
          getStudio()!.atomP.historic.coreByProject[
            props.leaf.sheetObject.address.projectId
          ].sheetsById[props.leaf.sheetObject.address.sheetId]

        const tracksByObject =
          valTracksByObjectForSheetVariant(
            sheetStatePointer,
            getStudioActiveSequenceVariant(
              props.leaf.sheetObject.sheet.address,
            ),
          ) ?? {}

        const snapPositions = collectSequenceEditorSnapPositions(
          tracksByObject,
          {
            // Calculate all the valid snap positions in the sequence editor,
            // excluding this keyframe, and any selection it is part of.
            shouldIncludeKeyframe(keyframe, {trackId, objectKey}) {
              return (
                // we exclude this keyframe from being a snap target
                keyframe.id !== props.keyframe.id &&
                !(
                  // if the current dragged keyframe is in the selection,
                  (
                    props.selection &&
                    // then we exclude it and all other keyframes in the selection from being snap targets
                    props.selection.byObjectKey[objectKey]?.byTrackId[trackId]
                      ?.byKeyframeId[keyframe.id]
                  )
                )
              )
            },
          },
        )

        snapToSome(snapPositions)

        if (props.selection) {
          const {selection, leaf} = props
          const {sheetObject} = leaf
          const handlers = selection
            .getDragHandlers({
              ...sheetObject.address,
              domNode: node!,
              positionAtStartOfDrag:
                props.track.data.keyframes[props.index].position,
            })
            .onDragStart(event)

          // this opens the regular inline keyframe editor on click.
          // in the future, we may want to show an multi-editor, like in the
          // single tween editor, so that selected keyframes' values can be changed
          // together
          return (
            handlers && {
              ...handlers,
              onClick: onClickFromDrag,
              onDragEnd: (...args) => {
                handlers.onDragEnd?.(...args)
                snapToNone()
              },
            }
          )
        }

        const propsAtStartOfDrag = props
        const toUnitSpace = val(
          propsAtStartOfDrag.layoutP.scaledSpace.toUnitSpace,
        )

        let tempTransaction: CommitOrDiscard | undefined

        return {
          onDrag(dx, dy, event) {
            const original =
              propsAtStartOfDrag.track.data.keyframes[propsAtStartOfDrag.index]
            const newPosition = clampSequenceEditorPosition(
              DopeSnap.checkIfMouseEventSnapToPos(event, {
                ignore: node,
              }) ?? original.position + toUnitSpace(dx),
              val(propsAtStartOfDrag.layoutP.sheet),
            )

            tempTransaction?.discard()
            tempTransaction = undefined
            tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
              stateEditors.coreByProject.historic.sheetsById.sequence.replaceKeyframes(
                {
                  ...propsAtStartOfDrag.leaf.sheetObject.address,
                  trackId: propsAtStartOfDrag.leaf.trackId,
                  keyframes: [{...original, position: newPosition}],
                  snappingFunction: getStudioSequence(
                    val(propsAtStartOfDrag.layoutP.sheet),
                  ).closestGridPosition,
                  sequenceVariant: getStudioTrackSequenceVariant(
                    propsAtStartOfDrag.leaf.sheetObject,
                    propsAtStartOfDrag.leaf.trackId,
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
          onClick(ev) {
            onClickFromDrag(ev)
          },
        }
      },
    }
  }, [onClickFromDrag])

  const [isDragging] = useDrag(node, useDragOpts)

  // Lock frame stamp to the current position of the dragged keyframe instead of
  // the mouse position, so that it appears centered above the keyframe even
  // regardless of where in the hit zone of the keyframe the mouse is located.
  useLockFrameStampPosition(isDragging, props.keyframe.position)
  useCssCursorLock(isDragging, 'draggingPositionInSequenceEditor', 'ew-resize')

  return [isDragging]
}
