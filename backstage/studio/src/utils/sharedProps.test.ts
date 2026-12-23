/*
 * @jest-environment jsdom
 */
// Shared objects (`sheet.object(..., {shared})`): where values come from,
// where edits go, and what gets saved.
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type {ISheetObjectOptions} from '@unseenco/backstage/sheets/BackstageSheet'
import {types as t, onChange} from '@unseenco/backstage/coreExports'
import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import globals from '@unseenco/backstage-shared/globals'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {propHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/propHasDivergedFromSavedState'
import {objectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/objectHasDivergedFromSavedState'
import {
  propCanRevertToSavedState,
  revertPropToSavedState,
} from '@unseenco/backstage/studio/propEditors/revertPropToSavedState'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import {getObjectResetMenuItems} from '@unseenco/backstage/studio/propEditors/objectResetMenuItems'
import {getSharedMenuItems} from '@unseenco/backstage/studio/propEditors/sharedMenuItems'
import {changeSteps} from '@unseenco/backstage/studio/remoteVersions/unsavedChanges'
import {
  defaultValueOf,
  listPendingUnsavedChanges,
  revertUnsavedChanges,
  sharedValueOf,
} from '@unseenco/backstage/studio/remoteVersions/unsavedChangesDialog'
import {prism, val} from '@unseenco/backstage/dataverse'
import {
  describeSharing,
  dropValuesOnThisSheet,
  getPropValueSource,
  overrideOnThisSheet,
  resetPropToDefault,
  shareValuesOnEverySheet,
} from './sharedProps'

const props = {
  position: {x: 0, y: 0},
  roughness: t.number(0.5),
  tint: t.rgba({r: 1, g: 1, b: 1, a: 1}),
}

/** Studio Lite has static values only: tests that animate need full Studio. */
const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

type Sheets = Record<string, unknown>
const statics = (byObject: Record<string, unknown>) => ({
  staticOverrides: {byObject},
})

async function setup(
  sheetsById: Sheets = {},
  a: ISheetObjectOptions = {shared: true},
  b: ISheetObjectOptions = {shared: 'Car'},
  propsOfB: typeof props = props,
) {
  const s = await setupTestProject({
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    sheetsById,
    revisionHistory: [],
  } as ProjectState_Historic)
  const sheetA = s.projectPublic.sheet('A')
  const sheetB = s.projectPublic.sheet('B')
  const carA = sheetA.object('Car', props, a)
  const carB = sheetB.object('Props / Car', propsOfB, b)
  const studio = s.studio
  const current = () =>
    val(studio.atomP.historic.coreByProject[s.project.address.projectId])
      .sheetsById as Record<string, any>
  const edit = (
    fn: (
      stateEditors: any,
      obj: SheetObject,
      paths: Array<string[]>,
      variant: any,
    ) => void,
    obj: unknown,
    paths: string[][],
    variant = 'default',
  ) =>
    studio.transaction(({stateEditors}) =>
      fn(stateEditors, privateAPI(obj as typeof carA), paths, variant),
    )
  return {
    ...s,
    sheetA,
    sheetB,
    carA,
    carB,
    objA: privateAPI(carA),
    objB: privateAPI(carB),
    stored: (sheet: string, key: string) =>
      current()[sheet]?.staticOverrides?.byObject?.[key],
    current,
    saved: () =>
      studio.createContentOfSaveFile(s.project.address.projectId)
        .sheetsById as Record<string, any>,
    set: (pointer: any, value: any) =>
      studio.transaction((api) => api.set(pointer, value)),
    edit,
  }
}

const inPrism = <T>(fn: () => T): T => {
  const p = prism(fn)
  const stop = p.keepHot()
  const value = p.getValue()
  stop()
  return value
}

describe('shared objects: values', () => {
  test('every sheet shows the shared values, under its own', async () => {
    const {carA, carB} = await setup({
      $shared: statics({Car: {position: {x: 5, y: 6}, roughness: 0.2}}),
      B: statics({'Props / Car': {position: {x: 1}}}),
    })
    expect(carA.value.position).toEqual({x: 5, y: 6})
    expect(carB.value.position).toEqual({x: 1, y: 6})
    expect(carB.value.roughness).toBe(0.2)
  })

  test('a local prop does not read the shared value', async () => {
    const {carA, carB} = await setup(
      {$shared: statics({Car: {position: {x: 5, y: 6}, roughness: 0.2}})},
      {shared: true},
      {shared: {key: 'Car', local: ['position']}},
    )
    expect(carA.value.position).toEqual({x: 5, y: 6})
    expect(carB.value.position).toEqual({x: 0, y: 0})
    expect(carB.value.roughness).toBe(0.2)
  })

  test('unknown and invalid shared values are ignored', async () => {
    const {carB} = await setup({
      $shared: statics({Car: {roughness: 'rough', other: 1}}),
    })
    expect(carB.value.roughness).toBe(0.5)
    expect(carB.value).not.toHaveProperty('other')
  })

  test('`shared: false` stops sharing, reactively', async () => {
    const {sheetA, carA} = await setup({
      $shared: statics({Car: {roughness: 0.2}}),
    })
    const seen: number[] = []
    const stop = onChange(carA.props.roughness, (v) => seen.push(v))
    sheetA.object('Car', props, {shared: false})
    expect(carA.value.roughness).toBe(0.5)
    stop()
  })

  test('the reserved sheet id is rejected', async () => {
    const {projectPublic} = await setup()
    expect(() => projectPublic.sheet('$shared')).toThrow(/reserved/)
  })

  test('a local path that matches no prop is rejected', async () => {
    const {sheetA} = await setup()
    expect(() =>
      sheetA.object('Other', props, {shared: {local: ['nope']}}),
    ).toThrow(/shared\.local/)
  })
})

describe('shared objects: edits', () => {
  test('an edit changes every sheet, in one undo step', async () => {
    const {carA, carB, set, stored, studio} = await setup()
    set(carB.props.position.x, 7)
    expect([carA.value.position.x, carB.value.position.x]).toEqual([7, 7])
    expect(stored('$shared', 'Car')).toEqual({position: {x: 7}})
    expect(stored('B', 'Props / Car')).toBeUndefined()
    studio.undo()
    expect([carA.value.position.x, carB.value.position.x]).toEqual([0, 0])
  })

  test('setting a whole compound stores only what changed', async () => {
    const {carA, set, stored} = await setup()
    set(carA.props.position, {x: 3, y: 0})
    expect(stored('$shared', 'Car')).toEqual({position: {x: 3}})
  })

  test('a local prop is edited on its sheet', async () => {
    const {carA, carB, set, stored} = await setup(
      {},
      {shared: true},
      {shared: {key: 'Car', local: ['position']}},
    )
    set(carB.props.position.x, 7)
    expect(carA.value.position.x).toBe(0)
    expect(stored('B', 'Props / Car')).toEqual({position: {x: 7}})
  })

  test('an overridden prop is edited on its sheet, and stays overridden at the shared value', async () => {
    const {carA, carB, set, stored} = await setup({
      $shared: statics({Car: {roughness: 0.2}}),
      B: statics({'Props / Car': {roughness: 0.9}}),
    })
    set(carB.props.roughness, 0.2)
    expect(stored('B', 'Props / Car')).toEqual({roughness: 0.2})
    set(carA.props.roughness, 0.3)
    expect(carB.value.roughness).toBe(0.2)
  })

  test('setting the prop default keeps the shared value for other defaults', async () => {
    const {carA, carB, set} = await setup({}, undefined, undefined, {
      ...props,
      roughness: t.number(0.8),
    })
    set(carA.props.roughness, 0.6)
    set(carA.props.roughness, 0.5)
    expect(carB.value.roughness).toBe(0.5)
  })

  test('an edit in a variant with its own version of the object stays there', async () => {
    const {sheetA, carA, carB, objA, set, stored, current, studio} =
      await setup({
        $shared: statics({Car: {roughness: 0.2}}),
        A: {...statics({}), variantObjectOverrides: {mobile: ['Car']}},
      })
    sheetA.declareSequenceVariants(['default', 'mobile'])
    studio.transaction(({stateEditors}) =>
      setStudioActiveSequenceVariant(
        objA.sheet.address,
        'mobile' as any,
        stateEditors,
      ),
    )
    set(carA.props.roughness, 0.9)
    expect(carA.value.roughness).toBe(0.9)
    expect(carB.value.roughness).toBe(0.2)
    expect(stored('$shared', 'Car')).toEqual({roughness: 0.2})
    expect(current().A.staticOverridesByVariant.mobile.byObject.Car).toEqual({
      roughness: 0.9,
    })
  })

  test('edits in a variant that does not override the object change what it shows', async () => {
    const {sheetA, carA, carB, objA, set, stored, current, studio} =
      await setup({
        $shared: statics({Car: {roughness: 0.2, position: {x: 5}}}),
        A: statics({Car: {roughness: 0.9}}),
      })
    sheetA.declareSequenceVariants(['default', 'mobile'])
    studio.transaction(({stateEditors}) =>
      setStudioActiveSequenceVariant(
        objA.sheet.address,
        'mobile' as any,
        stateEditors,
      ),
    )

    set(carA.props.position.x, 7)
    expect(carA.value.position.x).toBe(7)
    expect(carB.value.position.x).toBe(7)

    set(carA.props.roughness, 0.4)
    expect(carA.value.roughness).toBe(0.4)
    expect(stored('A', 'Car')).toEqual({roughness: 0.4})
    expect(stored('$shared', 'Car')).toEqual({
      roughness: 0.2,
      position: {x: 7},
    })

    // The prop default, not the shared value under the sheet's own.
    studio.transaction(({stateEditors}) =>
      resetPropToDefault(stateEditors, objA, ['roughness'], 'mobile' as any),
    )
    expect(carA.value.roughness).toBe(0.5)
    expect(stored('A', 'Car')).toEqual({roughness: 0.5})
    expect(current().A.staticOverridesByVariant?.mobile).toBeUndefined()
  })

  test('unset removes the layer that shows', async () => {
    const {carB, studio, stored} = await setup({
      $shared: statics({Car: {roughness: 0.2}}),
      B: statics({'Props / Car': {roughness: 0.9}}),
    })
    studio.transaction((api) => api.unset(carB.props.roughness))
    expect(carB.value.roughness).toBe(0.2)
    studio.transaction((api) => api.unset(carB.props.roughness))
    expect(carB.value.roughness).toBe(0.5)
    expect(stored('$shared', 'Car')).toBeUndefined()
  })

  testFull('animating a prop keeps it on its sheet', async () => {
    const {carA, carB, objA, set, stored, studio} = await setup({
      $shared: statics({Car: {roughness: 0.2}}),
    })
    studio.transaction(({stateEditors}) =>
      stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
        {...objA.address, pathToProp: ['roughness']},
        objA.template.staticConfig,
      ),
    )
    set(carA.props.roughness, 0.9)
    expect(carA.value.roughness).toBe(0.9)
    expect(carB.value.roughness).toBe(0.2)
    expect(stored('$shared', 'Car')).toEqual({roughness: 0.2})
    expect(
      inPrism(() => getPropValueSource(objA, ['roughness'], 'default' as any))
        ?.label,
    ).toMatch(/Animated/)
  })
})

describe('shared objects: moving values between layers', () => {
  test('overriding pins the shown value, and survives a save', async () => {
    const {carA, carB, set, edit, saved} = await setup({
      $shared: statics({Car: {roughness: 0.2}}),
    })
    edit(overrideOnThisSheet, carB, [['roughness'], ['position', 'x']])
    expect(saved().B.staticOverrides.byObject['Props / Car']).toEqual({
      roughness: 0.2,
      position: {x: 0},
    })
    set(carA.props.roughness, 0.4)
    set(carA.props.position.x, 4)
    expect(carB.value.roughness).toBe(0.2)
    expect(carB.value.position.x).toBe(0)
  })

  test('using the shared value drops the override', async () => {
    const {carB, edit, stored} = await setup({
      $shared: statics({Car: {roughness: 0.2}}),
      B: statics({'Props / Car': {roughness: 0.9}}),
    })
    edit(dropValuesOnThisSheet, carB, [['roughness']])
    expect(carB.value.roughness).toBe(0.2)
    expect(stored('B', 'Props / Car')).toBeUndefined()
  })

  test('sharing a value on every sheet replaces the others, in one undo step', async () => {
    const before = {
      A: statics({Car: {roughness: 0.1, tint: {r: 1, g: 0, b: 0, a: 1}}}),
      B: statics({'Props / Car': {roughness: 0.9}}),
    }
    const {carA, carB, edit, stored, studio} = await setup(before)
    edit(shareValuesOnEverySheet, carA, [
      ['position', 'x'],
      ['roughness'],
      ['tint'],
    ])
    expect(carB.value.roughness).toBe(0.1)
    expect(carB.value.tint).toMatchObject({r: 1, g: 0, b: 0, a: 1})
    expect(stored('A', 'Car')).toBeUndefined()
    expect(stored('B', 'Props / Car')).toBeUndefined()
    expect(stored('$shared', 'Car')).toEqual({
      roughness: 0.1,
      tint: {r: 1, g: 0, b: 0, a: 1},
    })
    studio.undo()
    expect([carA.value.roughness, carB.value.roughness]).toEqual([0.1, 0.9])
  })

  test('sharing a default writes it when another sheet has a different default', async () => {
    const {carA, carB, edit} = await setup({}, undefined, undefined, {
      ...props,
      roughness: t.number(0.8),
    })
    edit(shareValuesOnEverySheet, carA, [['roughness']])
    expect(carB.value.roughness).toBe(0.5)
  })

  test('reset to default: everywhere for a shared value, here for an override', async () => {
    const {carA, carB, objA, objB, studio} = await setup({
      $shared: statics({Car: {roughness: 0.2, position: {x: 4}}}),
      B: statics({'Props / Car': {roughness: 0.9}}),
    })
    const reset = (obj: SheetObject, path: string[]) =>
      studio.transaction(({stateEditors}) =>
        resetPropToDefault(stateEditors, obj, path, 'default' as any),
      )
    reset(objB, ['roughness'])
    expect([carA.value.roughness, carB.value.roughness]).toEqual([0.2, 0.5])
    reset(objA, ['position', 'x'])
    expect([carA.value.position.x, carB.value.position.x]).toEqual([0, 0])
  })

  test('menus offer only what would do something', async () => {
    const {objA, objB} = await setup({
      $shared: statics({Car: {roughness: 0.2}}),
      B: statics({'Props / Car': {roughness: 0.9}}),
    })
    const labels = (obj: SheetObject, path: string[]) =>
      inPrism(() =>
        getSharedMenuItems(
          obj,
          getPropConfigByPath(obj.template.staticConfig, path)!,
          path,
          'default' as any,
        ),
      ).map((i) => i.label)
    expect(labels(objA, ['roughness'])).toEqual([
      'Override on this sheet',
      'Use this value on every sheet',
    ])
    expect(labels(objB, ['roughness'])).toEqual([
      'Use shared value',
      'Use this value on every sheet',
    ])
    expect(labels(objB, ['position'])).toEqual(['Override all on this sheet'])
    expect(
      inPrism(() => getObjectResetMenuItems(objB, 'default' as any)).map(
        (i) => i.label,
      ),
    ).toEqual([
      'Reset all to default',
      'Use shared values',
      'Use these values on every sheet',
    ])
  })

  test('names the sheets that share an object', async () => {
    const {sheetB, objA} = await setup()
    expect(describeSharing(objA.template)).toEqual(['A', 'B'])
    sheetB.object('Car 2', props, {shared: 'Car'})
    expect(describeSharing(objA.template)).toEqual([
      'A',
      'B › Props / Car',
      'B › Car 2',
    ])
  })
})

describe('shared objects: saved state', () => {
  test('the unsaved changes dialog names shared values', async () => {
    const {carB, set, edit, project} = await setup({
      $shared: statics({Car: {roughness: 0.2}}),
    })
    const listed = () =>
      listPendingUnsavedChanges().filter(
        (c) => c.projectId === project.address.projectId,
      )
    edit(overrideOnThisSheet, carB, [['roughness']])
    set(carB.props.position.x, 3)
    const changes = listed()
    const at = (sheetId: string) => changes.find((c) => c.sheetId === sheetId)!
    expect(changes).toHaveLength(2)
    expect(sharedValueOf(at('B'), 'before')).toBe(0.2)
    expect(sharedValueOf(at('$shared'), 'before')).toBeUndefined()
    expect(defaultValueOf(at('$shared'))).toBe(0)
    expect(changeSteps(at('$shared'))[1].label).toBe('Shared objects')

    revertUnsavedChanges(changes)
    expect(listed()).toEqual([])
    expect(carB.value.position.x).toBe(0)
  })

  test('shared values that equal a default are saved', async () => {
    const {saved} = await setup({
      $shared: statics({Car: {roughness: 0.5}}),
      B: statics({'Props / Car': {roughness: 0.5}}),
    })
    expect(saved().$shared.staticOverrides.byObject.Car).toEqual({
      roughness: 0.5,
    })
    expect(saved().B.staticOverrides.byObject['Props / Car']).toEqual({
      roughness: 0.5,
    })
  })

  test('a changed shared value is unsaved where it shows, and reverts', async () => {
    const {carA, carB, objA, objB, set, stored, studio} = await setup({
      $shared: statics({Car: {roughness: 0.2, position: {x: 1}}}),
      B: statics({'Props / Car': {roughness: 0.9}}),
    })
    set(carA.props.roughness, 0.3)
    expect(propHasDivergedFromSavedState(objA, ['roughness'])).toBe(true)
    expect(objectHasDivergedFromSavedState(objA)).toBe(true)
    expect(propHasDivergedFromSavedState(objB, ['roughness'])).toBe(false)
    expect(objectHasDivergedFromSavedState(objB)).toBe(false)
    expect(propCanRevertToSavedState(objB, ['roughness'])).toBe(false)

    set(carB.props.position.x, 2)
    const revert = (obj: SheetObject, path: string[]) =>
      studio.transaction(({stateEditors}) =>
        revertPropToSavedState(
          stateEditors,
          obj,
          path,
          getPropConfigByPath(obj.template.staticConfig, path)!,
        ),
      )
    revert(objA, ['roughness'])
    revert(objB, ['position', 'x'])
    expect(stored('$shared', 'Car')).toEqual({
      roughness: 0.2,
      position: {x: 1},
    })
    expect(carA.value.position.x).toBe(1)
    expect(objectHasDivergedFromSavedState(objA)).toBe(false)
  })
})
