import type {ElementType} from 'react'
import React, {useState} from 'react'
import Item from './Item'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import {menuClassNames} from '@unseenco/backstage/studio/primitives'

type MenuItem = {
  label: string | ElementType | React.ReactNode
  callback?: (e: React.MouseEvent) => void
  enabled?: boolean
}

/**
 * The context menu's list, on the menu primitive's look (tray.css `.menu`).
 * Positioned by `ContextMenu`.
 */
const BaseMenu: React.FC<{
  items: MenuItem[]
  ref?: $FixMe
  displayName?: React.ReactNode
  onRequestClose: () => void
}> = React.forwardRef((props, ref: $FixMe) => {
  const [highlighted, setHighlighted] = useState<number | null>(null)
  return (
    <ul
      ref={ref}
      role="menu"
      className={menuClassNames.menu}
      style={{position: 'absolute', margin: 0, listStyle: 'none'}}
    >
      {props.displayName ? (
        <li role="presentation" className={menuClassNames.header}>
          {props.displayName}
        </li>
      ) : null}
      {props.items.map((item, i) => (
        <Item
          key={`item-${i}`}
          label={item.label}
          enabled={item.enabled !== false}
          highlighted={highlighted === i}
          onHighlight={() => setHighlighted(i)}
          onUnhighlight={() => setHighlighted((h) => (h === i ? null : h))}
          onClick={(e) => {
            if (item.callback) {
              item.callback(e)
            }
            props.onRequestClose()
          }}
        />
      ))}
    </ul>
  )
})

export default BaseMenu
