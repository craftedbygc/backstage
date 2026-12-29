import React from 'react'
import {useVal} from '@unseenco/backstage/react'
import {studioLayers} from '@unseenco/backstage/studio/styles/layers'
import styles from './BasePanel.module.css'
import {usePanelTitle} from './PaneTabs'
import PanelIcon from './PanelIcon'
import {tabGhostA} from './useTabDrag'

const Ghost: React.FC<
  NonNullable<ReturnType<typeof tabGhostA.get>['ghost']>
> = ({panelId, dims}) => (
  <div
    className={styles.tabGhost}
    data-testid="PaneTabGhost"
    style={{...dims, zIndex: studioLayers.floatingPaneMax}}
  >
    <div className={styles.tabGhostBar}>
      <PanelIcon panelId={panelId} />
      <span>{usePanelTitle(panelId)}</span>
    </div>
  </div>
)

/** The outline of a pane whose tab is being dragged out of a merged one. */
const PaneTabGhost: React.FC = () => {
  const {ghost} = useVal(tabGhostA.pointer)
  return ghost ? <Ghost {...ghost} /> : null
}

export default PaneTabGhost
