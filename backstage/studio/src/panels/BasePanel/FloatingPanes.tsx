import React from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {panelIdOfPane} from '@unseenco/backstage/studio/PaneManager'
import {useVal} from '@unseenco/backstage/react'
import ExtensionPaneWrapper from './ExtensionPaneWrapper'
import MergedPane from './MergedPane'
import PaneDropHint from './PaneDropHint'
import PaneTabGhost from './PaneTabGhost'
import {floatingPanelsD, openMergedPanesD} from './mergedPanes'

/** The merged panes, and the extension panes that float by themselves. */
const FloatingPanes: React.FC = () => {
  const panes = useVal(getStudio().paneManager.allPanesD)
  const floating = useVal(floatingPanelsD)
  const mergedPanes = useVal(openMergedPanesD)
  const merged = mergedPanes.flatMap(({panels}) => panels)

  return (
    <>
      {Object.values(panes)
        .filter((pane) => {
          const panelId = panelIdOfPane(pane!.instanceId)
          return floating.includes(panelId) && !merged.includes(panelId)
        })
        .map((pane) => (
          <ExtensionPaneWrapper
            key={`pane-${pane!.instanceId}`}
            paneInstance={pane!}
          />
        ))}
      {mergedPanes.map((mergedPane) => (
        <MergedPane key={mergedPane.id} {...mergedPane} />
      ))}
      <PaneTabGhost />
      <PaneDropHint />
    </>
  )
}

export default FloatingPanes
