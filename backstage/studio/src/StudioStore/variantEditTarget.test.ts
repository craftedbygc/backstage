/*
 * @jest-environment jsdom
 */
// Which variant an edit goes to while a non-default one is active: that variant
// for an object overridden in it, else `default`, whose values it shows.
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {val} from '@unseenco/backstage/dataverse'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import {
  propCanRevertToSavedState,
  revertPropToSavedState,
} from '@unseenco/backstage/studio/propEditors/revertPropToSavedState'
import {
  getStudioSequence,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {resetPropToDefault} from '@unseenco/backstage/studio/utils/sharedProps'
import type {ITransactionPrivateApi} from './StudioStore'

// Studio Lite has static values only.
const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

const key = 'obj' as ObjectAddressKey
const pathToProp = ['position', 'x']
const encoded = encodePathToProp(pathToProp)

type Keyframes = Array<[position: number, value: number]>

const sequence = (id: string, keyframes: Keyframes) => ({
  type: 'PositionalSequence' as const,
  subUnitsPerUnit: 30,
  length: 10,
  tracksByObject: {
    [key]: {
      trackIdByPropPath: {[encoded]: id},
      trackData: {
        [id]: {
          type: 'BasicKeyframedTrack',
          keyframes: keyframes.map(([position, value]) => ({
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

/** A sheet shown as `mobile`. `position.x` is 0 by default. */
async function setup(state: {
  overridden?: boolean
  statics?: {default?: number; mobile?: number}
  /** Overriding an object copies its tracks, so both may have the same id. */
  tracks?: {default?: Keyframes; mobile?: Keyframes}
}) {
  const {overridden, statics = {}, tracks = {}} = state
  const byObject = (x: number | undefined) => ({
    byObject: x === undefined ? {} : {[key]: {position: {x}}},
  })
  const s = await setupTestSheet({
    staticOverrides: byObject(statics.default),
    staticOverridesByVariant: {mobile: byObject(statics.mobile)},
    sequencesById: {
      ...(tracks.default && {default: sequence('track', tracks.default)}),
      ...(tracks.mobile && {mobile: sequence('track', tracks.mobile)}),
    },
    variantObjectOverrides: overridden ? {mobile: [key]} : {},
  } as $IntentionalAny as SheetState_Historic)
  s.sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
  setStudioActiveSequenceVariant(s.sheet.address, 'mobile')
  s.ticker.tick()

  const sheetState = () =>
    val(
      s.studio.atomP.historic.coreByProject[s.project.address.projectId]
        .sheetsById[s.sheet.address.sheetId],
    ) as SheetState_Historic

  return {
    ...s,
    sheetState,
    x: s.objPublicAPI.props.position.x,
    trackId: 'track' as SequenceTrackId,
    /** The value set in each variant's own data. */
    statics: () =>
      [
        sheetState().staticOverrides,
        sheetState().staticOverridesByVariant?.mobile,
      ].map((o) => (o?.byObject[key] as $IntentionalAny)?.position?.x),
    /** The keyframes in each variant's own data. */
    tracks: () =>
      ['default', 'mobile'].map((variant) => {
        const own = sheetState().sequencesById?.[variant]?.tracksByObject[key]
        const track = own?.trackData[own.trackIdByPropPath[encoded]!]
        return track?.type === 'BasicKeyframedTrack'
          ? track.keyframes.map((k) => [k.position, k.value])
          : undefined
      }),
    /** The static value and whether it is sequenced, as `mobile` shows it. */
    shownStatic: () =>
      (s.obj.template.getStaticValues('mobile').getValue() as $IntentionalAny)
        .position?.x ?? 0,
    shownSequenced: () =>
      s.obj.template.getArrayOfValidSequenceTracks('mobile').getValue()
        .length === 1,
    /** Runs a sequencing edit as Studio's menus do: for the shown variant. */
    edit: (
      fn: (
        editors: ITransactionPrivateApi['stateEditors']['coreByProject']['historic']['sheetsById']['sequence'],
        address: typeof s.obj.address & {
          pathToProp: string[]
          sequenceVariant: string
        },
      ) => void,
    ) =>
      s.studio.transaction(({stateEditors}) =>
        fn(stateEditors.coreByProject.historic.sheetsById.sequence, {
          ...s.obj.address,
          pathToProp,
          sequenceVariant: 'mobile',
        }),
      ),
  }
}

const config = (s: Awaited<ReturnType<typeof setup>>) =>
  getPropConfigByPath(s.obj.template.staticConfig, pathToProp)!

describe('static values', () => {
  test('of an object not overridden in the variant are set on default', async () => {
    const s = await setup({})
    s.studio.transaction(({set}) => set(s.x, 5))
    expect(s.statics()).toEqual([5, undefined])
    expect(s.shownStatic()).toBe(5)
    expect(s.objPublicAPI.value.position.x).toBe(5)

    s.studio.transaction(({unset}) => unset(s.x))
    expect(s.statics()).toEqual([undefined, undefined])
    expect(s.shownStatic()).toBe(0)
  })

  test('of an overridden object are set on the variant', async () => {
    const s = await setup({overridden: true, statics: {default: 5}})
    s.studio.transaction(({set}) => set(s.x, 7))
    expect(s.statics()).toEqual([5, 7])
    expect(s.shownStatic()).toBe(7)

    s.studio.transaction(({unset}) => unset(s.x))
    expect(s.statics()).toEqual([5, undefined])
    expect(s.shownStatic()).toBe(5)
  })

  test('scrubs follow the same rule', async () => {
    for (const overridden of [false, true]) {
      const s = await setup({overridden, statics: {default: 5}})
      const scrub = s.studio.scrub()
      scrub.capture(({set}) => set(s.x, 6))
      scrub.capture(({set}) => set(s.x, 7))
      expect(s.shownStatic()).toBe(7)
      expect(s.statics()).toEqual(overridden ? [5, 7] : [7, undefined])
      scrub.discard()
      expect(s.statics()).toEqual([5, undefined])

      const committed = s.studio.scrub()
      committed.capture(({set}) => set(s.x, 8))
      committed.commit()
      expect(s.statics()).toEqual(overridden ? [5, 8] : [8, undefined])
      s.studio.undo()
      expect(s.statics()).toEqual([5, undefined])
    }
  })

  test('an override added in the same transaction counts', async () => {
    const s = await setup({statics: {default: 5}})
    s.studio.transaction(({stateEditors, set}) => {
      stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.addVariantObjectOverride(
        {...s.obj.address, variant: 'mobile'},
      )
      set(s.x, 7)
    })
    expect(s.statics()).toEqual([5, 7])
  })

  test('a value stranded in the variant is left alone and stays unread', async () => {
    const s = await setup({statics: {default: 5, mobile: 9}})
    s.studio.transaction(({set}) => set(s.x, 7))
    expect(s.statics()).toEqual([7, 9])
    expect(s.shownStatic()).toBe(7)
  })

  test('are reset and reverted where they are set', async () => {
    const s = await setup({statics: {default: 5}})
    s.studio.transaction(({set}) => set(s.x, 7))
    expect(propCanRevertToSavedState(s.obj, pathToProp)).toBe(true)
    s.studio.transaction(({stateEditors}) =>
      revertPropToSavedState(stateEditors, s.obj, pathToProp, config(s)),
    )
    expect(s.statics()).toEqual([5, undefined])
    expect(propCanRevertToSavedState(s.obj, pathToProp)).toBe(false)

    s.studio.transaction(({stateEditors}) =>
      resetPropToDefault(stateEditors, s.obj, pathToProp, 'mobile'),
    )
    expect(s.statics()).toEqual([undefined, undefined])
  })
})

describeFull('sequenced props', () => {
  test('sequencing a prop, by whether the object is overridden', async () => {
    const inherited = await setup({})
    inherited.edit((editors, a) =>
      editors.setPrimitivePropAsSequenced(a, config(inherited)),
    )
    expect(inherited.tracks()).toEqual([[], undefined])
    expect(inherited.shownSequenced()).toBe(true)

    const overridden = await setup({overridden: true})
    overridden.edit((editors, a) =>
      editors.setPrimitivePropAsSequenced(a, config(overridden)),
    )
    expect(overridden.tracks()).toEqual([undefined, []])
  })

  test('setting and unsetting a keyframe', async () => {
    const base: Keyframes = [
      [0, 1],
      [1, 2],
    ]
    const inherited = await setup({tracks: {default: base}})
    getStudioSequence(inherited.sheet).position = 1
    inherited.studio.transaction(({set}) => set(inherited.x, 9))
    const edited = [
      [0, 1],
      [1, 9],
    ]
    expect(inherited.tracks()).toEqual([edited, undefined])
    inherited.studio.transaction(({unset}) => unset(inherited.x))
    expect(inherited.tracks()).toEqual([[[0, 1]], undefined])

    const overridden = await setup({
      overridden: true,
      tracks: {default: base, mobile: base},
    })
    getStudioSequence(overridden.sheet).position = 1
    overridden.studio.transaction(({set}) => set(overridden.x, 9))
    expect(overridden.tracks()).toEqual([base, edited])
  })

  test('making a prop static', async () => {
    const base: Keyframes = [[0, 1]]
    const inherited = await setup({tracks: {default: base}})
    inherited.edit((editors, a) =>
      editors.setPrimitivePropAsStatic({...a, value: 4}),
    )
    expect(inherited.tracks()).toEqual([undefined, undefined])
    expect(inherited.statics()).toEqual([4, undefined])
    expect(inherited.shownSequenced()).toBe(false)
    expect(inherited.shownStatic()).toBe(4)

    const overridden = await setup({
      overridden: true,
      tracks: {default: base, mobile: base},
    })
    overridden.edit((editors, a) =>
      editors.setPrimitivePropAsStatic({...a, value: 4}),
    )
    expect(overridden.tracks()).toEqual([base, undefined])
    expect(overridden.statics()).toEqual([undefined, 4])
    expect(overridden.shownSequenced()).toBe(false)
  })

  test('keyframe edits reach the track the variant shows, its own or inherited', async () => {
    const base: Keyframes = [
      [0, 1],
      [1, 2],
      [2, 3],
    ]
    for (const overridden of [false, true]) {
      const s = await setup({
        overridden,
        tracks: {default: base, ...(overridden && {mobile: base})},
      })
      const {trackId} = s
      s.edit((editors, a) => {
        editors.transformKeyframes({
          ...a,
          trackId,
          keyframeIds: ['kf2' as $IntentionalAny],
          translate: 1,
          scale: 1,
          origin: 0,
          snappingFunction: (n) => n,
        })
        editors.deleteKeyframes({
          ...a,
          trackId,
          keyframeIds: ['kf1' as $IntentionalAny],
        })
      })
      // The easing and tween name editors don't pass a variant.
      s.edit((editors) =>
        editors.setKeyframeType({
          ...s.obj.address,
          trackId,
          keyframeId: 'kf0' as $IntentionalAny,
          keyframeType: 'hold',
        }),
      )
      const edited = [
        [0, 1],
        [3, 3],
      ]
      expect(s.tracks()).toEqual(
        overridden ? [base, edited] : [edited, undefined],
      )
      const typeIn = (variant: string) =>
        (
          s.sheetState().sequencesById?.[variant]?.tracksByObject[key]
            ?.trackData[trackId] as $IntentionalAny
        )?.keyframes[0].type
      expect([typeIn('default'), typeIn('mobile')]).toEqual(
        overridden ? ['bezier', 'hold'] : ['hold', undefined],
      )
    }
  })

  // Studio used to put a track in the variant, which the variant does show.
  test('a track the variant has for an object not overridden in it', async () => {
    const base: Keyframes = [[0, 1]]
    const s = await setup({tracks: {mobile: base}})
    expect(s.shownSequenced()).toBe(true)
    getStudioSequence(s.sheet).position = 0
    s.studio.transaction(({set}) => set(s.x, 9))
    expect(s.tracks()).toEqual([undefined, [[0, 9]]])

    s.edit((editors, a) => editors.setPrimitivePropAsStatic({...a, value: 4}))
    expect(s.tracks()).toEqual([undefined, undefined])
    expect(s.statics()).toEqual([4, undefined])
    expect(s.shownSequenced()).toBe(false)
    expect(s.shownStatic()).toBe(4)
  })
})
