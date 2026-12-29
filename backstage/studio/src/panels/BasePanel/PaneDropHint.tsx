import React from 'react'
import {useVal} from '@unseenco/backstage/react'
import {studioLayers} from '@unseenco/backstage/studio/styles/layers'
import {getStudioRect} from '@unseenco/backstage/studio/styles/studioScale'
import CombinePanes from '@unseenco/backstage/studio/uiComponents/icons/CombinePanes'
import styles from './BasePanel.module.css'
import {usePanelTitle} from './PaneTabs'
import {dropTargetA} from './paneDrop'
import type {PaneBarEntry} from './paneDrop'

const Hint: React.FC<{target: PaneBarEntry}> = ({target}) => {
  const title = usePanelTitle(target.panel.current.panelId)
  const {left, top, width, height} = getStudioRect(target.bar)
  return (
    <div
      className={styles.dropHint}
      data-testid="PaneDropHint"
      style={{left, top, width, height, zIndex: studioLayers.paneDropHint}}
    >
      <CombinePanes />
      <span>Merge with {title}</span>
    </div>
  )
}

/** Covers the title bar that a dragged pane would merge with. */
const PaneDropHint: React.FC = () => {
  const {target} = useVal(dropTargetA.pointer)
  return target ? <Hint target={target} /> : null
}

export default PaneDropHint
