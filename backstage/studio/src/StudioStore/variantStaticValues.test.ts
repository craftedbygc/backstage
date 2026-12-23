/*
 * @jest-environment jsdom
 */
// A variant's static value may only be dropped when it equals the value under
// it: the default variant's own override, else the prop default.
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

const obj = 'obj' as ObjectAddressKey

/** `position.x` defaults to 0 (see `setupTestSheet`). */
function sheetState(
  defaultOverride: Record<string, unknown> | undefined,
  mobileOverride: Record<string, unknown> | undefined,
): SheetState_Historic {
  return {
    staticOverrides: {
      byObject: defaultOverride ? {[obj]: defaultOverride} : {},
    },
    staticOverridesByVariant: mobileOverride
      ? {mobile: {byObject: {[obj]: mobileOverride}}}
      : undefined,
    variantObjectOverrides: {mobile: [obj]},
  } as SheetState_Historic
}

async function setup(state: SheetState_Historic) {
  const s = await setupTestSheet(state)
  s.sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
  const saved = () =>
    s.studio.createContentOfSaveFile(s.project.address.projectId).sheetsById[
      'Sheet' as keyof ReturnType<
        typeof s.studio.createContentOfSaveFile
      >['sheetsById']
    ]
  const shownX = (variant: string) =>
    (s.obj.template.getStaticValues(variant).getValue() as any).position?.x ?? 0
  return {...s, saved, shownX}
}

describe('variant static values that equal the prop default', () => {
  test('survive a save when the default variant holds something else', async () => {
    const {saved} = await setup(
      sheetState({position: {x: 5}}, {position: {x: 0}}),
    )

    expect(saved()?.staticOverridesByVariant?.mobile?.byObject[obj]).toEqual({
      position: {x: 0},
    })
    expect(saved()?.staticOverrides.byObject[obj]).toEqual({position: {x: 5}})
  })

  test('are still dropped on save when the default variant has no override', async () => {
    const {saved} = await setup(sheetState(undefined, {position: {x: 0}}))

    expect(
      saved()?.staticOverridesByVariant?.mobile?.byObject[obj],
    ).toBeUndefined()
  })

  test('are still dropped on save when the default variant is at the default too', async () => {
    const {saved} = await setup(
      sheetState({position: {x: 0}}, {position: {x: 0}}),
    )

    expect(
      saved()?.staticOverridesByVariant?.mobile?.byObject[obj],
    ).toBeUndefined()
    expect(saved()?.staticOverrides.byObject[obj]).toBeUndefined()
  })

  test('are compared per leaf in compound props', async () => {
    const {saved} = await setup(
      sheetState({position: {x: 5}}, {position: {x: 0, y: 0, z: 2}}),
    )

    // x differs from the default variant's 5 and stays; y equals the prop
    // default and nothing is under it, so it goes.
    expect(saved()?.staticOverridesByVariant?.mobile?.byObject[obj]).toEqual({
      position: {x: 0, z: 2},
    })
  })

  test('are stored, not unset, when edited on a variant', async () => {
    const {studio, objPublicAPI, sheet, shownX, saved} = await setup(
      sheetState({position: {x: 5}}, {position: {x: 3}}),
    )
    setStudioActiveSequenceVariant(sheet.address, 'mobile')
    expect(shownX('mobile')).toBe(3)

    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 0)
    })

    expect(shownX('mobile')).toBe(0)
    expect(shownX('default')).toBe(5)
    expect(saved()?.staticOverridesByVariant?.mobile?.byObject[obj]).toEqual({
      position: {x: 0},
    })
  })

  test('are still unset on a variant when the default variant is at the default', async () => {
    const {studio, objPublicAPI, sheet, shownX} = await setup(
      sheetState(undefined, {position: {x: 3}}),
    )
    setStudioActiveSequenceVariant(sheet.address, 'mobile')

    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 0)
    })

    expect(shownX('mobile')).toBe(0)
    studio.transaction(({drafts}) => {
      const state = drafts.historic.coreByProject[
        objPublicAPI.address.projectId
      ].sheetsById['Sheet' as never] as SheetState_Historic
      expect(
        state.staticOverridesByVariant?.mobile?.byObject[obj],
      ).toBeUndefined()
    })
  })

  test('are stored on the default variant only when they differ from the default', async () => {
    const {studio, objPublicAPI, shownX} = await setup(
      sheetState({position: {x: 5}}, undefined),
    )

    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 0)
    })

    expect(shownX('default')).toBe(0)
  })
})
