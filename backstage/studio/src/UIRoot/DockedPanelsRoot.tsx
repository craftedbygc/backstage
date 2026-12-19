import OutlinePanel from '@unseenco/backstage/studio/panels/OutlinePanel/OutlinePanel'
import VersionsPanel from '@unseenco/backstage/studio/panels/VersionsPanel/VersionsPanel'
import {
  versionsPanelOpen,
  remoteVersionsConfig,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import DetailPanel from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import React from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import ExtensionPaneWrapper from '@unseenco/backstage/studio/panels/BasePanel/ExtensionPaneWrapper'
import SequenceEditorPanel from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import DockedLayout, {
  DockedDetailsSlot,
  DockedOutlineSlot,
  DockedSequencerSlot,
  MeasuredDockedToolbarSlot,
  DockedViewportSlot,
} from './DockedLayout'
import GlobalToolbar from '@unseenco/backstage/studio/toolbars/GlobalToolbar'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

const DockedPanelsRoot: React.FC = () => {
  // Both hooks run on every render (no short-circuit).
  const panelOpen = useVal(versionsPanelOpen.pointer)
  const remoteOn = useVal(remoteVersionsConfig.pointer) !== undefined
  const versionsOpen = panelOpen && remoteOn
  const panes = useVal(getStudio().paneManager.allPanesD)
  const pinSequenceEditorPinned = useVal(
    getStudio().atomP.ahistoric.pinSequenceEditor,
  )
  const pinSequenceEditor =
    !isBackstageLiteStudio() && pinSequenceEditorPinned !== false
  const paneEls = Object.entries(panes).map(([instanceId, paneInstance]) => {
    return (
      <ExtensionPaneWrapper
        key={`pane-${instanceId}`}
        paneInstance={paneInstance!}
      />
    )
  })

  return (
    <DockedLayout>
      <MeasuredDockedToolbarSlot>
        <GlobalToolbar />
      </MeasuredDockedToolbarSlot>
      <DockedOutlineSlot>
        <OutlinePanel />
      </DockedOutlineSlot>
      <DockedViewportSlot />
      <DockedDetailsSlot>
        {versionsOpen ? <VersionsPanel /> : <DetailPanel />}
      </DockedDetailsSlot>
      {pinSequenceEditor && (
        <DockedSequencerSlot>
          <SequenceEditorPanel />
        </DockedSequencerSlot>
      )}
      {paneEls}
    </DockedLayout>
  )
}

export default DockedPanelsRoot
