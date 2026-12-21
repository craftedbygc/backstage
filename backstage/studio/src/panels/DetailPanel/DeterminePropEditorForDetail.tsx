import React from 'react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import type {
  PropTypeConfig,
  PropTypeConfig_AllSimples,
} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {simplePropEditorByPropType} from '@unseenco/backstage/studio/propEditors/simpleEditors/simplePropEditorByPropType'
import type {PropConfigForType} from '@unseenco/backstage/studio/propEditors/utils/PropConfigForType'
import type {ISimplePropEditorReactProps} from '@unseenco/backstage/studio/propEditors/simpleEditors/ISimplePropEditorReactProps'
import DetailCompoundPropEditor from './DeterminePropEditorForDetail/DetailCompoundPropEditor'
import DetailSimplePropEditor from './DeterminePropEditorForDetail/DetailSimplePropEditor'

/**
 * Given a propConfig, this function gives the corresponding prop editor for
 * use in the details panel. {@link DeterminePropEditorForKeyframe} does the
 * same thing for the dope sheet inline prop editor on a keyframe. The main difference
 * between this function and {@link DeterminePropEditorForKeyframe} is that this
 * one shows prop editors *with* keyframe navigation controls (that look
 * like `< ・ >`).
 *
 * @param p - propConfig object for any type of prop.
 */
const DeterminePropEditorForDetail: React.FC<
  IDeterminePropEditorForDetailProps<PropTypeConfig['type']>
> = ({
  propConfig,
  visualIndentation,
  pointerToProp,
  obj,
  hideRootHeader,
  ancestorMatched,
}) => {
  if (propConfig.type === 'compound') {
    return (
      <DetailCompoundPropEditor
        obj={obj}
        visualIndentation={visualIndentation}
        pointerToProp={pointerToProp}
        propConfig={propConfig}
        hideRootHeader={hideRootHeader}
        ancestorMatched={ancestorMatched}
      />
    )
  } else if (propConfig.type === 'enum') {
    // notice: enums are not implemented, yet.
    return <></>
  } else {
    const PropEditor = simplePropEditorByPropType[propConfig.type]

    return (
      <DetailSimplePropEditor
        SimpleEditorComponent={
          PropEditor as React.FC<
            ISimplePropEditorReactProps<PropTypeConfig_AllSimples>
          >
        }
        obj={obj}
        visualIndentation={visualIndentation}
        pointerToProp={pointerToProp}
        propConfig={propConfig}
      />
    )
  }
}

export default DeterminePropEditorForDetail

type IDeterminePropEditorForDetailProps<K extends PropTypeConfig['type']> =
  IDetailEditablePropertyProps<K> & {
    visualIndentation: number
    /**
     * When true, skip the compound's own name row (diamond + label) and show
     * its children as the first level. Used by showPropsOf fieldsets.
     */
    hideRootHeader?: boolean
    /** A parent's name matched the details filter, so its children all show. */
    ancestorMatched?: boolean
  }
type IDetailEditablePropertyProps<K extends PropTypeConfig['type']> = {
  obj: SheetObject
  pointerToProp: Pointer<PropConfigForType<K>['valueType']>
  propConfig: PropConfigForType<K>
}
