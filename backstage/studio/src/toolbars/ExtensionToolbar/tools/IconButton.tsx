import React from 'react'
import type {ToolConfigIcon} from '@unseenco/backstage/studio/BackstageStudio'
import {IconButton as IconButtonPrimitive} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import styles from './tools.module.css'

/** An extension's icon tool: its SVG source in an icon button. */
const IconButton: React.FC<{
  config: ToolConfigIcon
  testId?: string
}> = ({config, testId}) => {
  const button = (
    <IconButtonPrimitive
      label={config.title ?? 'Tool'}
      onClick={config.onClick}
      data-testid={testId}
      selected={config.selected ? true : undefined}
    >
      <span
        className={styles.toolIcon}
        dangerouslySetInnerHTML={{__html: config['svgSource'] ?? ''}}
      />
    </IconButtonPrimitive>
  )
  return config.title ? (
    <Tooltip content={config.title}>{button}</Tooltip>
  ) : (
    button
  )
}

export default IconButton
