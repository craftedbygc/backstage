import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import type React from 'react'
import BooleanPropEditor from './BooleanPropEditor'
import NumberPropEditor from './NumberPropEditor'
import StringLiteralPropEditor from './StringLiteralPropEditor'
import StringPropEditor from './StringPropEditor'
import RgbaPropEditor from './RgbaPropEditor'
import GradientPropEditor from './GradientPropEditor'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'
import type {PropConfigForType} from '@unseenco/backstage/studio/propEditors/utils/PropConfigForType'
import ImagePropEditor from './ImagePropEditor'
import FilePropEditor from './FilePropEditor'
import PathPropEditor from './PathPropEditor'
import {PathSummary} from './PathSummary'
import {CustomValueSummary} from '@unseenco/backstage/studio/propEditors/custom/CustomValueSummary'
import {isBackstageLiteStudioLocked} from '@unseenco/backstage/studio/utils/backstageLiteMode'

export const simplePropEditorByPropType: ISimplePropEditorByPropType = {
  number: NumberPropEditor,
  string: StringPropEditor,
  boolean: BooleanPropEditor,
  stringLiteral: StringLiteralPropEditor,
  rgba: RgbaPropEditor,
  gradient: GradientPropEditor,
  image: ImagePropEditor,
  file: FilePropEditor,
  path: isBackstageLiteStudioLocked() ? PathSummary : PathPropEditor,
  custom: CustomValueSummary,
}

type ISimplePropEditorByPropType = {
  [K in PropTypeConfig_AllSimples['type']]: React.FC<
    ISimplePropEditorReactProps<PropConfigForType<K>>
  >
}
