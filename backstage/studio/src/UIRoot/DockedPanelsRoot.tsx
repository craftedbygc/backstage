import OutlinePanel from '@unseenco/backstage/studio/panels/OutlinePanel/OutlinePanel'
import RightPanes from './RightPanes'
import React from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import FloatingPanes from '@unseenco/backstage/studio/panels/BasePanel/FloatingPanes'
import DockedPanes from '@unseenco/backstage/studio/panels/BasePanel/DockedPanes'
import SequenceEditorPanel from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import DockedLayout, {
  DockedDetailsSlot,
  DockedOutlineSlot,
  DockedPanesSlot,
  DockedSequencerSlot,
  MeasuredDockedToolbarSlot,
  DockedViewportSlot,
} from './DockedLayout'
import GlobalToolbar from '@unseenco/backstage/studio/toolbars/GlobalToolbar'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

const DockedPanelsRoot: React.FC = () => {
  const dockedPanes = useVal(getStudio().paneManager.dockedPanesD)
  const pinSequenceEditorPinned = useVal(
    getStudio().atomP.ahistoric.pinSequenceEditor,
  )
  const pinSequenceEditor = pinSequenceEditorPinned !== false

  return (
    <DockedLayout>
      <MeasuredDockedToolbarSlot>
        <GlobalToolbar />
      </MeasuredDockedToolbarSlot>
      <DockedOutlineSlot>
        <OutlinePanel />
      </DockedOutlineSlot>
      <DockedViewportSlot />
      {dockedPanes.length > 0 && (
        <DockedPanesSlot>
          <DockedPanes panes={dockedPanes} />
        </DockedPanesSlot>
      )}
      <DockedDetailsSlot>
        <RightPanes />
      </DockedDetailsSlot>
      {!isBackstageLiteStudio() && pinSequenceEditor && (
        <DockedSequencerSlot>
          <SequenceEditorPanel />
        </DockedSequencerSlot>
      )}
      <FloatingPanes />
    </DockedLayout>
  )
}

export default DockedPanelsRoot
