import type {PropTypeConfig_StringLiteral} from '@unseenco/backstage/propTypes'
import React, {useCallback, useMemo} from 'react'
import {SegmentedControl} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'
import BasicSelect from '@unseenco/backstage/studio/uiComponents/form/BasicSelect'
import styles from './StringLiteralPropEditor.module.css'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'

function StringLiteralPropEditor<TLiteralOptions extends string>({
  propConfig,
  editingTools,
  value,
  mixed,
  autoFocus,
}: ISimplePropEditorReactProps<PropTypeConfig_StringLiteral<TLiteralOptions>>) {
  const onChange = useCallback(
    (val: TLiteralOptions) => {
      editingTools.permanentlySetValue(val)
    },
    [propConfig, editingTools],
  )

  const segmentedOptions = useMemo(
    () =>
      (Object.keys(propConfig.valuesAndLabels) as TLiteralOptions[]).map(
        (key) => ({value: key, label: propConfig.valuesAndLabels[key]}),
      ),
    [propConfig.valuesAndLabels],
  )

  return propConfig.as === 'menu' ? (
    <BasicSelect
      value={mixed ? null : value}
      onChange={onChange}
      options={propConfig.valuesAndLabels}
      autoFocus={autoFocus}
    />
  ) : (
    <SegmentedControl
      size="row"
      className={styles.segmented}
      autoFocus={autoFocus}
      allowEmpty
      value={mixed ? null : value}
      onChange={onChange}
      options={segmentedOptions}
    />
  )
}

export default StringLiteralPropEditor
