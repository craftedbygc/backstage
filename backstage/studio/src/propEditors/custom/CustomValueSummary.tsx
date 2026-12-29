import type {PropTypeConfig_Custom} from '@unseenco/backstage/propTypes'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {ISimplePropEditorReactProps} from '@unseenco/backstage/studio/propEditors/simpleEditors/ISimplePropEditorReactProps'
import {MIXED} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import React from 'react'
import styles from './CustomPropEditor.module.css'

/** A custom value as text, while no extension has an editor for its type. */
export function CustomValueSummary({
  propConfig,
  value,
  mixed,
}: ISimplePropEditorReactProps<PropTypeConfig_Custom<unknown>>) {
  return (
    <Tooltip
      content={`No editor for “${propConfig.custom.name}”. An extension can add one with propEditors.`}
    >
      <span className={styles.json}>
        {mixed ? MIXED : JSON.stringify(value)}
      </span>
    </Tooltip>
  )
}
