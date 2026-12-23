import {useMemo} from 'react'
import type {Pointer, Prism} from '@unseenco/backstage/dataverse'
import {getPointerParts, prism} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PropHighlighted} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/whatPropIsHighlighted'
import {whatPropIsHighlighted} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/whatPropIsHighlighted'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

const notHighlighted = prism((): PropHighlighted => null)

/** Whether the sequencer has the prop under the pointer. */
export function usePropHighlight<T>(
  obj: SheetObject,
  pointerToProp: Pointer<T>,
): Prism<PropHighlighted> {
  return useMemo(
    () =>
      isBackstageLiteStudio()
        ? notHighlighted
        : whatPropIsHighlighted.getIsPropHighlightedD({
            ...obj.address,
            pathToProp: getPointerParts(pointerToProp).path,
          }),
    [pointerToProp],
  )
}
