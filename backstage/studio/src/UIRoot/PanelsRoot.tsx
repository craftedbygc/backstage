import OutlinePanel from '@unseenco/backstage/studio/panels/OutlinePanel/OutlinePanel'
import RightPanes from './RightPanes'
import {
  versionsPanelOpen,
  remoteVersionsConfig,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import React from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import ExtensionPaneWrapper from '@unseenco/backstage/studio/panels/BasePanel/ExtensionPaneWrapper'
import SequenceEditorPanel from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

const PanelsRoot: React.FC = () => {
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
    <>
      {paneEls}
      <OutlinePanel />
      <RightPanes versionsOpen={versionsOpen} remoteOn={remoteOn} />
      {pinSequenceEditor && <SequenceEditorPanel />}
    </>
  )
}

export default PanelsRoot
