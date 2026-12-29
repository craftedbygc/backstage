import type {
  IBasePropType,
  PropTypeConfig_AllSimples,
} from '@unseenco/backstage/propTypes'
import React, {useContext} from 'react'
import {useEditingToolsForSimplePropInDetailsPanel} from '@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp'
import {CommonPropsContext} from '@unseenco/backstage/studio/propEditors/commonProps/CommonPropsContext'
import {SingleRowPropEditor} from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail/SingleRowPropEditor'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {getPointerParts} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {useSimplePropEditor} from '@unseenco/backstage/studio/propEditors/simpleEditors/useSimplePropEditor'
import {last} from 'lodash-es'
import {usePropHighlight} from './usePropHighlight'
import {sheetObjectPropsTooltipNamespace} from '@unseenco/backstage-shared/utils/sheetProps'

export type IDetailSimplePropEditorProps<
  TPropTypeConfig extends IBasePropType<string, any>,
> = {
  propConfig: TPropTypeConfig
  pointerToProp: Pointer<TPropTypeConfig['valueType']>
  obj: SheetObject
  visualIndentation: number
}

/**
 * Shown in the Object details panel, changes to this editor are usually reflected at either
 * the playhead position (the `sequence.position`) or if static, the static override value.
 */
function DetailSimplePropEditor<
  TPropTypeConfig extends PropTypeConfig_AllSimples,
>({
  propConfig,
  pointerToProp,
  obj,
}: IDetailSimplePropEditorProps<TPropTypeConfig>) {
  const editingTools = useEditingToolsForSimplePropInDetailsPanel(
    pointerToProp,
    obj,
    propConfig,
  )

  const label = String(
    propConfig.label ?? last(getPointerParts(pointerToProp).path) ?? '',
  )
  const editor = useSimplePropEditor(propConfig, label)

  const commonProps = useContext(CommonPropsContext)

  const isPropHighlightedD = usePropHighlight(obj, pointerToProp)

  const isTransient = obj.template.isTransientPropPath(
    getPointerParts(pointerToProp).path,
  )

  return (
    <SingleRowPropEditor
      {...{
        editingTools: editingTools,
        propConfig,
        pointerToProp,
        isPropHighlightedD,
        objectKey:
          commonProps?.name ??
          sheetObjectPropsTooltipNamespace(
            obj.address.objectKey,
            obj.sheet.address.sheetId,
          ),
        isTransient,
        label,
        ownsLabel: editor.ownsLabel,
        clickable: editor.clickable,
        layout: editor.layout,
      }}
    >
      {(rowProps) =>
        editor.render({
          editingTools,
          propConfig,
          value: editingTools.value,
          mixed: editingTools.mixed,
          ...rowProps,
        })
      }
    </SingleRowPropEditor>
  )
}

export default React.memo(DetailSimplePropEditor)
