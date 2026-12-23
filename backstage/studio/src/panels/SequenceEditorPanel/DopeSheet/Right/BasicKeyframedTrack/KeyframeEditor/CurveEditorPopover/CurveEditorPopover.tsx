import {Atom, prism} from '@unseenco/backstage/dataverse'
import React, {useEffect, useMemo} from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import EasingEditor from './EasingEditor'
import type {CubicBezierHandles} from './shared'
import type {KeyframeConnectionWithAddress} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selections'

type ICurveEditorPopoverProps = {
  /**
   * Called when user hits enter/escape
   */
  onRequestClose: (reason: string) => void

  curveConnection: KeyframeConnectionWithAddress
  additionalConnections: Array<KeyframeConnectionWithAddress>
  /** Of positions on the sequence. Seconds when left out. */
  unit?: string
}

/** Edits the easing of one or more tweens between keyframes. */
const CurveEditorPopover: React.FC<ICurveEditorPopoverProps> = (props) => {
  const {curveConnection, additionalConnections} = props
  const allConnections = useMemo(
    () => [curveConnection, ...additionalConnections],
    [curveConnection, ...additionalConnections],
  )
  useEffect(() => getLock(allConnections), [])

  const easing = easingOfConnection(curveConnection)
  const otherEasings = additionalConnections.map(easingOfConnection)

  return (
    <EasingEditor
      range={[curveConnection.left.position, curveConnection.right.position]}
      unit={props.unit}
      easing={easing}
      isHold={
        !!curveConnection.left.type && curveConnection.left.type !== 'bezier'
      }
      otherEasings={otherEasings}
      hasMultipleValues={otherEasings.some((other) =>
        other.some((v, i) => v !== easing[i]),
      )}
      applyEasing={(handles) =>
        handles === null
          ? transactionSetHold(allConnections)
          : transactionSetCubicBezier(allConnections, handles)
      }
      onRequestClose={props.onRequestClose}
    />
  )
}

export default CurveEditorPopover

function easingOfConnection({
  left,
  right,
}: KeyframeConnectionWithAddress): CubicBezierHandles {
  return [left.handles[2], left.handles[3], right.handles[0], right.handles[1]]
}

function transactionSetCubicBezier(
  keyframeConnections: Array<KeyframeConnectionWithAddress>,
  handles: CubicBezierHandles,
): CommitOrDiscard {
  return getStudio().tempTransaction(({stateEditors}) => {
    const {setHandlesForKeyframe, setKeyframeType: setKeyframeType} =
      stateEditors.coreByProject.historic.sheetsById.sequence

    for (const {
      projectId,
      sheetId,
      objectKey,
      trackId,
      left,
      right,
    } of keyframeConnections) {
      setHandlesForKeyframe({
        projectId,
        sheetId,
        objectKey,
        trackId,
        keyframeId: left.id,
        start: [handles[0], handles[1]],
      })
      setHandlesForKeyframe({
        projectId,
        sheetId,
        objectKey,
        trackId,
        keyframeId: right.id,
        end: [handles[2], handles[3]],
      })
      setKeyframeType({
        projectId,
        sheetId,
        objectKey,
        trackId,
        keyframeId: left.id,
        keyframeType: 'bezier',
      })
    }
  })
}

function transactionSetHold(
  keyframeConnections: Array<KeyframeConnectionWithAddress>,
): CommitOrDiscard {
  return getStudio().tempTransaction(({stateEditors}) => {
    const {setKeyframeType: setKeyframeType} =
      stateEditors.coreByProject.historic.sheetsById.sequence

    for (const {
      projectId,
      sheetId,
      objectKey,
      trackId,
      left,
    } of keyframeConnections) {
      setKeyframeType({
        projectId,
        sheetId,
        objectKey,
        trackId,
        keyframeId: left.id,
        keyframeType: 'hold',
      })
    }
  })
}

const {isCurveEditorOpenD, isConnectionEditingInCurvePopover, getLock} =
  (() => {
    const connectionsInCurvePopoverEdit = new Atom<
      Array<KeyframeConnectionWithAddress>
    >([])

    return {
      getLock(connections: Array<KeyframeConnectionWithAddress>) {
        connectionsInCurvePopoverEdit.set(connections)

        return function unlock() {
          connectionsInCurvePopoverEdit.set([])
        }
      },
      isCurveEditorOpenD: prism(() => {
        return connectionsInCurvePopoverEdit.prism.getValue().length > 0
      }),
      // must be run in a prism
      isConnectionEditingInCurvePopover(con: KeyframeConnectionWithAddress) {
        prism.ensurePrism()
        return connectionsInCurvePopoverEdit.prism
          .getValue()
          .some(
            ({left, right}) =>
              con.left.id === left.id && con.right.id === right.id,
          )
      },
    }
  })()

export {isCurveEditorOpenD, isConnectionEditingInCurvePopover}
