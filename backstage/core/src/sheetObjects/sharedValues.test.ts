/*
 * @jest-environment jsdom
 */
import {getProject, types, val} from '@unseenco/backstage'
import {createRafDriver} from '@unseenco/backstage/rafDrivers'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {createSharedLinkLookup} from '@unseenco/backstage-shared/utils/sharedObjects'
import type {ISheetObject} from '@unseenco/backstage'

let id = 0
const createProject = (sheetsById: {} = {}) =>
  getProject('Shared values ' + id++, {
    state: {
      sheetsById,
      definitionVersion: '0.4.0',
      revisionHistory: ['r'],
    } as any,
  })

const countCalls = (object: ISheetObject<any>) => {
  const driver = createRafDriver()
  let calls = 0
  object.onValuesChange(() => calls++, driver)
  return {
    /** The number of calls since the last time. */
    next: () => {
      driver.tick(0)
      const result = calls
      calls = 0
      return result
    },
  }
}

describe('values that objects share', () => {
  test('an initial value is read again when the page changes it and sets it again', () => {
    const position = {x: 1, y: 1}
    const config = {position: {x: 0, y: 0}, scale: {x: 1}}
    const box = createProject().sheet('A').object('Box', config)
    const xOfBox = () => val(box.props.position.x)
    box.initialValue = {position}
    expect(xOfBox()).toBe(1)
    position.x = 2
    box.initialValue = {position}
    expect(xOfBox()).toBe(2)

    const calls = countCalls(box)
    calls.next()
    position.x = 3
    box.initialValue = {position}
    expect(calls.next()).toBe(1)
    expect(box.value.position.x).toBe(3)
  })

  test('writing to the values of an object leaves the defaults alone', () => {
    const project = createProject()
    const config = {x: 0, y: 0}
    const one = project.sheet('A', 'one').object('Box', config)
    const two = project.sheet('A', 'two').object('Box', config)
    ;(one.value as any).x = 5
    expect(val(two.props.x)).toBe(0)
    one.initialValue = {y: 1}
    expect(one.value).toEqual({x: 0, y: 1})
  })

  test('another instance does not make the first one start over', () => {
    const project = createProject()
    const config = () => ({x: types.number(1, {range: [0, 5]}), a: {b: 'c'}})
    const first = countCalls(project.sheet('A', 'one').object('Box', config()))
    expect(first.next()).toBe(1)
    project.sheet('A', 'two').object('Box', config())
    expect(first.next()).toBe(0)
  })

  test('nor does one with the same options, at once or at the next edit', () => {
    const project = createProject({
      $shared: {staticOverrides: {byObject: {Common: {x: 7, y: 7}}}},
    })
    const add = (instance: string, transient: string[]) =>
      project
        .sheet('A', instance)
        .object(
          'Box',
          {x: 0, y: 0, z: 0},
          {transient, static: ['y'], shared: {key: 'Common', local: ['z']}},
        )
    const one = add('one', ['z'])
    const first = countCalls(one)
    expect(first.next()).toBe(1)
    add('two', ['z'])
    expect(first.next()).toBe(0)
    const state = privateAPI(project)['_onDiskStateAtom'] as any
    state.setByPointer((p: any) => p.historic.sheetsById.A, {
      staticOverrides: {byObject: {Other: {x: 1}}},
    })
    expect(first.next()).toBe(0)

    // Transient props have no saved value, so not a shared one either
    add('three', ['x', 'z'])
    expect(first.next()).toBe(1)
    expect(one.value).toEqual({x: 0, y: 7, z: 0})
  })

  test('an object that is made again without `shared` is no longer linked', () => {
    const sheet = createProject().sheet('A')
    const box = sheet.object('Box', {x: 0}, {shared: true})
    const {projectId, sheetId, objectKey} = privateAPI(box).address
    const getLink = () => createSharedLinkLookup(projectId)(sheetId, objectKey)
    expect(getLink()).toMatchObject({objectKey})
    sheet.unload()
    sheet.project.sheet('A').object('Box', {x: 0}, {shared: false})
    expect(getLink()).toBe(undefined)
  })

  test('an object that is made again uses the functions of a hot reloaded custom type', () => {
    const project = createProject({
      A: {staticOverrides: {byObject: {Box: {size: 5}}}},
    })
    const sheet = project.sheet('A')
    const make = (factor: number) =>
      sheet.object('Box', {
        size: types.custom('acme/size', {
          default: 0,
          sanitize: (json) =>
            typeof json === 'number' ? json * factor : undefined,
        }),
      })
    expect(make(1).value.size).toBe(5)
    sheet.detachObject('Box')
    expect(make(10).value.size).toBe(50)
  })

  test('an edit of one object does not call the listeners of another', () => {
    const project = createProject({
      A: {
        staticOverrides: {byObject: {Box: {x: 1}, Other: {x: 1}}},
        staticOverridesByVariant: {mobile: {byObject: {Box: {a: {b: 'd'}}}}},
        variantObjectOverrides: {mobile: ['Box']},
      },
    })
    const sheet = project.sheet('A')
    sheet.declareSequenceVariants(['default', 'mobile'])
    const box = countCalls(
      sheet.object(
        'Box',
        {x: 0, a: {b: 'c'}, mouse: 0, image: types.image('', {persist: false})},
        {transient: ['mouse']},
      ),
    )
    sheet.object('Other', {x: 0})
    const state = privateAPI(project)['_onDiskStateAtom'] as any
    const edit = (x: number) => {
      state.setByPointer(
        (p: any) => p.historic.sheetsById.A.staticOverrides.byObject.Other.x,
        x,
      )
      state.setByPointer(
        (p: any) => p.ahistoric.sheetsById.A.staticOverrides.byObject.Other.x,
        x,
      )
    }
    expect(box.next()).toBe(1)
    edit(2)
    expect(box.next()).toBe(0)
    sheet.setActiveSequenceVariant('mobile')
    expect(box.next()).toBe(1)
    edit(3)
    expect(box.next()).toBe(0)
  })

  test('nor when instances show different variants', () => {
    const project = createProject({
      A: {
        staticOverrides: {byObject: {Box: {x: 1}}},
        staticOverridesByVariant: {
          mobile: {byObject: {Box: {x: 2}}},
          tablet: {byObject: {Box: {x: 3}}},
        },
        variantObjectOverrides: {mobile: ['Box'], tablet: ['Box']},
      },
    })
    const boxes = ['mobile', 'tablet'].map((variant) => {
      const sheet = project.sheet('A', variant)
      sheet.declareSequenceVariants(['default', 'mobile', 'tablet'])
      sheet.setActiveSequenceVariant(variant)
      return countCalls(sheet.object('Box', {x: 0}))
    })
    expect(boxes.map((box) => box.next())).toEqual([1, 1])
    const state = privateAPI(project)['_onDiskStateAtom'] as any
    state.setByPointer(
      (p: any) => p.historic.sheetsById.A.staticOverrides.byObject.Other,
      {x: 1},
    )
    expect(boxes.map((box) => box.next())).toEqual([0, 0])
  })
})
