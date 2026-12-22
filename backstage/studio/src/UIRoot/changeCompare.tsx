/**
 * Pieces shared by the merge dialog and the unsaved changes dialog: values
 * tinted by side, field and keyframe comparisons, and the tree's buttons.
 * Styles are the merge dialog's (`MergeDialog.module.css`).
 */
import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import React, {useState} from 'react'
import styles from './MergeDialog.module.css'
import treeStyles from './ChangeTree.module.css'
import {flattenTree} from '@unseenco/backstage/studio/remoteVersions/changeTree'
import type {ChangeTreeNode} from '@unseenco/backstage/studio/remoteVersions/changeTree'
import ChevronDown from '@unseenco/backstage/studio/uiComponents/icons/ChevronDown'
import type {MergeSideName} from '@unseenco/backstage/studio/remoteVersions/merge/describe'
import {
  isColourValue,
  jsonEqual,
} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
import {
  colourToHex,
  formatTime,
  formatValue,
  keyframeShape,
} from '@unseenco/backstage/studio/remoteVersions/merge/describe'
import type {
  FieldRow,
  KeyframeRow,
} from '@unseenco/backstage/studio/remoteVersions/merge/describe'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

/** A column of a comparison: which side's values, its title and colour class. */
export type CompareSide = {
  side: MergeSideName
  title: string
  /** Sets the side's colour (--c). */
  className: string
}

export const on = (b: boolean) => (b ? '' : undefined)

/** Columns: a name column, then one per side. */
const compareColumns = (sides: CompareSide[]) => ({
  gridTemplateColumns: `70px repeat(${sides.length}, minmax(0, 1fr))`,
})

export function Swatch({colour}: {colour: string}) {
  return <i className={styles.swatch} style={{background: colour}} />
}

export function CompareValue({
  value,
  sideClass,
  tinted,
  note,
  missing,
}: {
  value: unknown
  sideClass: string
  tinted: boolean
  note?: string
  /** What to show when this side has no value. */
  missing?: string
}) {
  const text = missing ?? formatValue(value)
  return (
    <div
      role="cell"
      className={cx(styles.value, sideClass)}
      data-tint={on(tinted)}
      data-none={on(missing !== undefined && !tinted)}
      title={text}
    >
      {missing === undefined && isColourValue(value) && (
        <Swatch colour={colourToHex(value)} />
      )}
      <span>
        {text}
        {note ? ` · ${note}` : ''}
      </span>
    </div>
  )
}

export function CompareHead({
  first,
  sides,
}: {
  first: string
  sides: CompareSide[]
}) {
  return (
    <div className={styles.compareRow} role="row">
      <span className={styles.compareHead} role="columnheader">
        {first}
      </span>
      {sides.map(({side, title, className}) => (
        <span
          key={side}
          className={cx(styles.compareHead, className)}
          role="columnheader"
        >
          {title}
        </span>
      ))}
    </div>
  )
}

/** Field by field: what differs is lined up, the rest folds away. */
export function FieldCompare({
  rows,
  sides,
}: {
  rows: FieldRow[]
  sides: CompareSide[]
}) {
  const [showSame, setShowSame] = useState(false)
  const same = rows.filter((r) => !r.differs)
  const shown = showSame ? rows : rows.filter((r) => r.differs)
  return (
    <>
      <div
        className={styles.compare}
        style={compareColumns(sides)}
        role="table"
        aria-label="Fields"
      >
        <CompareHead first="Field" sides={sides} />
        {shown.map((r) => (
          <div
            key={r.path}
            className={styles.compareRow}
            role="row"
            data-dim={on(!r.differs)}
          >
            <span className={styles.fieldName} role="cell" title={r.path}>
              {r.path}
            </span>
            {sides.map(({side, className}) => (
              <CompareValue
                key={side}
                sideClass={className}
                value={r[side]}
                tinted={side !== 'base' && !jsonEqual(r[side], r.base)}
              />
            ))}
          </div>
        ))}
      </div>
      {same.length > 0 && (
        <button
          type="button"
          className={styles.link}
          onClick={() => setShowSame((v) => !v)}
        >
          {showSame
            ? 'Hide unchanged fields'
            : `Show ${same.length} unchanged ${
                same.length === 1 ? 'field' : 'fields'
              }`}
        </button>
      )}
    </>
  )
}

/**
 * Keyframes on a shared timeline, one lane per side, then a table lined up by
 * time. A keyframe that differs from the base side is ringed on its lane and
 * tinted in the table; a dashed line marks the changed keyframe's time.
 */
export function KeyframeCompare({
  rows,
  sides,
  focus,
}: {
  rows: KeyframeRow[]
  sides: CompareSide[]
  /** A keyframe change: its time, shown against the rest of the track. */
  focus?: number
}) {
  const end = Math.max(1e-6, ...rows.map((r) => r.position))
  const pct = (t: number) => `${(t / end) * 100}%`
  const changed = (r: KeyframeRow, side: MergeSideName) =>
    side !== 'base' && !jsonEqual(r[side] ?? null, r.base ?? null)
  const cellNote = (r: KeyframeRow, side: MergeSideName) => {
    const k = r[side]
    const base = r.base
    if (!k || side === 'base' || !base) return undefined
    return jsonEqual(k.value, base.value) &&
      !jsonEqual(keyframeShape(k), keyframeShape(base))
      ? 'easing'
      : undefined
  }
  return (
    <>
      <div className={styles.lanes} aria-hidden>
        {sides.map(({side, title, className}) => (
          <React.Fragment key={side}>
            <span className={cx(styles.laneLabel, className)}>{title}</span>
            <div className={cx(styles.lane, className)}>
              {focus !== undefined && (
                <span className={styles.laneFocus} style={{left: pct(focus)}} />
              )}
              {rows.map((r) =>
                r[side] ? (
                  <i
                    key={r.position}
                    className={styles.laneKey}
                    style={{left: pct(r.position)}}
                    data-differs={on(changed(r, side))}
                    title={`${formatTime(r.position)} · ${formatValue(
                      r[side]!.value,
                    )}`}
                  />
                ) : null,
              )}
            </div>
          </React.Fragment>
        ))}
        <span />
        <div className={styles.axis}>
          <span>0s</span>
          <span>{formatTime(end)}</span>
        </div>
      </div>
      <div
        className={styles.compare}
        style={compareColumns(sides)}
        role="table"
        aria-label="Keyframes"
      >
        <CompareHead first="Time" sides={sides} />
        {rows.map((r) => (
          <div
            key={r.position}
            className={styles.compareRow}
            role="row"
            data-dim={on(!r.differs)}
          >
            <span className={styles.fieldName} role="cell">
              {formatTime(r.position)}
            </span>
            {sides.map(({side, className}) => {
              const k = r[side]
              const tinted = changed(r, side)
              return (
                <CompareValue
                  key={side}
                  sideClass={className}
                  value={k?.value}
                  tinted={tinted}
                  note={cellNote(r, side)}
                  missing={k ? undefined : tinted ? 'removed' : '—'}
                />
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}

function TreeButton({
  depth,
  label,
  count,
  unresolved,
  unresolvedLabel = 'Has unresolved conflicts',
  active,
  onClick,
  className,
  title,
}: {
  depth: number
  label: string
  count: number
  unresolved?: boolean
  /** What the unresolved dot means. */
  unresolvedLabel?: string
  active: boolean
  onClick: () => void
  className?: string
  /** The tooltip; the label by default. */
  title?: string
}) {
  return (
    <button
      type="button"
      className={cx(styles.treeNode, className)}
      style={{'--d': depth} as React.CSSProperties}
      data-on={on(active)}
      aria-pressed={active}
      onClick={onClick}
    >
      <span className={styles.treeName} title={title ?? label}>
        {label}
      </span>
      {unresolved && (
        <i
          className={styles.unresolvedDot}
          role="img"
          aria-label={unresolvedLabel}
        />
      )}
      <span className={styles.treeCount}>{count}</span>
    </button>
  )
}

/**
 * A column's width, dragged from a handle on its edge. Returns the width
 * and the handle's pointer-down listener.
 */
export function useResizableColumn(
  initial: number,
  min: number,
  max: number,
): [number, (e: React.PointerEvent<HTMLElement>) => void] {
  const [width, setWidth] = useState(initial)
  const startResize = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault()
    const startX = e.clientX
    const startW = width
    const move = (ev: PointerEvent) =>
      setWidth(
        Math.min(
          max,
          Math.max(min, Math.round(startW + toStudioPx(ev.clientX - startX))),
        ),
      )
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  return [width, startResize]
}

/**
 * The grouping tree: "All", then each group, its children indented under it.
 * A group with children has a chevron that collapses it; pressing a group
 * filters the changes to it (again: back to all).
 */
export function ChangeTree({
  tree,
  total,
  filter,
  onFilter,
  collapsed,
  onToggle,
  flagLabel,
  className,
}: {
  tree: ChangeTreeNode[]
  /** The "All" row's count. */
  total: number
  /** The selected group's key; `null` for all. */
  filter: string | null
  onFilter: (key: string | null) => void
  /** Keys of the collapsed groups. */
  collapsed: ReadonlySet<string>
  onToggle: (key: string) => void
  /** What a flagged group's dot means. */
  flagLabel?: string
  className?: string
}) {
  const rows = flattenTree(tree, (n) => !collapsed.has(n.key))
  return (
    <div
      className={cx(treeStyles.treeList, className)}
      role="tree"
      aria-label="Changed objects"
    >
      <TreeButton
        depth={0}
        label="All"
        count={total}
        active={filter === null}
        onClick={() => onFilter(null)}
      />
      {rows.map(({node, depth}) => {
        const open = !collapsed.has(node.key)
        return (
          <div
            key={node.key}
            className={treeStyles.treeRow}
            style={{'--depth': depth} as React.CSSProperties}
            role="treeitem"
            aria-expanded={node.children.length ? open : undefined}
            data-level={node.level}
          >
            {node.children.length > 0 && (
              <button
                type="button"
                className={treeStyles.chevron}
                style={{'--d': depth} as React.CSSProperties}
                data-open={on(open)}
                aria-label={
                  open ? `Collapse ${node.label}` : `Expand ${node.label}`
                }
                onClick={() => onToggle(node.key)}
              >
                <ChevronDown />
              </button>
            )}
            <TreeButton
              depth={depth + 1}
              label={node.label}
              count={node.count}
              unresolved={node.flagged}
              unresolvedLabel={flagLabel}
              active={filter === node.key}
              onClick={() => onFilter(filter === node.key ? null : node.key)}
            />
          </div>
        )
      })}
    </div>
  )
}

/** Collapsed groups: starts as `initial`, toggled per key. */
export function useCollapsedGroups(
  initial: () => Set<string>,
): [ReadonlySet<string>, (key: string) => void] {
  const [collapsed, setCollapsed] = useState(initial)
  const toggle = (key: string) =>
    setCollapsed((s) => {
      const out = new Set(s)
      if (!out.delete(key)) out.add(key)
      return out
    })
  return [collapsed, toggle]
}
