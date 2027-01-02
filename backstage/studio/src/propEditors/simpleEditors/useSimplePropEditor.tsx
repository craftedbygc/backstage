import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import {usePrism} from '@unseenco/backstage/react'
import {CustomPropEditor} from '@unseenco/backstage/studio/propEditors/custom/CustomPropEditor'
import {getPropEditorOf} from '@unseenco/backstage/studio/propEditors/custom/propEditorRegistry'
import React from 'react'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'
import {simplePropEditorByPropType} from './simplePropEditorByPropType'

type EditorProps = ISimplePropEditorReactProps<PropTypeConfig_AllSimples>

type SimplePropEditor = {
  render: (props: EditorProps & Record<string, unknown>) => React.ReactElement
  /** The editor draws the label itself, and fills the row edge to edge. */
  ownsLabel: boolean
  /** The whole row is a click target (label and empty chrome), through `hostClickRef`. */
  clickable: boolean
  layout: 'row' | 'block'
}

/**
 * The editor of a simple prop, and how its row looks: the one an extension has
 * for its custom type, else Studio's own for the type.
 */
export function useSimplePropEditor(
  propConfig: PropTypeConfig_AllSimples,
  label: string,
): SimplePropEditor {
  const definition = usePrism(() => getPropEditorOf(propConfig), [propConfig])
  if (definition) {
    return {
      render: (props) => (
        <CustomPropEditor {...props} definition={definition} label={label} />
      ),
      ownsLabel: false,
      clickable: false,
      layout: definition.layout ?? 'row',
    }
  }

  const {type} = propConfig
  const Editor = simplePropEditorByPropType[type] as React.FC<EditorProps>
  return {
    render: (props) => <Editor {...props} />,
    ownsLabel: type === 'number',
    clickable:
      type === 'boolean' ||
      type === 'string' ||
      type === 'rgba' ||
      type === 'gradient' ||
      type === 'image',
    layout: 'row',
  }
}
