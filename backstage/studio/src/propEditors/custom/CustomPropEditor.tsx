import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {ISimplePropEditorReactProps} from '@unseenco/backstage/studio/propEditors/simpleEditors/ISimplePropEditorReactProps'
import {runMount} from '@unseenco/backstage/studio/utils/runMount'
import React, {useLayoutEffect, useRef, useState} from 'react'
import styles from './CustomPropEditor.module.css'
import {createEditedProp} from './editedProp'
import type {PropEditorDefinition} from './propEditorDefinition'
import {markPropEditorAsFailed} from './propEditorRegistry'

/** Shows the editor an extension registered for a custom prop type. */
export function CustomPropEditor({
  definition,
  propConfig,
  editingTools,
  value,
  mixed = false,
  label,
}: ISimplePropEditorReactProps<PropTypeConfig_AllSimples> & {
  definition: PropEditorDefinition
  label: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const source = {value, mixed, label, tools: editingTools}
  const [{prop, update}] = useState(() => createEditedProp(source))
  const {custom} = propConfig

  useLayoutEffect(() => update(source))

  useLayoutEffect(() => {
    // New for every mount, so nothing is left of a hot-reloaded editor
    const node = document.createElement('div')
    node.dataset.layout = definition.layout ?? 'row'
    containerRef.current!.appendChild(node)
    const unmount = runMount(
      (signal) =>
        definition.mount({
          node,
          prop,
          options: custom?.editorOptions ?? {},
          studio: getStudio().publicApi,
          signal,
        }),
      (error) => markPropEditorAsFailed(definition, error),
    )
    return () => {
      unmount()
      prop.discard()
      node.remove()
    }
  }, [definition, prop, custom])

  return (
    <div ref={containerRef} className={styles.editor} data-custom-editor="" />
  )
}
