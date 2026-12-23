import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import React, {useEffect, useMemo} from 'react'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {getSequenceVariantOwningTrackInSheetState} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import EasingEditor from './EasingEditor'
import type {CubicBezierHandles, Easing} from './shared'
import {jsonEqual} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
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
      curve={curveOfConnection(curveConnection)}
      otherEasings={otherEasings}
      hasMultipleValues={otherEasings.some(
        (other) => !jsonEqual(other, easing),
      )}
      applyEasing={(easing) => setEasing(allConnections, easing)}
      onRequestClose={props.onRequestClose}
    />
  )
}

export default CurveEditorPopover

function easingOfConnection(connection: KeyframeConnectionWithAddress): Easing {
  const {type, ease} = connection.left
  if (type === 'hold') return 'hold'
  return ease ?? curveOfConnection(connection)
}

/** Kept by the keyframes while they hold, or have a spring or bounce. */
function curveOfConnection({
  left,
  right,
}: KeyframeConnectionWithAddress): CubicBezierHandles {
  return [left.handles[2], left.handles[3], right.handles[0], right.handles[1]]
}

/** Sets an easing on tweens. */
function setEasing(
  connections: Array<KeyframeConnectionWithAddress>,
  easing: Easing,
): CommitOrDiscard {
  return getStudio().tempTransaction(({stateEditors}) => {
    const {setHandlesForKeyframe, setKeyframeType, setKeyframeEase} =
      stateEditors.coreByProject.historic.sheetsById.sequence

    for (const connection of connections) {
      const {projectId, sheetId, objectKey, trackId, left, right} = connection
      const track = {
        projectId,
        sheetId,
        objectKey,
        trackId,
        sequenceVariant: sequenceVariantOf(connection),
      }
      if (easing === 'hold') {
        setKeyframeType({...track, keyframeId: left.id, keyframeType: 'hold'})
      } else if (Array.isArray(easing)) {
        const [x1, y1, x2, y2] = easing
        setHandlesForKeyframe({...track, keyframeId: left.id, start: [x1, y1]})
        setHandlesForKeyframe({...track, keyframeId: right.id, end: [x2, y2]})
        setKeyframeType({...track, keyframeId: left.id, keyframeType: 'bezier'})
      } else {
        setKeyframeEase({...track, keyframeId: left.id, ease: easing})
      }
    }
  })
}

function sequenceVariantOf({
  projectId,
  sheetId,
  objectKey,
  trackId,
}: KeyframeConnectionWithAddress): SequenceVariantId {
  const active = getStudioActiveSequenceVariant({projectId, sheetId})
  return (
    getSequenceVariantOwningTrackInSheetState(
      val(
        getStudio().atomP.historic.coreByProject[projectId].sheetsById[sheetId],
      ),
      objectKey,
      trackId,
      active,
    ) ?? active
  )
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
