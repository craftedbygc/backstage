import React from 'react'
import type {PaneClassDefinition} from '@unseenco/backstage/studio/BackstageStudio'
import styles from './DockedPanes.module.css'

/** A window, for panes without an icon. */
const defaultIcon = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M2 6h12"/></svg>`

type Definition = Pick<PaneClassDefinition, 'icon'>

export const paneIconSource = ({icon}: Definition) => icon ?? defaultIcon

const PaneIcon: React.FC<{definition: Definition}> = ({definition}) => (
  <span
    className={styles.icon}
    aria-hidden="true"
    dangerouslySetInnerHTML={{__html: paneIconSource(definition)}}
  />
)

export default PaneIcon
