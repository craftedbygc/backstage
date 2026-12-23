import type {
  SequenceEditorTree_GsapClipTrack,
  SequenceEditorTree_GsapScrollTriggerChild,
  SequenceEditorTree_GsapScrollTriggerTrack,
  SequenceEditorTree_ObjectNamespace,
  SequenceEditorTree_PrimitiveProp,
  SequenceEditorTree_PropWithChildren,
  SequenceEditorTree_Sheet,
  SequenceEditorTree_SheetObject,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import React, {useContext, useState} from 'react'
import {LeftListContext} from './LeftListContext'
import type {LeftListRow} from './LeftListContext'
import {TwistIcon} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineIcons'
import {usePropHighlightMouseEnter} from './usePropHighlightMouseEnter'
import {useGsapSequencerRowElementHighlight} from '@unseenco/backstage/studio/gsap/useGsapSequencerRowElementHighlight'
import styles from './LeftRow.module.css'

type LeftRowLeaf = {depth: number; nodeHeight: number}

/**
 * One row of the sequencer's left column (`.tr` on the boards): the indent,
 * the chevron slot, the label and the trailing actions. Children, if any, go
 * in a nested list under the row.
 */
export function LeftRow({
  leaf,
  kind,
  label,
  twist,
  acts,
  isHighlighted,
  isInGraphEditor,
  mutedLabel,
  onClick,
  children,
  ref,
}: {
  leaf: LeftRowLeaf
  kind: 'obj' | 'prop'
  label: React.ReactNode
  /** `undefined` leaves the chevron slot empty. */
  twist?: {isCollapsed: boolean; toggle: VoidFn}
  acts?: React.ReactNode
  isHighlighted?: boolean
  isInGraphEditor?: boolean
  mutedLabel?: boolean
  onClick?: (e: React.MouseEvent) => void
  children?: React.ReactNode
  ref?: React.Ref<HTMLDivElement>
}) {
  const listActions = useContext(LeftListContext)
  // Shift collapses/expands the whole list to match what this row is about to do.
  const toggle = (e: React.MouseEvent) => {
    if (e.shiftKey && twist)
      listActions?.setAllCollapsed(!twist.isCollapsed, leaf as LeftListRow)
    twist?.toggle()
  }
  return (
    <li className={styles.item}>
      <div
        ref={ref}
        className={styles.row}
        data-kind={kind}
        data-hl={isHighlighted ? '' : undefined}
        data-in={isInGraphEditor ? '' : undefined}
        data-collapsed={twist?.isCollapsed ? '' : undefined}
        style={
          {
            height: leaf.nodeHeight + 'px',
            '--depth': leaf.depth,
          } as React.CSSProperties
        }
        // A row with nothing to select toggles anywhere on it.
        onClick={onClick ?? (twist ? toggle : undefined)}
        data-togglable={!onClick && twist ? '' : undefined}
      >
        {twist ? (
          <span
            className={`${styles.tw} ${styles.twist}`}
            onClick={(e) => {
              e.stopPropagation()
              toggle(e)
            }}
          >
            <TwistIcon />
          </span>
        ) : (
          <span className={styles.tw} />
        )}
        <span className={styles.label} data-muted={mutedLabel ? '' : undefined}>
          {label}
        </span>
        {acts && <span className={styles.acts}>{acts}</span>}
      </div>
      {children}
    </li>
  )
}

const AnyCompositeRow: React.FC<{
  leaf:
    | SequenceEditorTree_Sheet
    | SequenceEditorTree_PrimitiveProp
    | SequenceEditorTree_PropWithChildren
    | SequenceEditorTree_SheetObject
    | SequenceEditorTree_ObjectNamespace
    | SequenceEditorTree_GsapClipTrack
    | SequenceEditorTree_GsapScrollTriggerTrack
    | SequenceEditorTree_GsapScrollTriggerChild
  label: React.ReactNode
  toggleSelect?: VoidFn
  toggleCollapsed: VoidFn
  isSelected?: boolean
  isSelectable?: boolean
  isCollapsed: boolean
  /** It can be unfolded, but holds no rows until it is. */
  hasFoldedRows?: boolean
  acts?: React.ReactNode
  children?: React.ReactNode
}> = ({
  leaf,
  label,
  children,
  isSelected,
  toggleSelect,
  toggleCollapsed,
  isCollapsed,
  hasFoldedRows = false,
  acts,
}) => {
  const hasChildren = Array.isArray(children) && children.length > 0

  const [rowHeaderEl, setRowHeaderEl] = useState<HTMLDivElement | null>(null)

  usePropHighlightMouseEnter(rowHeaderEl, leaf)
  useGsapSequencerRowElementHighlight(rowHeaderEl, leaf)

  if (!leaf.shouldRender) return null

  const kind =
    leaf.type === 'sheet' ||
    leaf.type === 'sheetObject' ||
    leaf.type === 'objectNamespace'
      ? 'obj'
      : 'prop'

  return (
    <LeftRow
      ref={setRowHeaderEl}
      leaf={leaf}
      kind={kind}
      label={label}
      twist={
        hasChildren || hasFoldedRows
          ? {isCollapsed, toggle: toggleCollapsed}
          : undefined
      }
      acts={acts}
      isHighlighted={isSelected === true}
      onClick={toggleSelect}
    >
      {hasChildren && <ul className={styles.children}>{children}</ul>}
    </LeftRow>
  )
}

export default AnyCompositeRow
