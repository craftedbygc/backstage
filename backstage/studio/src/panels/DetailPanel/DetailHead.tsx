import React, {useState} from 'react'
import {mergeRefs} from 'react-merge-refs'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Menu, MenuItem} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {
  Close,
  CrumbChevron,
  Link,
} from '@unseenco/backstage/studio/uiComponents/icons'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {
  PaneGrip,
  dragZoneClassName,
  usePaneDrag,
} from '@unseenco/backstage/studio/panels/BasePanel/PanelDragZone'
import CombinePanesButton from '@unseenco/backstage/studio/panels/BasePanel/CombinePanesButton'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import ClipUsesTag from '@unseenco/backstage/studio/sequenceClips/ClipUsesTag'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import styles from './DetailPanel.module.css'

function unpinDetails() {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinDetails(false)
  })
}

const MoreIcon: React.FC = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="currentColor"
    aria-hidden="true"
  >
    <circle cx="3.5" cy="8" r="1.2" />
    <circle cx="8" cy="8" r="1.2" />
    <circle cx="12.5" cy="8" r="1.2" />
  </svg>
)

/** The head's path to an object: its sheet, then each part of its key. */
export function detailPathOf(obj: SheetObject): string[] {
  const key: string = obj.address.objectKey
  if (isSheetPropsObjectKey(key)) {
    return [obj.sheet.address.sheetId]
  }
  return [
    obj.sheet.address.sheetId,
    ...key
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean),
  ]
}

/** A quiet tag with the object's `typeLabel` (e.g. "InstancedMesh"), if it has one. */
const ObjectTypeTag: React.FC<{obj: SheetObject}> = ({obj}) => {
  const typeLabel = useVal(obj.template.typeLabelPointer)
  if (!typeLabel) return null
  return (
    <span className={styles.typeTag} title={typeLabel}>
      {typeLabel}
    </span>
  )
}

function itemLabel(label: ContextMenuItem['label']): React.ReactNode {
  return typeof label === 'string' ? label : React.createElement(label)
}

/**
 * The Details pane's head (`.dt-head`): the path to what's shown, its mark,
 * and its actions. Floating, it's the card's title bar: a grip, a close
 * button, and dragging it moves the pane.
 */
const DetailHead: React.FC<{
  path: string[]
  mark?: React.ReactNode
  actions?: ContextMenuItem[]
  title?: string
  /** The sheets that share the object's values (`describeSharing`). */
  sharedWith?: string[]
  /** The object whose `typeLabel` is tagged after the path. */
  obj?: SheetObject
  ref?: React.Ref<HTMLDivElement>
}> = ({path, mark, actions, title, sharedWith = [], obj, ref}) => {
  const {fillsSlot: isDocked} = useLayoutMode()
  const pinned = useVal(getStudio().atomP.ahistoric.pinDetails) !== false
  const enabledActions = (actions ?? []).filter((a) => a.enabled !== false)
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const isDragging = usePaneDrag(node, !isDocked)

  return (
    <div
      className={cx(styles.head, !isDocked && dragZoneClassName)}
      data-prop-row={mark ? '' : undefined}
      data-pane-bar={isDocked ? undefined : ''}
      data-dragging={isDragging || undefined}
      ref={mergeRefs(ref ? [ref, setNode] : [setNode])}
    >
      {!isDocked && <PaneGrip />}
      {mark ? <div className={styles.mark}>{mark}</div> : null}
      <Tooltip content={title ?? path.join(' › ')} disabled={!title}>
        <div className={styles.path}>
          {path.map((part, i) => {
            const last = i === path.length - 1
            return (
              <React.Fragment key={i}>
                {i > 0 && <CrumbChevron />}
                {last ? <b>{part}</b> : <span>{part}</span>}
              </React.Fragment>
            )
          })}
        </div>
      </Tooltip>
      {obj && <ObjectTypeTag obj={obj} />}
      {!isBackstageLiteStudio() && obj && <ClipUsesTag sheetObject={obj} />}
      {sharedWith.length > 0 && (
        <Tooltip content={`Shared: ${sharedWith.join(', ')}`}>
          <span
            className={styles.shared}
            role="img"
            aria-label={`Shared: ${sharedWith.join(', ')}`}
          >
            <Link />
          </span>
        </Tooltip>
      )}
      {enabledActions.length > 0 && (
        <Menu
          tooltip="Object actions"
          align="end"
          trigger={
            <IconButton
              label="Object actions"
              size="sm"
              data-testid="DetailPanel-Actions"
            >
              <MoreIcon />
            </IconButton>
          }
        >
          {enabledActions.map((item, i) => (
            <MenuItem
              key={
                item.key ?? (typeof item.label === 'string' ? item.label : i)
              }
              onClick={(e) => item.callback?.(e)}
              variant={item.danger ? 'danger' : 'default'}
            >
              {itemLabel(item.label)}
            </MenuItem>
          ))}
        </Menu>
      )}
      <CombinePanesButton />
      {!isDocked && pinned && (
        <Tooltip content="Close details">
          <IconButton label="Close details" size="sm" onClick={unpinDetails}>
            <Close />
          </IconButton>
        </Tooltip>
      )}
    </div>
  )
}

export default DetailHead
