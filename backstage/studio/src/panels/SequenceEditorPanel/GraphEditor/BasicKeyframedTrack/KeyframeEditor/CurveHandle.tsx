import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {val} from '@unseenco/backstage/dataverse'
import {clamp} from 'lodash-es'
import {valueInProp} from '@unseenco/backstage-shared/propTypes/utils'
import React, {useMemo, useRef} from 'react'
import styles from './KeyframeEditor.module.css'
import {transformBox} from './Curve'
import type KeyframeEditor from './KeyframeEditor'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

type Which = 'left' | 'right'

type IProps = Parameters<typeof KeyframeEditor>[0] & {which: Which}

const CurveHandle: React.FC<IProps> = (props) => {
  const [ref, node] = useRefAndState<SVGCircleElement | null>(null)

  const {index, trackData} = props
  const cur = trackData.keyframes[index]
  const next = trackData.keyframes[index + 1]

  const [contextMenu] = useOurContextMenu(node, props)
  const isDragging = useOurDrags(node, props)

  const posInDiffSpace =
    props.which === 'left' ? cur.handles[2] : next.handles[0]

  const posInUnitSpace =
    cur.position + (next.position - cur.position) * posInDiffSpace

  const valInDiffSpace =
    props.which === 'left' ? cur.handles[3] : next.handles[1]

  const curValue = props.isScalar
    ? (valueInProp(cur.value, props.propConfig) as number)
    : 0
  const nextValue = props.isScalar
    ? (valueInProp(next.value, props.propConfig) as number)
    : 1

  const value = curValue + (nextValue - curValue) * valInDiffSpace

  const valInExtremumSpace = props.extremumSpace.fromValueSpace(value)

  const heightInExtremumSpace =
    valInExtremumSpace -
    props.extremumSpace.fromValueSpace(
      props.which === 'left' ? curValue : nextValue,
    )

  const lineTransform = transformBox(
    props.which === 'left' ? cur.position : next.position,
    props.extremumSpace.fromValueSpace(
      props.which === 'left' ? curValue : nextValue,
    ),
    posInUnitSpace - (props.which === 'left' ? cur.position : next.position),
    heightInExtremumSpace,
  )

  return (
    <g>
      <path
        className={styles.handleLine}
        d="M 0 0 L 1 1"
        style={{
          transform: lineTransform,
        }}
      />
      <circle
        ref={ref}
        className={styles.hit}
        style={{
          // @ts-ignore
          cx: `calc(var(--unitSpaceToScaledSpaceMultiplier) * ${posInUnitSpace} * 1px)`,
          cy: `calc((var(--graphEditorVerticalSpace) - var(--graphEditorVerticalSpace) * ${valInExtremumSpace}) * 1px)`,
        }}
      />
      <circle
        className={styles.knob}
        data-active={isDragging ? '' : undefined}
        style={{
          // @ts-ignore
          cx: `calc(var(--unitSpaceToScaledSpaceMultiplier) * ${posInUnitSpace} * 1px)`,
          cy: `calc((var(--graphEditorVerticalSpace) - var(--graphEditorVerticalSpace) * ${valInExtremumSpace}) * 1px)`,
        }}
      />
      {contextMenu}
    </g>
  )
}

export default CurveHandle

function useOurDrags(node: SVGCircleElement | null, props: IProps): boolean {
  const propsRef = useRef(props)
  propsRef.current = props

  const handlers = useMemo<Parameters<typeof useDrag>[1]>(() => {
    return {
      debugName: 'CurveHandler/useOurDrags',
      lockCSSCursorTo: 'move',
      onDragStart() {
        let tempTransaction: CommitOrDiscard | undefined

        const propsAtStartOfDrag = propsRef.current

        const scaledToUnitSpace = val(
          propsAtStartOfDrag.layoutP.scaledSpace.toUnitSpace,
        )
        const verticalToExtremumSpace = val(
          propsAtStartOfDrag.layoutP.graphEditorVerticalSpace.toExtremumSpace,
        )

        const unlockExtremums = propsAtStartOfDrag.extremumSpace.lock()

        return {
          onDrag(dxInScaledSpace, dy) {
            if (tempTransaction) {
              tempTransaction.discard()
              tempTransaction = undefined
            }

            const {index, trackData} = propsAtStartOfDrag
            const cur = trackData.keyframes[index]
            const next = trackData.keyframes[index + 1]

            const dPosInUnitSpace = scaledToUnitSpace(dxInScaledSpace)
            let dPosInKeyframeDiffSpace =
              dPosInUnitSpace / (next.position - cur.position)

            const dyInVerticalSpace = -dy
            const dYInExtremumSpace = verticalToExtremumSpace(dyInVerticalSpace)

            const dYInValueSpace =
              propsAtStartOfDrag.extremumSpace.deltaToValueSpace(
                dYInExtremumSpace,
              )

            const curValue = props.isScalar
              ? (valueInProp(cur.value, props.propConfig) as number)
              : 0
            const nextValue = props.isScalar
              ? (valueInProp(next.value, props.propConfig) as number)
              : 1
            const dyInKeyframeDiffSpace =
              dYInValueSpace / (nextValue - curValue)

            if (propsAtStartOfDrag.which === 'left') {
              const handleX = clamp(
                cur.handles[2] + dPosInKeyframeDiffSpace,
                0,
                1,
              )
              const handleY = cur.handles[3] + dyInKeyframeDiffSpace

              tempTransaction = getStudio()!.tempTransaction(
                ({stateEditors}) => {
                  stateEditors.coreByProject.historic.sheetsById.sequence.replaceKeyframes(
                    {
                      ...propsAtStartOfDrag.sheetObject.address,
                      snappingFunction: getStudioSequence(
                        val(propsAtStartOfDrag.layoutP.sheet),
                      ).closestGridPosition,
                      trackId: propsAtStartOfDrag.trackId,
                      keyframes: [
                        {
                          ...cur,
                          handles: [
                            cur.handles[0],
                            cur.handles[1],
                            handleX,
                            handleY,
                          ],
                        },
                      ],
                    },
                  )
                },
              )
            } else {
              const handleX = clamp(
                next.handles[0] + dPosInKeyframeDiffSpace,
                0,
                1,
              )
              const handleY = next.handles[1] + dyInKeyframeDiffSpace

              tempTransaction = getStudio()!.tempTransaction(
                ({stateEditors}) => {
                  stateEditors.coreByProject.historic.sheetsById.sequence.replaceKeyframes(
                    {
                      ...propsAtStartOfDrag.sheetObject.address,
                      trackId: propsAtStartOfDrag.trackId,
                      snappingFunction: getStudioSequence(
                        val(propsAtStartOfDrag.layoutP.sheet),
                      ).closestGridPosition,
                      keyframes: [
                        {
                          ...next,
                          handles: [
                            handleX,
                            handleY,
                            next.handles[2],
                            next.handles[3],
                          ],
                        },
                      ],
                    },
                  )
                },
              )
            }
          },
          onDragEnd(dragHappened) {
            unlockExtremums()
            if (dragHappened) {
              if (tempTransaction) {
                tempTransaction.commit()
              }
            } else {
              if (tempTransaction) {
                tempTransaction.discard()
              }
            }
          },
        }
      },
    }
  }, [])

  const [isDragging] = useDrag(node, handlers)
  return isDragging
}

function useOurContextMenu(node: SVGCircleElement | null, props: IProps) {
  return useContextMenu(node, {
    menuItems: () => {
      return [
        {
          type: 'normal',
          label: 'Delete',
          callback: () => {
            getStudio()!.transaction(({stateEditors}) => {
              stateEditors.coreByProject.historic.sheetsById.sequence.deleteKeyframes(
                {
                  ...props.sheetObject.address,
                  keyframeIds: [props.keyframe.id],
                  trackId: props.trackId,
                },
              )
            })
          },
        },
      ]
    },
  })
}
