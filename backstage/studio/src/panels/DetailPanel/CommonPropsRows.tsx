import type {Pointer} from '@unseenco/backstage/dataverse'
import type {PropTypeConfig_Compound} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import uniqueKeyForAnyObject from '@unseenco/backstage-shared/utils/uniqueKeyForAnyObject'
import {CommonPropsContext} from '@unseenco/backstage/studio/propEditors/commonProps/CommonPropsContext'
import {createCommonProps} from '@unseenco/backstage/studio/propEditors/commonProps/createCommonProps'
import React, {useMemo} from 'react'
import DeterminePropEditorForDetail from './DeterminePropEditorForDetail'

/**
 * The rows of "Shared props": those of the first object, with tools that edit
 * every object.
 */
const CommonPropsRows: React.FC<{
  objects: SheetObject[]
  propConfig: PropTypeConfig_Compound<$IntentionalAny>
}> = ({objects, propConfig}) => {
  const commonProps = useMemo(
    () => createCommonProps(objects),
    [objects, propConfig],
  )
  return (
    <CommonPropsContext.Provider value={commonProps}>
      <DeterminePropEditorForDetail
        // A row can't switch to other tools
        key={uniqueKeyForAnyObject(commonProps)}
        obj={objects[0]}
        pointerToProp={objects[0].propsP as Pointer<$IntentionalAny>}
        propConfig={propConfig}
        visualIndentation={1}
        hideRootHeader
      />
    </CommonPropsContext.Provider>
  )
}

export default CommonPropsRows
