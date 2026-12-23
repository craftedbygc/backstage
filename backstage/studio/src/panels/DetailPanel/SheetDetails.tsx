import React from 'react'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {Pointer} from '@unseenco/backstage/dataverse'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import DeterminePropEditorForDetail from './DeterminePropEditorForDetail'
import {useVal} from '@unseenco/backstage/react'
import {IsOwnRowsContext} from './shownProps'
import DetailsButtons from './detailsButtons/DetailsButtons'
import uniqueKeyForAnyObject from '@unseenco/backstage-shared/utils/uniqueKeyForAnyObject'

const SheetDetails: React.FC<{
  sheetPropsObject: SheetObject
}> = ({sheetPropsObject}) => {
  const config = useVal(sheetPropsObject.template.configPointer)

  return (
    <>
      <IsOwnRowsContext.Provider value={true}>
        <DeterminePropEditorForDetail
          key={uniqueKeyForAnyObject(sheetPropsObject)}
          obj={sheetPropsObject}
          pointerToProp={sheetPropsObject.propsP as Pointer<$FixMe>}
          propConfig={config}
          visualIndentation={1}
        />
      </IsOwnRowsContext.Provider>
      <DetailsButtons sheet={sheetPropsObject.sheet} />
    </>
  )
}

export default SheetDetails
