import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import React from 'react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import styles from './OutlinePanel.module.css'
import {TwistIcon} from './outlineIcons'

export type SelectionStatus =
  | 'not-selectable'
  | 'not-selected'
  | 'selected'
  | 'descendant-is-selected'

/**
 * One outline row (Tray-Main `.ti`) and, when it can have children, the
 * list under it. Depth indents the row and draws the guides.
 */
const BaseItem: React.FC<{
  label: React.ReactNode
  select?: VoidFn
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
}> = ({
  label,
  children,
  depth,
  select,
  selectionStatus,
  icon,
  end,
  kind,
  active,
  collapsed = false,
  setIsCollapsed,
  headerRef,
  tooltip,
}) => {
  const canContainChildren = children !== undefined

  return (
    <li className={styles.item} data-collapsed={collapsed ? '' : undefined}>
      <Tooltip content={tooltip} disabled={!tooltip} side="right">
        <div
          ref={headerRef}
          className={styles.row}
          style={{'--depth': depth} as React.CSSProperties}
          onClick={select}
          data-header
          data-kind={kind}
          data-active={active ? '' : undefined}
          data-selected={selectionStatus === 'selected' ? '' : undefined}
          data-descendant-selected={
            selectionStatus === 'descendant-is-selected' ? '' : undefined
          }
          data-static={
            selectionStatus === 'not-selectable' || !select ? '' : undefined
          }
          aria-expanded={canContainChildren ? !collapsed : undefined}
        >
          <span
            className={styles.tw}
            onClick={
              canContainChildren
                ? (evt) => {
                    evt.stopPropagation()
                    evt.preventDefault()
                    setIsCollapsed?.(!collapsed)
                  }
                : undefined
            }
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

/** A short tag at a row's end, e.g. "active". */
export const RowTag: React.FC<{children: React.ReactNode; dim?: boolean}> = ({
  children,
  dim,
}) => <span className={dim ? styles.dim : styles.vtag}>{children}</span>
