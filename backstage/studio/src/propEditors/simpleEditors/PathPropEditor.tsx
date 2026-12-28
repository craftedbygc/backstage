import type {PropTypeConfig_Path} from '@unseenco/backstage/propTypes'
import {Popover} from '@unseenco/backstage/studio/primitives'
import type {PathEditing} from '@unseenco/backstage/studio/paths/PathNumberField'
import {PathSettings} from '@unseenco/backstage/studio/paths/PathSettings'
import {MIXED} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import React, {useMemo, useRef} from 'react'
import {summaryOfPath} from './PathSummary'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'
import styles from './PathPropEditor.module.css'

/** A summary of a path that opens its settings. */
function PathPropEditor({
  value,
  mixed,
  propConfig,
  editingTools,
  autoFocus,
}: ISimplePropEditorReactProps<PropTypeConfig_Path>) {
  const latest = useRef({value, editingTools})
  latest.current = {value, editingTools}
  const editing = useMemo(
    (): PathEditing => ({
      read: () => latest.current.value,
      setTemporarily(path) {
        latest.current.editingTools.temporarilySetValue(path)
        return {
          commit: () => latest.current.editingTools.permanentlySetValue(path),
          discard: () => latest.current.editingTools.discardTemporaryValue(),
        }
      },
    }),
    [],
  )
  if (mixed) return <span className={styles.mixed}>{MIXED}</span>

  return (
    <Popover
      trigger={
        <button type="button" className={styles.summary} autoFocus={autoFocus}>
          {summaryOfPath(value)}
        </button>
      }
      title="Path"
      align="end"
      width={264}
    >
      <PathSettings
        value={value}
        defaultValue={propConfig.default}
        editing={editing}
        set={(path) => editingTools.permanentlySetValue(path)}
      />
    </Popover>
  )
}

export default PathPropEditor
