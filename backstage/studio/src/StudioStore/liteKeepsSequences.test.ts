/*
 * @jest-environment jsdom
 */
// Studio Lite edits static values only. A project animated in full Studio must
// come out of it with its keyframes as they were. `liteOnFullCore.test.ts` has
// Studio Lite with full core.
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import {val} from '@unseenco/backstage/dataverse'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import {
  propCanRevertToSavedState,
  revertPropToSavedState,
} from '@unseenco/backstage/studio/propEditors/revertPropToSavedState'
import {projectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {resetPropToDefault} from '@unseenco/backstage/studio/utils/sharedProps'
import {
  createObject,
  deleteObjects,
} from '@unseenco/backstage/studio/utils/createdObjects'

const key = 'obj' as ObjectAddressKey
const x = ['position', 'x']

const sequence = (values: number[]) => ({
  type: 'PositionalSequence',
  subUnitsPerUnit: 30,
  length: 10,
  tracksByObject: {
    [key]: {
      trackIdByPropPath: {[encodePathToProp(x)]: 'track'},
      trackData: {
        track: {
          type: 'BasicKeyframedTrack',
          keyframes: values.map((value, position) => ({
            id: `kf${position}`,
            position,
            value,
            connectedRight: true,
            handles: [0.5, 1, 0.5, 0],
            type: 'bezier',
          })),
        },
      },
    },
  },
})

async function setup(variant: 'default' | 'mobile') {
  const sequencesById = {
    default: sequence([1, 2]),
    mobile: sequence([3, 4]),
  }
  const s = await setupTestSheet({
    staticOverrides: {byObject: {[key]: {position: {x: 5}}}},
    staticOverridesByVariant: {
      mobile: {byObject: {[key]: {position: {x: 6}}}},
    },
    sequencesById,
    variantObjectOverrides: {mobile: [key]},
  } as $IntentionalAny as SheetState_Historic)
  s.sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
  setStudioActiveSequenceVariant(s.sheet.address, variant)
  s.ticker.tick()

  /** The sheet as Studio would export it. */
  const exported = (): $IntentionalAny =>
    s.studio.createContentOfSaveFile(s.sheet.address.projectId).sheetsById[
      s.sheet.address.sheetId
    ]
  /** The sheet as it is now. Exporting it would add an undo step. */
  const current = (): $IntentionalAny =>
    val(
      s.studio.atomP.historic.coreByProject[s.sheet.address.projectId]
        .sheetsById[s.sheet.address.sheetId],
    )
  return {
    ...s,
    sequencesById,
    exported,
    current,
    staticX: () => {
      const {staticOverrides, staticOverridesByVariant} = current()
      return [staticOverrides, staticOverridesByVariant.mobile].map(
        (o) => o.byObject[key]?.position?.x,
      )
    },
  }
}

// Both packages in Lite, as the `-lite` entries make them when loaded from source.
const flags = globalThis as {__BACKSTAGE_FORCE_LITE__?: boolean}
beforeEach(() => {
  flags.__BACKSTAGE_FORCE_LITE__ = true
})
afterEach(() => {
  delete flags.__BACKSTAGE_FORCE_LITE__
})

test.each(['default', 'mobile'] as const)(
  'edits to an animated prop set its static value only (%s)',
  async (variant) => {
    const s = await setup(variant)
    const saved = s.staticX()
    const withX = (value: number | undefined) =>
      variant === 'default' ? [value, 6] : [5, value]
    const expectStaticX = (expected: unknown[]) => {
      expect(s.staticX()).toEqual(expected)
      expect(s.current().sequencesById).toEqual(s.sequencesById)
    }
    expectStaticX(saved)

    const prop = s.objPublicAPI.props.position.x
    s.studio.transaction(({set}) => set(prop, 7))
    expectStaticX(withX(7))

    expect(propCanRevertToSavedState(s.obj, x)).toBe(true)
    s.studio.transaction(({stateEditors}) =>
      revertPropToSavedState(
        stateEditors,
        s.obj,
        x,
        getPropConfigByPath(s.obj.template.staticConfig, x)!,
      ),
    )
    expectStaticX(saved)
    expect(propCanRevertToSavedState(s.obj, x)).toBe(false)

    s.studio.transaction(({unset}) => unset(prop))
    expectStaticX(withX(undefined))
    s.studio.undo()
    expectStaticX(saved)

    s.studio.transaction(({stateEditors}) =>
      resetPropToDefault(stateEditors, s.obj, x, variant),
    )
    expectStaticX(withX(undefined))
    expect(s.exported().sequencesById).toEqual(s.sequencesById)
  },
)

test('an untouched project is exported as it was loaded', async () => {
  const s = await setup('default')
  expect(projectHasDivergedFromSavedState(privateAPI(s.project))).toBe(false)
  expect(s.exported().sequencesById).toEqual(s.sequencesById)
})

test('making and deleting an object leaves the other keyframes', async () => {
  const s = await setup('default')
  s.sheet.publicApi.factory('Sticker', ({key: objectKey}) => {
    s.sheet.publicApi.object(objectKey, {size: 1})
    return () => {}
  })
  const objectKey = createObject(s.sheet, 'Sticker', 'Star')
  s.ticker.tick()
  expect(Object.keys(s.exported().createdObjects)).toEqual([objectKey])

  deleteObjects([{...s.sheet.address, objectKey}])
  s.ticker.tick()
  expect(s.exported().createdObjects?.[objectKey]).toBeUndefined()
  expect(s.exported().sequencesById).toEqual(s.sequencesById)
})
