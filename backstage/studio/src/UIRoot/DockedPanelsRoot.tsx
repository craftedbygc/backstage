import OutlinePanel from '@unseenco/backstage/studio/panels/OutlinePanel/OutlinePanel'
import RightPanes from './RightPanes'
import {
  versionsPanelOpen,
  versionPlaces,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import React from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {usePrism, useVal} from '@unseenco/backstage/react'
import ExtensionPaneWrapper from '@unseenco/backstage/studio/panels/BasePanel/ExtensionPaneWrapper'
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
  // Both hooks run on every render (no short-circuit).
  const panelOpen = useVal(versionsPanelOpen.pointer)
  const versionsOn = usePrism(() => versionPlaces().length > 0, [])
  const versionsOpen = panelOpen && versionsOn
  const panes = useVal(getStudio().paneManager.allPanesD)
  const dockedPanes = useVal(getStudio().paneManager.dockedPanesD)
  const pinSequenceEditorPinned = useVal(
    getStudio().atomP.ahistoric.pinSequenceEditor,
  )
  const pinSequenceEditor = pinSequenceEditorPinned !== false
  const floatingPanes = Object.values(panes).filter(
    (pane) => !dockedPanes.includes(pane!),
  )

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
        <RightPanes versionsOpen={versionsOpen} versionsOn={versionsOn} />
      </DockedDetailsSlot>
      {!isBackstageLiteStudio() && pinSequenceEditor && (
        <DockedSequencerSlot>
          <SequenceEditorPanel />
        </DockedSequencerSlot>
      )}
      {floatingPanes.map((pane) => (
        <ExtensionPaneWrapper
          key={`pane-${pane!.instanceId}`}
          paneInstance={pane!}
        />
      ))}
    </DockedLayout>
  )
}

export default DockedPanelsRoot
