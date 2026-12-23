import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import React, {useEffect, useRef} from 'react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {Link} from '@unseenco/backstage/studio/uiComponents/icons'
import styles from './OutlinePanel.module.css'
import {TwistIcon} from './outlineIcons'

type SelectionStatus =
  'not-selectable' | 'not-selected' | 'selected' | 'descendant-is-selected'

type CollapsibleHandle = {
  el: HTMLElement | null
  collapsed: boolean
  setIsCollapsed?: (v: boolean) => void
}

/** Every mounted outline row that can collapse (children render even when collapsed). */
const collapsibleRows = new Set<{current: CollapsibleHandle}>()

/**
 * One outline row (Tray-Main `.ti`) and, when it can have children, the
 * list under it. Depth indents the row and draws the guides.
 */
const BaseItem: React.FC<{
  label: React.ReactNode
  select?: (e: React.MouseEvent) => void
  /** `Ctrl` or `Cmd` + click on a row that otherwise only expands (a folder). */
  onCtrlClick?: VoidFn
  depth: number
  selectionStatus: SelectionStatus
  /** The row's icon. */
  icon?: React.ReactNode
  /** Things at the row's end: the unsaved dot, a tag. */
  end?: React.ReactNode
  /** `variant` rows light up when `active`. */
  kind?: 'variant'
  active?: boolean
  children?: React.ReactNode | undefined
  collapsed?: boolean
  setIsCollapsed?: (v: boolean) => void
  headerRef?: React.Ref<HTMLDivElement>
  /** Tooltip shown when hovering the row. */
  tooltip?: React.ReactNode
  /** Greyed out: a saved object that isn't on the page. */
  missing?: boolean
}> = ({
  label,
  children,
  depth,
  select,
  onCtrlClick,
  selectionStatus,
  icon,
  end,
  kind,
  active,
  collapsed = false,
  setIsCollapsed,
  headerRef,
  tooltip,
  missing,
}) => {
  const canContainChildren = children !== undefined

  const handle = useRef<CollapsibleHandle>({
    el: null,
    collapsed,
    setIsCollapsed,
  })
  handle.current = {...handle.current, collapsed, setIsCollapsed}
  useEffect(() => {
    if (!canContainChildren) return
    collapsibleRows.add(handle)
    return () => {
      collapsibleRows.delete(handle)
    }
  }, [canContainChildren])

  const toggle = (evt: React.MouseEvent) => {
    evt.stopPropagation()
    evt.preventDefault()
    // Shift: every row under this one follows what this one is about to do.
    if (evt.shiftKey) {
      const self = handle.current.el
      for (const row of collapsibleRows) {
        const el = row.current.el
        if (!self || !el || el === self || !self.contains(el)) continue
        if (row.current.collapsed === collapsed) {
          row.current.setIsCollapsed?.(!collapsed)
        }
      }
    }
    setIsCollapsed?.(!collapsed)
  }

  // Rows with nothing to select (folders) toggle from anywhere on the row.
  const toggleOnRowClick = canContainChildren && !select
  const onTogglableRowClick = (e: React.MouseEvent) => {
    if (onCtrlClick && (e.ctrlKey || e.metaKey)) onCtrlClick()
    else toggle(e)
  }

  return (
    <li
      ref={(el) => {
        handle.current.el = el
      }}
      className={styles.item}
      data-collapsed={collapsed ? '' : undefined}
    >
      <Tooltip content={tooltip} disabled={!tooltip} side="right">
        <div
          ref={headerRef}
          className={styles.row}
          style={{'--depth': depth} as React.CSSProperties}
          onClick={toggleOnRowClick ? onTogglableRowClick : select}
          data-togglable={toggleOnRowClick ? '' : undefined}
          data-header
          data-kind={kind}
          data-active={active ? '' : undefined}
          data-missing={missing ? '' : undefined}
          data-selected={selectionStatus === 'selected' ? '' : undefined}
          data-descendant-selected={
            selectionStatus === 'descendant-is-selected' ? '' : undefined
          }
          data-static={
            !toggleOnRowClick &&
            (selectionStatus === 'not-selectable' || !select)
              ? ''
              : undefined
          }
          aria-expanded={canContainChildren ? !collapsed : undefined}
        >
          <span
            className={styles.tw}
            onClick={canContainChildren ? toggle : undefined}
          >
            {canContainChildren && <TwistIcon />}
          </span>
          {icon && <span className={styles.ic}>{icon}</span>}
          <span className={styles.label}>{label}</span>
          {end && <span className={styles.end}>{end}</span>}
        </div>
      </Tooltip>
      {canContainChildren && <ul className={styles.children}>{children}</ul>}
    </li>
  )
}

export default BaseItem

/** The unsaved dot at a row's end. */
export const RowUnsavedDot: React.FC<{title: string}> = ({title}) => (
  <Tooltip content={title}>
    <span className={styles.udot} role="img" aria-label={title} />
  </Tooltip>
)

/** Marks an object the variant overrides. */
export const RowOverrideDot: React.FC<{variant: string}> = ({variant}) => (
  <Tooltip content={`Overridden in ${variant}`}>
    <span
      className={styles.ovr}
      role="img"
      aria-label={`Overridden in ${variant}`}
    />
  </Tooltip>
)

/** Marks an object whose values are shared with other sheets. */
export const RowSharedMark: React.FC<{sheets: string[]}> = ({sheets}) => {
  const title = `Shared: ${sheets.join(', ')}`
  return (
    <Tooltip content={title}>
      <span className={styles.shr} role="img" aria-label={title}>
        <Link />
      </span>
    </Tooltip>
  )
}

/** A short tag at a row's end, e.g. "active". */
export const RowTag: React.FC<{children: React.ReactNode; dim?: boolean}> = ({
  children,
  dim,
}) => <span className={dim ? styles.dim : styles.vtag}>{children}</span>
