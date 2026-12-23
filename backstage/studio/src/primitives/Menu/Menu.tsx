import React from 'react'
import {Menu as BaseMenu} from '@base-ui/react/menu'
import {ContextMenu as BaseContextMenu} from '@base-ui/react/context-menu'
import {useStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {Kbd} from '@unseenco/backstage/studio/primitives/Kbd/Kbd'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import styles from './Menu.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {PinnedState} from '@unseenco/backstage/studio/primitives/utils'

type Side = 'top' | 'bottom' | 'left' | 'right'
type Align = 'start' | 'center' | 'end'

/** The menu's class names, for menus that aren't Base UI menus yet. */
export const menuClassNames = {
  menu: styles.menu,
  header: styles.header,
  item: styles.item,
  icon: styles.icon,
  label: styles.label,
  shortcut: styles.shortcut,
  separator: styles.separator,
} as const

type PopupOptions = {
  side?: Side
  align?: Align
  sideOffset?: number
  /** Extra class on the popup, e.g. a fixed width. */
  className?: string
}

export type MenuProps = PopupOptions & {
  /**
   * The button that opens the menu: one element that takes a ref and spreads
   * props (Studio's buttons do).
   */
  trigger: React.ReactElement
  /** A tooltip on the trigger (wrapping the trigger in `Tooltip` won't work). */
  tooltip?: React.ReactNode
  children: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Open with the menu already open (the gallery). */
  defaultOpen?: boolean
  /**
   * Whether the rest of the page is inert while open. Off by default, since
   * Studio menus sit next to live controls.
   */
  modal?: boolean
}

function MenuPopup({
  side,
  align,
  sideOffset,
  className,
  children,
  Positioner,
  anchor,
}: PopupOptions & {
  children: React.ReactNode
  Positioner: typeof BaseMenu.Positioner | typeof BaseContextMenu.Positioner
  /** What the popup sits next to, when it isn't the trigger. */
  anchor?: {getBoundingClientRect: () => DOMRect}
}) {
  const container = useStudioPortalContainer()
  return (
    <BaseMenu.Portal container={container}>
      <Positioner
        className={styles.positioner}
        side={side}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={8}
        anchor={anchor}
      >
        <BaseMenu.Popup className={cx(styles.menu, className)}>
          {children}
        </BaseMenu.Popup>
      </Positioner>
    </BaseMenu.Portal>
  )
}

/**
 * A dropdown menu (tray.css `.menu`) on Base UI: keyboard navigation, typeahead,
 * focus return and outside-press dismissal come from Base UI.
 *
 * ```tsx
 * <Menu trigger={<IconButton label="More"><EllipsisIcon /></IconButton>}>
 *   <MenuItem shortcut="⌘C" onClick={copy}>Copy</MenuItem>
 *   <MenuSeparator />
 *   <MenuItem variant="danger" onClick={remove}>Delete</MenuItem>
 * </Menu>
 * ```
 */
export function Menu({
  trigger,
  tooltip,
  children,
  open,
  onOpenChange,
  defaultOpen,
  modal = false,
  side = 'bottom',
  align = 'start',
  sideOffset = 4,
  className,
}: MenuProps) {
  return (
    <BaseMenu.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange ? (o) => onOpenChange(o) : undefined}
      modal={modal}
    >
      {tooltip ? (
        <Tooltip content={tooltip}>
          <BaseMenu.Trigger render={trigger} />
        </Tooltip>
      ) : (
        <BaseMenu.Trigger render={trigger} />
      )}
      <MenuPopup
        Positioner={BaseMenu.Positioner}
        side={side}
        align={align}
        sideOffset={sideOffset}
        className={className}
      >
        {children}
      </MenuPopup>
    </BaseMenu.Root>
  )
}

export type ContextMenuProps = PopupOptions & {
  /** The area that opens the menu on right-click (or long press). */
  children: React.ReactElement
  /** The menu's items. */
  content: React.ReactNode
  onOpenChange?: (open: boolean) => void
  disabled?: boolean
}

/**
 * A right-click menu at the pointer (tray.css `.menu`), on Base UI.
 *
 * ```tsx
 * <ContextMenu content={<MenuItem onClick={remove}>Delete</MenuItem>}>
 *   <div className={styles.row}>…</div>
 * </ContextMenu>
 * ```
 */
export function ContextMenu({
  children,
  content,
  onOpenChange,
  disabled,
  side = 'right',
  align = 'start',
  sideOffset = 2,
  className,
}: ContextMenuProps) {
  return (
    <BaseContextMenu.Root
      onOpenChange={onOpenChange ? (o) => onOpenChange(o) : undefined}
      disabled={disabled}
    >
      <BaseContextMenu.Trigger render={children} />
      <MenuPopup
        Positioner={BaseContextMenu.Positioner}
        side={side}
        align={align}
        sideOffset={sideOffset}
        className={className}
      >
        {content}
      </MenuPopup>
    </BaseContextMenu.Root>
  )
}

export type PointerMenuProps = PopupOptions & {
  /** Where to open, in viewport px: the right-click's `clientX`/`clientY`. */
  point: {clientX: number; clientY: number}
  /** Called when the menu closes: an item was picked, Escape, or a press outside. */
  onClose: () => void
  children: React.ReactNode
}

/**
 * A menu opened by code at a point, for right-click menus whose opening is
 * handled elsewhere (the simple context menu). Render it while open; it calls
 * `onClose` when it should go. Use `ContextMenu` where you own the area.
 */
export function PointerMenu({
  point,
  onClose,
  children,
  side = 'right',
  align = 'start',
  sideOffset = 2,
  className,
}: PointerMenuProps) {
  const {clientX, clientY} = point
  const anchor = React.useMemo(
    () => ({
      getBoundingClientRect: () =>
        ({
          x: clientX,
          y: clientY,
          left: clientX,
          top: clientY,
          right: clientX,
          bottom: clientY,
          width: 0,
          height: 0,
          toJSON: () => ({}),
        }) as DOMRect,
    }),
    [clientX, clientY],
  )
  return (
    <BaseMenu.Root
      open
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
      modal={false}
    >
      <MenuPopup
        Positioner={BaseMenu.Positioner}
        anchor={anchor}
        side={side}
        align={align}
        sideOffset={sideOffset}
        className={className}
      >
        {children}
      </MenuPopup>
    </BaseMenu.Root>
  )
}

export type MenuItemProps = {
  children: React.ReactNode
  onClick?: (event: React.MouseEvent<HTMLDivElement>) => void
  /** An icon in the leading slot. */
  icon?: React.ReactNode
  /** A keyboard shortcut at the end, e.g. `⌘C`. */
  shortcut?: string
  /** The current choice among several: accent text, with a check when there's no `icon`. */
  selected?: boolean
  /**
   * Makes this a checkbox item (`role="menuitemcheckbox"`). When defined, the
   * item always reserves the leading check column, ticked when `true`, so
   * every item in a menu that uses it lines up.
   */
  checked?: boolean
  variant?: 'default' | 'danger'
  disabled?: boolean
  /** Keep the menu open after this item is picked. */
  keepOpen?: boolean
  /** Pins a state for the gallery. */
  'data-pin'?: PinnedState
  className?: string
}

/** One row of a `Menu` or `ContextMenu` (tray.css `.mi`). */
export function MenuItem({
  children,
  onClick,
  icon,
  shortcut,
  selected,
  checked,
  variant = 'default',
  disabled,
  keepOpen,
  className,
  ...rest
}: MenuItemProps) {
  if (checked !== undefined) {
    return (
      <BaseMenu.CheckboxItem
        className={cx(styles.item, className)}
        checked={checked}
        onClick={onClick}
        disabled={disabled}
        label={typeof children === 'string' ? children : undefined}
        closeOnClick={!keepOpen}
        data-selected={checked ? '' : undefined}
        data-variant={variant}
        data-pin={rest['data-pin']}
      >
        <span className={styles.icon}>{checked ? <CheckIcon /> : icon}</span>
        <span className={styles.label}>{children}</span>
        {shortcut && (
          <span className={styles.shortcut}>
            <Kbd>{shortcut}</Kbd>
          </span>
        )}
      </BaseMenu.CheckboxItem>
    )
  }
  return (
    <BaseMenu.Item
      className={cx(styles.item, className)}
      onClick={onClick}
      disabled={disabled}
      // typeahead matches the label, not the shortcut after it
      label={typeof children === 'string' ? children : undefined}
      closeOnClick={!keepOpen}
      data-selected={selected ? '' : undefined}
      data-variant={variant}
      data-pin={rest['data-pin']}
    >
      {(icon || selected) && (
        <span className={styles.icon}>{icon ?? <CheckIcon />}</span>
      )}
      <span className={styles.label}>{children}</span>
      {shortcut && (
        <span className={styles.shortcut}>
          <Kbd>{shortcut}</Kbd>
        </span>
      )}
    </BaseMenu.Item>
  )
}

const CheckIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>
)

/** A muted line above a group of items, with an optional note on the right (tray.css `.mh`). */
export const MenuHeader: React.FC<{
  children: React.ReactNode
  aside?: React.ReactNode
}> = ({children, aside}) => (
  <div className={styles.header} role="presentation">
    <span>{children}</span>
    {aside !== undefined && <span>{aside}</span>}
  </div>
)

/** A divider between groups of items (tray.css `.msep`). */
export const MenuSeparator: React.FC = () => (
  <BaseMenu.Separator className={styles.separator} />
)
