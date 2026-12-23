/*
 * @jest-environment jsdom
 */
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {val} from '@unseenco/backstage/dataverse'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import {
  propCanRevertToSavedState,
  revertPropToSavedState,
} from './revertPropToSavedState'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {propHasDivergedFromSavedState} from './propHasDivergedFromSavedState'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'

const emptySheetState = {
  staticOverrides: {byObject: {}},
}

describe('revertPropToSavedState', () => {
  test('propCanRevertToSavedState is false when values match saved json', async () => {
    const sheetState = {
      staticOverrides: {
        byObject: {
          ['obj' as ObjectAddressKey]: {
            position: {x: 10},
          },
        },
      },
    }
    const {obj} = await setupTestSheet(sheetState)

    expect(propCanRevertToSavedState(obj, ['position', 'x'])).toBe(false)
  })

  test('propCanRevertToSavedState is true when a static prop differs from saved json', async () => {
    const {studio, obj, objPublicAPI} = await setupTestSheet(emptySheetState)

    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 42)
    })

    expect(propCanRevertToSavedState(obj, ['position', 'x'])).toBe(true)
  })

  test('reverts a modified static prop back to the saved json value', async () => {
    const sheetState = {
      staticOverrides: {
        byObject: {
          ['obj' as ObjectAddressKey]: {
            position: {x: 10},
          },
        },
      },
    }
    const {studio, obj, objPublicAPI} = await setupTestSheet(sheetState)

    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 42)
    })

    expect(val(pointerDeep(obj.propsP, ['position', 'x']))).toBe(42)
    expect(propHasDivergedFromSavedState(obj, ['position', 'x'])).toBe(true)

    studio.transaction(({stateEditors}) => {
      revertPropToSavedState(
        stateEditors,
        obj,
        ['position', 'x'],
        getPropConfigByPath(obj.template.staticConfig, ['position', 'x'])!,
      )
    })

    expect(val(pointerDeep(obj.propsP, ['position', 'x']))).toBe(10)
    expect(propHasDivergedFromSavedState(obj, ['position', 'x'])).toBe(false)
    expect(propCanRevertToSavedState(obj, ['position', 'x'])).toBe(false)
  })

  test('reverts a newly overridden prop back to the saved default', async () => {
    const {studio, obj, objPublicAPI} = await setupTestSheet(emptySheetState)

    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 42)
    })

    studio.transaction(({stateEditors}) => {
      revertPropToSavedState(
        stateEditors,
        obj,
        ['position', 'x'],
        getPropConfigByPath(obj.template.staticConfig, ['position', 'x'])!,
      )
    })

    expect(val(pointerDeep(obj.propsP, ['position', 'x']))).toBe(0)
    expect(propHasDivergedFromSavedState(obj, ['position', 'x'])).toBe(false)
  })

  test("a variant's value that was never saved is removed, not replaced by the default variant's", async () => {
    const {studio, obj, sheet, objPublicAPI} = await setupTestSheet({
      staticOverrides: {
        byObject: {['obj' as ObjectAddressKey]: {position: {x: 10}}},
      },
      variantObjectOverrides: {mobile: ['obj' as ObjectAddressKey]},
    })
    sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
    studio.transaction(({stateEditors}) => {
      setStudioActiveSequenceVariant(sheet.address, 'mobile', stateEditors)
    })
    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 42)
    })
    expect(propCanRevertToSavedState(obj, ['position', 'x'])).toBe(true)

    studio.transaction(({stateEditors}) => {
      revertPropToSavedState(
        stateEditors,
        obj,
        ['position', 'x'],
        getPropConfigByPath(obj.template.staticConfig, ['position', 'x'])!,
      )
    })

    expect(val(pointerDeep(obj.propsP, ['position', 'x']))).toBe(10)
    expect(
      val(obj.template.pointerToSheetState)?.staticOverridesByVariant?.mobile
        ?.byObject?.[obj.address.objectKey],
    ).toBeUndefined()
    expect(propCanRevertToSavedState(obj, ['position', 'x'])).toBe(false)
  })
})
