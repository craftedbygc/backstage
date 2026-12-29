import React from 'react'
import FloatingPanes from '@unseenco/backstage/studio/panels/BasePanel/FloatingPanes'
import {
  isPanelMerged,
  floatingPanelsD,
} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanes'
import {
  detailPanelId,
  outlinePanelId,
  sequencerPanelId,
} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import OutlinePanel from '@unseenco/backstage/studio/panels/OutlinePanel/OutlinePanel'
import SequenceEditorPanel from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {isSinglePane} from '@unseenco/backstage/studio/utils/studioLayout'
import {usePrism, useVal} from '@unseenco/backstage/react'
import RightPanes from './RightPanes'

/** Floating mode: each pane is a card, apart from those that share one. */
const PanelsRoot: React.FC = () => {
  const outlineMerged = usePrism(() => isPanelMerged(outlinePanelId), [])
  const detailsMerged = usePrism(() => isPanelMerged(detailPanelId), [])
  const sequencerMerged = usePrism(() => isPanelMerged(sequencerPanelId), [])
  const sequencerOpen = useVal(floatingPanelsD).includes(sequencerPanelId)

  return (
    <>
      <FloatingPanes />
      {!isSinglePane() && !outlineMerged && <OutlinePanel />}
      {!detailsMerged && <RightPanes />}
      {!isBackstageLiteStudio() && sequencerOpen && !sequencerMerged && (
        <SequenceEditorPanel />
      )}
    </>
  )
}

export default PanelsRoot
