import React from 'react'
import Grip from '@unseenco/backstage/studio/uiComponents/icons/Grip'
import PanelDragZone from './PanelDragZone'
import styles from './BasePanel.module.css'

/**
 * A floating pane's title bar: grip, title and actions. Dragging anywhere but
 * a control moves the pane.
 */
const PaneBar: React.FC<{
  title: React.ReactNode
  children?: React.ReactNode
}> = ({title, children}) => (
  <PanelDragZone className={styles.bar}>
    <span className={styles.grip}>
      <Grip />
    </span>
    <span className={styles.title}>{title}</span>
    {children}
  </PanelDragZone>
)

export default PaneBar
