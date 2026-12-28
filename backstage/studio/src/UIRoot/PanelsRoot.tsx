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
import SequenceEditorPanel from '@unseenco/backstage/studio/panels/SequenceEditorPanel/SequenceEditorPanel'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

const PanelsRoot: React.FC = () => {
  // Both hooks run on every render (no short-circuit).
  const panelOpen = useVal(versionsPanelOpen.pointer)
  const versionsOn = usePrism(() => versionPlaces().length > 0, [])
  const versionsOpen = panelOpen && versionsOn
  const panes = useVal(getStudio().paneManager.allPanesD)
  const pinSequenceEditorPinned = useVal(
    getStudio().atomP.ahistoric.pinSequenceEditor,
  )
  const pinSequenceEditor = pinSequenceEditorPinned !== false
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
      <RightPanes versionsOpen={versionsOpen} versionsOn={versionsOn} />
      {!isBackstageLiteStudio() && pinSequenceEditor && <SequenceEditorPanel />}
    </>
  )
}

export default PanelsRoot
