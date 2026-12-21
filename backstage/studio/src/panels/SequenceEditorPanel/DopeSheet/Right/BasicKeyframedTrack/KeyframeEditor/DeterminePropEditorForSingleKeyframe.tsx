import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import React, {useRef} from 'react'
import styles from './KeyframeValuePopover.module.css'

import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import type {ISimplePropEditorReactProps} from '@unseenco/backstage/studio/propEditors/simpleEditors/ISimplePropEditorReactProps'
import {simplePropEditorByPropType} from '@unseenco/backstage/studio/propEditors/simpleEditors/simplePropEditorByPropType'
import type {
  EditingOptionsTree,
  PrimitivePropEditingOptions,
} from './useSingleKeyframeInlineEditorPopover'
import last from 'lodash-es/last'
import {useTempTransactionEditingTools} from './useTempTransactionEditingTools'
import {valueInProp} from '@unseenco/backstage-shared/propTypes/utils'
import {
  getStudioSequence,
  getStudioTrackSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {ChevronDown} from '@unseenco/backstage/studio/uiComponents/icons'

const INDENT_PX = 14
/** Extra inset for hierarchy section titles (transform, position, …). */
const SECTION_LABEL_BASE_PADDING_PX = 10
const PROP_ROW_BASE_PADDING_PX = 10

function sectionLabelPaddingLeft(indent: number): number {
  return SECTION_LABEL_BASE_PADDING_PX + indent * INDENT_PX
}

function propRowPaddingLeft(indent: number): number {
  return PROP_ROW_BASE_PADDING_PX + indent * INDENT_PX
}

function HierarchySectionLabel({
  indent,
  children,
}: {
  indent: number
  children: React.ReactNode
}) {
  return (
    <div
      className={styles.section}
      style={{paddingLeft: `${sectionLabelPaddingLeft(indent)}px`}}
    >
      <span className={styles.sectionText}>{children}</span>
      <span className={styles.sectionChevron} aria-hidden>
        <ChevronDown width={12} height={12} />
      </span>
    </div>
  )
}

function editorOwnsLabel(propType: string): boolean {
  return propType === 'number'
}

function chipHostClickable(propType: string): boolean {
  return (
    propType === 'boolean' ||
    propType === 'string' ||
    propType === 'rgba' ||
    propType === 'image'
  )
}

/**
 * Given a propConfig, this function gives the corresponding prop editor for
 * use in the dope sheet inline prop editor on a keyframe.
 * {@link DeterminePropEditorForDetail} does the same thing for the details panel. The main difference
 * between this function and {@link DeterminePropEditorForDetail} is that this
 * one shows prop editors *without* keyframe navigation controls (that look
 * like `< ・ >`).
 *
 * @param p - propConfig object for any type of prop.
 */
export function DeterminePropEditorForKeyframeTree(
  p: EditingOptionsTree & {autoFocusInput?: boolean; indent: number},
) {
  if (p.type === 'sheetObject') {
    return (
      <>
        <HierarchySectionLabel indent={p.indent}>
          {sheetObjectDisplayName(p.sheetObject.address.objectKey)}
        </HierarchySectionLabel>
        {p.children.map((c, i) => (
          <DeterminePropEditorForKeyframeTree
            key={i}
            {...c}
            autoFocusInput={p.autoFocusInput && i === 0}
            indent={p.indent + 1}
          />
        ))}
      </>
    )
  } else if (p.type === 'propWithChildren') {
    const label = p.propConfig.label ?? last(p.pathToProp)
    return (
      <>
        <HierarchySectionLabel indent={p.indent}>{label}</HierarchySectionLabel>
        {p.children.map((c, i) => (
          <DeterminePropEditorForKeyframeTree
            key={i}
            {...c}
            autoFocusInput={p.autoFocusInput && i === 0}
            indent={p.indent + 1}
          />
        ))}
      </>
    )
  } else {
    return (
      <PrimitivePropEditor
        {...p}
        autoFocusInput={p.autoFocusInput}
        indent={p.indent}
      />
    )
  }
}

function PrimitivePropEditor(
  p: PrimitivePropEditingOptions & {autoFocusInput?: boolean; indent: number},
) {
  const label = p.propConfig.label ?? last(p.pathToProp)
  const editingTools = useEditingToolsForKeyframeEditorPopover(p)
  const labelText = typeof label === 'string' ? label : String(label ?? '')
  const hostClickRef = useRef<((e: React.MouseEvent) => void) | null>(null)

  if (p.propConfig.type === 'enum') {
    // notice: enums are not implemented, yet.
    return <></>
  }

  const PropEditor = simplePropEditorByPropType[p.propConfig.type] as React.FC<
    ISimplePropEditorReactProps<PropTypeConfig_AllSimples>
  >

  const ownsLabel = editorOwnsLabel(p.propConfig.type)
  const interactive = chipHostClickable(p.propConfig.type)
  const rowPaddingLeftPx = propRowPaddingLeft(p.indent)

  return (
    <div className={styles.row}>
      <div
        className={styles.chip}
        data-detail-prop-chip=""
        data-interactive={interactive || undefined}
        style={
          ownsLabel ? undefined : {padding: `0 10px 0 ${rowPaddingLeftPx}px`}
        }
        onClick={
          interactive
            ? (e) => {
                hostClickRef.current?.(e)
              }
            : undefined
        }
      >
        {!ownsLabel && <div className={styles.propName}>{labelText}</div>}
        <div
          className={styles.inputSlot}
          data-full-bleed={ownsLabel || undefined}
        >
          <PropEditor
            editingTools={editingTools}
            propConfig={p.propConfig}
            value={valueInProp(p.keyframe.value, p.propConfig)}
            autoFocus={p.autoFocusInput}
            {...(ownsLabel
              ? {
                  label: labelText,
                  embedded: true,
                  contentPadding: `0 10px 0 ${rowPaddingLeftPx}px`,
                }
              : {})}
            {...(interactive ? {hostClickRef} : {})}
          />
        </div>
      </div>
    </div>
  )
}

// These editing tools are distinct from the editing tools used in the
// prop editors in the details panel: These editing tools edit the value of a keyframe
// while the details editing tools edit the value of the sequence at the playhead
// (potentially creating a new keyframe).
function useEditingToolsForKeyframeEditorPopover(
  props: PrimitivePropEditingOptions,
) {
  const obj = props.sheetObject
  return useTempTransactionEditingTools(({stateEditors}, value) => {
    const newKeyframe = {...props.keyframe, value}
    stateEditors.coreByProject.historic.sheetsById.sequence.replaceKeyframes({
      ...obj.address,
      trackId: props.trackId,
      keyframes: [newKeyframe],
      snappingFunction: getStudioSequence(obj.sheet).closestGridPosition,
      sequenceVariant: getStudioTrackSequenceVariant(obj, props.trackId),
    })
  }, obj)
}
