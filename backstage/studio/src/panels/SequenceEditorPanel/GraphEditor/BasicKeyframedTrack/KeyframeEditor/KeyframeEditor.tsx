import type {
  Keyframe,
  BasicKeyframedTrack,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {
  SequenceTrackId,
  StudioSheetItemKey,
} from '@unseenco/backstage-shared/utils/ids'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React from 'react'
import {useVal} from '@unseenco/backstage/react'
import {valueInProp} from '@unseenco/backstage-shared/propTypes/utils'
import {SEQUENCE_EDITOR_CONTENT_WIDTH} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/sequenceEditorLayoutConstants'
import {transformBox} from './Curve'
import type {graphEditorColors} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/GraphEditor'
import type {ExtremumSpace} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/BasicKeyframedTrack/BasicKeyframedTrack'
import styles from './KeyframeEditor.module.css'
import Curve from './Curve'
import CurveHandle from './CurveHandle'
import GraphEditorDotScalar from './GraphEditorDotScalar'
import GraphEditorDotNonScalar from './GraphEditorDotNonScalar'
import GraphEditorNonScalarDash from './GraphEditorNonScalarDash'
import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'

const noConnector = <></>

type IKeyframeEditorProps = {
  index: number
  keyframe: Keyframe
  trackData: BasicKeyframedTrack
  itemKey: StudioSheetItemKey
  layoutP: Pointer<SequenceEditorPanelLayout>
  trackId: SequenceTrackId
  sheetObject: SheetObject
  pathToProp: PathToProp
  extremumSpace: ExtremumSpace
  isScalar: boolean
  color: keyof typeof graphEditorColors
  propConfig: PropTypeConfig_AllSimples
  /** This key is in the sequencer's keyframe selection. */
  isSelected: boolean
  /** The next key is. A segment shows its handles when either end is. */
  nextIsSelected: boolean
}

const KeyframeEditor: React.FC<IKeyframeEditorProps> = (props) => {
  const {index, trackData, isScalar, isSelected, nextIsSelected} = props
  const cur = trackData.keyframes[index]
  const next = trackData.keyframes[index + 1]

  const connected = cur.connectedRight && !!next
  const shouldShowCurve = connected && next.value !== cur.value
  const fromUnitSpace = useVal(props.layoutP.scaledSpace.fromUnitSpace)
  // Past the last key the value holds: a dashed line to the end of the range.
  const holdTransform =
    !next && isScalar
      ? transformBox(
          cur.position,
          props.extremumSpace.fromValueSpace(
            valueInProp(cur.value, props.propConfig) as number,
          ),
          Math.max(
            0,
            SEQUENCE_EDITOR_CONTENT_WIDTH - fromUnitSpace(cur.position),
          ) / (fromUnitSpace(1) || 1),
          0,
        )
      : undefined

  // A segment: the curve to the next key, its handles, and this key. The
  // handles show only while the segment is hovered (see `segmentHover`) or
  // either end is selected; the CSS decides.
  return (
    <g
      className={styles.seg}
      data-ge-seg=""
      data-sel={isSelected || (connected && nextIsSelected) ? '' : undefined}
    >
      {shouldShowCurve ? (
        <>
          <Curve {...props} />
          {(!cur.type || cur.type === 'bezier') && !cur.ease && (
            <g className={styles.handles}>
              <CurveHandle {...props} which="left" />
              <CurveHandle {...props} which="right" />
            </g>
          )}
        </>
      ) : (
        noConnector
      )}
      {holdTransform && (
        <path
          className={styles.hold}
          d="M 0 0 L 1 0"
          style={{transform: holdTransform}}
        />
      )}
      {isScalar ? (
        <GraphEditorDotScalar {...props} />
      ) : (
        <>
          <GraphEditorDotNonScalar {...props} which="left" />
          <GraphEditorDotNonScalar {...props} which="right" />
          <GraphEditorNonScalarDash {...props} />
        </>
      )}
    </g>
  )
}

export default KeyframeEditor
