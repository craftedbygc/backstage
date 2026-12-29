import type * as propTypes from '@unseenco/backstage/propTypes'
import {getPointerParts} from '@unseenco/backstage/dataverse'
import type {Pointer, Prism} from '@unseenco/backstage/dataverse'
import {last} from 'lodash-es'
import React, {useRef} from 'react'
import type {useEditingToolsForSimplePropInDetailsPanel} from '@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp'
import type {PropHighlighted} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/whatPropIsHighlighted'
import {useVal} from '@unseenco/backstage/react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import useChordial from '@unseenco/backstage/studio/uiComponents/chordial/useChodrial'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import {useShownPropRef} from '@unseenco/backstage/studio/panels/DetailPanel/shownProps'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'
import styles from './detailRows.module.css'

type ISingleRowPropEditorProps<T> = {
  propConfig: propTypes.PropTypeConfig
  pointerToProp: Pointer<T>
  editingTools: ReturnType<typeof useEditingToolsForSimplePropInDetailsPanel>
  isPropHighlightedD: Prism<PropHighlighted>
  objectKey: string
  isTransient?: boolean
}

function editorOwnsLabel(propConfig: propTypes.PropTypeConfig): boolean {
  return propConfig.type === 'number'
}

/** Whole-chip click targets (label + empty chrome) for these editors. */
function chipHostClickable(propConfig: propTypes.PropTypeConfig): boolean {
  return (
    propConfig.type === 'boolean' ||
    propConfig.type === 'string' ||
    propConfig.type === 'rgba' ||
    propConfig.type === 'image'
  )
}

export function SingleRowPropEditor<T>({
  propConfig,
  pointerToProp,
  editingTools,
  children,
  isPropHighlightedD,
  objectKey,
  isTransient,
}: React.PropsWithChildren<ISingleRowPropEditorProps<T>>): React.ReactElement<
  any,
  any
> | null {
  const label = propConfig.label ?? last(getPointerParts(pointerToProp).path)

  const title = [
    objectKey,
    'props',
    ...getPointerParts(pointerToProp).path,
  ].join('.')
  const chordialTitle = isDetailsOnly()
    ? label
    : isTransient
      ? `${title} (transient)`
      : title

  const isHighlighted = useVal(isPropHighlightedD)

  const {targetRef} = useChordial(() => {
    return {
      menuTitle: chordialTitle,
      items: editingTools.contextMenuItems,
    }
  })

  const shownPropRef = useShownPropRef(pointerToProp as Pointer<$FixMe>)
  const ownsLabel = editorOwnsLabel(propConfig)
  // A clip sets the value, so there is nothing to edit.
  const isDriven = editingTools.clipNote?.mode === 'replace'
  const interactive = chipHostClickable(propConfig) && !isDriven
  const hostClickRef = useRef<((e: React.MouseEvent) => void) | null>(null)

  const editor = React.Children.map(children, (child) => {
    if (!React.isValidElement(child)) return child
    return React.cloneElement(
      child as React.ReactElement<{
        label?: string
        embedded?: boolean
        hostClickRef?: typeof hostClickRef
      }>,
      {
        ...(ownsLabel
          ? {
              label: typeof label === 'string' ? label : String(label ?? ''),
              embedded: true,
            }
          : null),
        ...(interactive ? {hostClickRef} : null),
      },
    )
  })

  return (
    <div
      ref={shownPropRef}
      className={styles.row}
      data-prop-row=""
      data-transient={isTransient ? '' : undefined}
    >
      <span className={styles.gut}>{editingTools.controlIndicators}</span>
      <Tooltip
        disabled={isDetailsOnly()}
        content={
          <>
            {chordialTitle}
            {[editingTools.valueSource, editingTools.clipNote].map(
              (note, i) =>
                note && (
                  <React.Fragment key={i}>
                    <br />
                    {note.label}
                  </React.Fragment>
                ),
            )}
          </>
        }
      >
        <div
          className={styles.chip}
          data-detail-prop-chip=""
          data-owns-label={ownsLabel ? '' : undefined}
          data-interactive={interactive ? '' : undefined}
          data-highlighted={isHighlighted || undefined}
          data-overridden={
            editingTools.valueSource?.overridden ? '' : undefined
          }
          data-clip={editingTools.clipNote?.mode}
          ref={targetRef as $FixMe}
          onClick={
            interactive
              ? (e) => {
                  hostClickRef.current?.(e)
                }
              : undefined
          }
        >
          {!ownsLabel && <span className={styles.lbl}>{label}</span>}
          <div className={styles.slot} inert={isDriven}>
            {editor}
          </div>
        </div>
      </Tooltip>
    </div>
  )
}
