import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {usePrism, useVal} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import styles from './RightOverlay.module.css'
import {topStripHeight} from './rulerConstants'
import {zIndexes} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {
  FrameStampPositionType,
  useFrameStampPositionD,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'

const FrameStamp: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = React.memo(({layoutP}) => {
  const [posInUnitSpace, posType] = useVal(useFrameStampPositionD())
  const unitSpaceToClippedSpace = useVal(layoutP.clippedSpace.fromUnitSpace)
  const {sequence, formatter, clippedSpaceWidth} = usePrism(() => {
    const sequence = getStudioSequence(val(layoutP.sheet))
    const clippedSpaceWidth = val(layoutP.clippedSpace.width)
    return {sequence, formatter: sequence.positionFormatter, clippedSpaceWidth}
  }, [layoutP])

  if (posInUnitSpace == -1) {
    return <></>
  }

  const snappedPosInUnitSpace =
    posType === FrameStampPositionType.free
      ? sequence.closestGridPosition(posInUnitSpace)
      : posInUnitSpace

  const posInClippedSpace = unitSpaceToClippedSpace(snappedPosInUnitSpace)

  const isVisible =
    posInClippedSpace >= 0 && posInClippedSpace <= clippedSpaceWidth

  return (
    <div
      className={styles.stamp}
      data-snapped={posType === FrameStampPositionType.snapped ? '' : undefined}
      style={{
        top: transportStripHeight,
        zIndex: zIndexes.currentFrameStamp,
        opacity: isVisible ? 1 : 0,
        transform: `translate3d(${posInClippedSpace}px, 0, 0)`,
      }}
    >
      <div
        className={styles.stampLabel}
        style={{transform: 'translateX(-50%)'}}
      >
        {formatter.formatForPlayhead(snappedPosInUnitSpace)}
      </div>
      <div className={styles.stampLine} style={{top: topStripHeight}} />
    </div>
  )
})

FrameStamp.displayName = 'FrameStamp'

export default FrameStamp
