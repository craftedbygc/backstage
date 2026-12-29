import {getPointerParts} from '@unseenco/backstage/dataverse'
import type {Pointer, Prism} from '@unseenco/backstage/dataverse'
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
  pointerToProp: Pointer<T>
  editingTools: ReturnType<typeof useEditingToolsForSimplePropInDetailsPanel>
  isPropHighlightedD: Prism<PropHighlighted>
  objectKey: string
  isTransient?: boolean
  label: string
  /** See `useSimplePropEditor`. */
  ownsLabel: boolean
  clickable: boolean
  layout: 'row' | 'block'
  /** Renders the editor, with what the row gives it. */
  children: (rowProps: {
    label?: string
    embedded?: boolean
    hostClickRef?: HostClickRef
  }) => React.ReactNode
}

type HostClickRef = React.MutableRefObject<
  ((e: React.MouseEvent) => void) | null
>

export function SingleRowPropEditor<T>({
  pointerToProp,
  editingTools,
  children,
  isPropHighlightedD,
  objectKey,
  isTransient,
  label,
  ownsLabel,
  clickable,
  layout,
}: ISingleRowPropEditorProps<T>): React.ReactElement<any, any> | null {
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
  // A clip sets the value, so there is nothing to edit.
  const isDriven = editingTools.clipNote?.mode === 'replace'
  const interactive = clickable && !isDriven
  const hostClickRef = useRef<((e: React.MouseEvent) => void) | null>(null)

  const editor = children({
    ...(ownsLabel && {label, embedded: true}),
    ...(interactive && {hostClickRef}),
  })

  return (
    <div
      ref={shownPropRef}
      className={styles.row}
      data-prop-row=""
      data-layout={layout}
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
