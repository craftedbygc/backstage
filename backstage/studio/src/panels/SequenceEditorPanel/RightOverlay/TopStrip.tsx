import {useVal} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React from 'react'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import StampsGrid from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameGrid/StampsGrid'
import {includeLockFrameStampAttrs} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import FocusRangeZone from './FocusRangeZone/FocusRangeZone'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'
import {useDragPlayheadHandlers} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/useDragPlayheadHandlers'
import {topStripHeight} from './rulerConstants'
import styles from './RightOverlay.module.css'

/** The time ruler (`.ruler`): seconds, the focus range, and the markers. */
const TopStrip: React.FC<{layoutP: Pointer<SequenceEditorPanelLayout>}> = ({
  layoutP,
}) => {
  const width = useVal(layoutP.rightDims.width)
  const [containerRef, containerNode] = useRefAndState<HTMLDivElement | null>(
    null,
  )

  useDragPlayheadHandlers(layoutP, containerNode)

  return (
    <div
      ref={containerRef}
      className={styles.ruler}
      style={{top: transportStripHeight, height: topStripHeight}}
      {...includeLockFrameStampAttrs('hide')}
    >
      <StampsGrid layoutP={layoutP} width={width} height={topStripHeight} />
      <FocusRangeZone layoutP={layoutP} />
    </div>
  )
}

export default TopStrip
