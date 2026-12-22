/*
 * @jest-environment jsdom
 */
import {getProject, types} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {SHEET_PROPS_OBJECT_KEY} from '@unseenco/backstage-shared/utils/sheetProps'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {
  asKeyframeId,
  asSequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'

describe('sheet.props', () => {
  test('creates a hidden carrier object and excludes it from getObjects', async () => {
    const project = getProject('sheet-props-test')
    const sheet = project.sheet('Scene')
    const globals = sheet.props({brightness: types.number(1)})

    expect(globals.value.brightness).toBe(1)
    expect(sheet.getObjects()).toHaveLength(0)
    expect(privateAPI(sheet).getSheetPropsObject()?.address.objectKey).toBe(
      SHEET_PROPS_OBJECT_KEY,
    )
  })

  test('sheet.object rejects the reserved sheet props key', () => {
    const project = getProject('sheet-props-reserved-key')
    const sheet = project.sheet('Scene')
    expect(() => sheet.object(SHEET_PROPS_OBJECT_KEY, {x: 0})).toThrow()
  })

  test('detachObject rejects sheet props carrier', () => {
    const project = getProject('sheet-props-detach')
    const sheet = project.sheet('Scene')
    sheet.props({x: 0})
    expect(() => sheet.detachObject(SHEET_PROPS_OBJECT_KEY)).toThrow()
  })

  test('static overrides ignore non-default sequence variants', async () => {
    const {sheet, studio} = await setupTestSheet({
      staticOverrides: {byObject: {}},
    })
    const sheetPublicAPI = sheet.publicApi
    sheetPublicAPI.declareSequenceVariants(['default', 'mobile'])
    const globals = sheetPublicAPI.props({level: types.number(0)})

    studio.transaction(({stateEditors}) => {
      const sheetState = stateEditors.coreByProject.historic.sheetsById._ensure(
        {
          projectId: sheet.address.projectId,
          sheetId: sheet.address.sheetId,
        },
      )
      sheetState.staticOverrides.byObject[SHEET_PROPS_OBJECT_KEY] = {level: 1}
      sheetState.staticOverridesByVariant ??= {}
      sheetState.staticOverridesByVariant.mobile = {
        byObject: {[SHEET_PROPS_OBJECT_KEY]: {level: 99}},
      }
    })

    sheetPublicAPI.setActiveSequenceVariant('mobile')
    expect(globals.value.level).toBe(1)
  })

  // core-lite has no sequences
  const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

  testFull(
    'keeps sequenced values when the sequence variant changes',
    async () => {
      const trackId = asSequenceTrackId('1')
      const keyframe = (id: string, position: number, value: number) => ({
        id: asKeyframeId(id),
        position,
        connectedRight: true,
        handles: [0.5, 0.5, 0.5, 0.5] as [number, number, number, number],
        type: 'bezier' as const,
        value,
      })
      const {sheet} = await setupTestSheet({
        staticOverrides: {byObject: {}},
        sequence: {
          type: 'PositionalSequence',
          length: 20,
          subUnitsPerUnit: 30,
          tracksByObject: {
            [SHEET_PROPS_OBJECT_KEY]: {
              trackIdByPropPath: {[encodePathToProp(['level'])]: trackId},
              trackData: {
                [trackId]: {
                  type: 'BasicKeyframedTrack',
                  keyframes: [keyframe('0', 0, 3), keyframe('1', 20, 6)],
                },
              },
            },
          },
        },
      })
      const sheetPublicAPI = sheet.publicApi
      sheetPublicAPI.declareSequenceVariants(['default', 'mobile'])
      const globals = sheetPublicAPI.props({level: types.number(0)})

      // `value` keeps the prism hot, which is needed to see a stale result
      expect(globals.value.level).toBe(3)
      sheetPublicAPI.setActiveSequenceVariant('mobile')
      expect(globals.value.level).toBe(3)
    },
  )
})
