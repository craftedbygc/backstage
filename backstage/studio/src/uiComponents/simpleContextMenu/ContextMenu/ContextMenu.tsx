import React, {useMemo} from 'react'
import {
  MenuHeader,
  MenuItem,
  PointerMenu,
} from '@unseenco/backstage/studio/primitives'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'

export type IContextMenuItemsValue =
  | ContextMenuItem[]
  | (() => ContextMenuItem[])

export type ContextMenuProps = {
  items: IContextMenuItemsValue
  displayName?: React.ReactNode
  clickPoint: {
    clientX: number
    clientY: number
  }
  onRequestClose: () => void
}

function itemLabel(label: ContextMenuItem['label']): React.ReactNode {
  return typeof label === 'string' ? label : React.createElement(label)
}

/**
 * A right-click menu at the pointer, on the menu primitive (`PointerMenu`):
 * keyboard navigation, Escape and outside-press dismissal come from Base UI.
 * Rendered while open by `useContextMenu` and chordial's `ContextOverlay`.
 */
const ContextMenu: React.FC<ContextMenuProps> = (props) => {
  const items = useMemo(
    () => (Array.isArray(props.items) ? props.items : props.items()),
    [props.items],
  )

  return (
    <PointerMenu point={props.clickPoint} onClose={props.onRequestClose}>
      {props.displayName ? <MenuHeader>{props.displayName}</MenuHeader> : null}
      {items.length === 0 ? (
        <MenuItem disabled>
          {props.displayName
            ? `No actions for ${props.displayName}`
            : 'No actions found'}
        </MenuItem>
      ) : (
        items.map((item, i) => (
          <MenuItem
            key={item.key ?? `item-${i}`}
            disabled={item.enabled === false}
            variant={item.danger ? 'danger' : 'default'}
            onClick={(e) => item.callback?.(e)}
          >
            {itemLabel(item.label)}
          </MenuItem>
        ))
      )}
    </PointerMenu>
  )
}

export default ContextMenu

export type IContextMenuItem = ContextMenuItem
