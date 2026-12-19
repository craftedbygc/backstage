import type {ElementType} from 'react'
import React from 'react'
import {menuClassNames} from '@unseenco/backstage/studio/primitives'

/** A menu item's height, which the context menu uses to sit its first item under the pointer. */
export const height = 28

const Item: React.FC<{
  label: string | ElementType | React.ReactNode
  onClick: (e: React.MouseEvent) => void
  enabled: boolean
  highlighted: boolean
  onHighlight: () => void
  onUnhighlight: () => void
}> = (props) => {
  return (
    <li
      role="menuitem"
      aria-disabled={props.enabled ? undefined : true}
      className={menuClassNames.item}
      data-disabled={props.enabled ? undefined : ''}
      data-highlighted={props.enabled && props.highlighted ? '' : undefined}
      onClick={props.enabled ? props.onClick : undefined}
      onMouseEnter={props.onHighlight}
      onMouseLeave={props.onUnhighlight}
    >
      <span className={menuClassNames.label}>
        <>{props.label}</>
      </span>
    </li>
  )
}

export default Item
