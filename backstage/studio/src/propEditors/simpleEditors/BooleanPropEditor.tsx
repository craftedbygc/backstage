import type {PropTypeConfig_Boolean} from '@unseenco/backstage/propTypes'
import React, {useCallback, useLayoutEffect} from 'react'
import BasicToggle from '@unseenco/backstage/studio/uiComponents/form/BasicToggle'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'

function BooleanPropEditor({
  propConfig,
  editingTools,
  value,
  mixed,
  autoFocus,
  hostClickRef,
}: ISimplePropEditorReactProps<PropTypeConfig_Boolean>) {
  const onChange = useCallback(
    (next: boolean) => {
      editingTools.permanentlySetValue(next)
    },
    [propConfig, editingTools],
  )

  useLayoutEffect(() => {
    if (!hostClickRef) return
    hostClickRef.current = () => {
      onChange(mixed || !value)
    }
    return () => {
      hostClickRef.current = null
    }
  }, [hostClickRef, onChange, value, mixed])

  return (
    <BasicToggle
      value={mixed ? null : value}
      onChange={onChange}
      autoFocus={autoFocus}
    />
  )
}

export default BooleanPropEditor
