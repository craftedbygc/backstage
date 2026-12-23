/*
 * @jest-environment jsdom
 *
 * Without Studio, as on a live site. Studio's side (undo, storage, the edits)
 * is in backstage/studio/src/utils/createdObjects.test.ts.
 */
import {getProject} from '@unseenco/backstage'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {notify} from '@unseenco/backstage-shared/notify'
import globals from '@unseenco/backstage-shared/globals'
import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {val} from '@unseenco/backstage/dataverse'

let projectN = 0

const setUp = (
  createdObjects: Record<string, {factory: string}> = {},
  values: Record<string, object> = {},
) =>
  getProject('Factories ' + projectN++, {
    state: {
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      revisionHistory: ['rev'],
      sheetsById: {
        Scene: {createdObjects, staticOverrides: {byObject: values}},
      },
    } as $IntentionalAny,
  })

const star = {'Sticker / Star': {factory: 'Sticker'}}
const starAndMoon = {...star, 'Sticker / Moon': {factory: 'Sticker'}}

/** A factory whose elements are the entries of `page`. */
const registerStickers = (sheet: ISheet, page = new Map<string, number>()) => {
  const factory = sheet.factory<{x: number}>('Sticker', ({key}) => {
    page.set(key, NaN)
    sheet.object(key, {x: 0}).onValuesChange(({x}) => page.set(key, x))
    return () => page.delete(key)
  })
  return {factory, page}
}

const keysOf = (objects: readonly ISheetObject<any>[]) =>
  objects.map((o) => o.address.objectKey)
const statusOf = (sheet: ISheet) => val(privateAPI(sheet).factories.statusP)

let warn: jest.SpyInstance
let error: jest.SpyInstance
let notifyWarning: jest.SpyInstance
beforeEach(() => {
  notifyWarning = jest.spyOn(notify, 'warning').mockImplementation(() => {})
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  error = jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  notifyWarning.mockRestore()
  warn.mockRestore()
  error.mockRestore()
})

describe('sheet.factory() without Studio', () => {
  test('makes the saved objects synchronously, before project.ready', () => {
    const project = setUp(starAndMoon, {'Sticker / Star': {x: 40}})
    expect(project.isReady).toBe(false)
    const {factory, page} = registerStickers(project.sheet('Scene'))

    expect(keysOf(factory.objects)).toEqual(Object.keys(starAndMoon))
    expect(factory.objects[0].value.x).toBe(40)
    expect([...page]).toEqual([
      ['Sticker / Star', 40],
      ['Sticker / Moon', 0],
    ])
    expect(warn).not.toHaveBeenCalled()
  })

  test('nothing is made for a sheet without created objects', () => {
    const project = setUp()
    const {factory} = registerStickers(project.sheet('Other'))
    expect(factory.objects).toEqual([])
  })

  test('a factory registered late makes its objects then', async () => {
    const project = setUp(star, {'Sticker / Star': {x: 40}})
    const sheet = project.sheet('Scene')
    await project.ready
    getCoreTicker().tick()
    expect(sheet.getObjects()).toEqual([])

    expect(registerStickers(sheet).factory.objects[0].value.x).toBe(40)
  })

  test('an object whose factory is gone is left out, quietly', () => {
    const sheet = setUp({
      ...star,
      'Old / One': {factory: 'Old'},
    }).sheet('Scene')
    const {factory} = registerStickers(sheet)
    expect(keysOf(factory.objects)).toEqual(['Sticker / Star'])
    expect(keysOf(sheet.getObjects())).toEqual(['Sticker / Star'])
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })

  test('onChange is called at once, and when objects come and go', () => {
    const sheet = setUp(starAndMoon).sheet('Scene')
    const {factory} = registerStickers(sheet)
    const seen: string[][] = []
    const stop = factory.onChange((objects) => seen.push(keysOf(objects)))
    sheet.detachObject('Sticker / Star')
    stop()
    factory.dispose()
    expect(seen).toEqual([Object.keys(starAndMoon), ['Sticker / Moon']])
    expect(factory.objects).toEqual([])
  })

  test('registering again makes the objects again, on the same handle', () => {
    const sheet = setUp(starAndMoon).sheet('Scene')
    const {factory, page: before} = registerStickers(sheet)
    const [old] = factory.objects
    const counts: number[] = []
    factory.onChange((objects) => counts.push(objects.length))

    // The new code has another prop, which an existing object would reject.
    const again = sheet.factory('Sticker', ({key}) => {
      sheet.object(key, {x: 0, scale: 2})
      return () => {}
    })
    expect(before.size).toBe(0)
    expect(again).toBe(factory)
    expect(keysOf(again.objects)).toEqual(Object.keys(starAndMoon))
    expect(again.objects[0]).not.toBe(old)
    expect(again.objects[0].value).toEqual({x: 0, scale: 2})
    expect(sheet.getObjects()).toHaveLength(2)
    expect(counts).toEqual([2, 2])
  })

  test('warns in development when there is no cleanup function', () => {
    const sheet = setUp(star).sheet('Scene')
    sheet.factory('Sticker', ({key}) => {
      sheet.object(key, {x: 0})
    })
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toMatch(/doesn't return a cleanup function/)
  })

  test('an async factory still makes its object, with a warning', () => {
    const sheet = setUp(star).sheet('Scene')
    const factory = sheet.factory('Sticker', (async ({key}: any) => {
      sheet.object(key, {x: 0})
    }) as $IntentionalAny)
    expect(factory.objects).toHaveLength(1)
    expect(warn.mock.calls[0][0]).toMatch(/is async/)
  })

  test('one that throws, or makes no object, does not stop the others', () => {
    const cleanUp = jest.fn()
    const sheet = setUp({
      ...starAndMoon,
      'Empty / One': {factory: 'Empty'},
    }).sheet('Scene')
    const factory = sheet.factory('Sticker', ({key}) => {
      sheet.object(key, {x: 0})
      if (key === 'Sticker / Star') throw new Error('Oops')
      return () => {}
    })
    sheet.factory('Empty', () => cleanUp)

    expect(keysOf(factory.objects)).toEqual(['Sticker / Moon'])
    expect(keysOf(sheet.getObjects())).toEqual(['Sticker / Moon'])
    expect(cleanUp).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalledTimes(2)
    expect(statusOf(sheet)).toEqual({
      names: ['Sticker', 'Empty'],
      made: ['Sticker / Moon'],
      failed: ['Sticker / Star', 'Empty / One'],
    })
  })

  describe('a key the code uses too', () => {
    const isClash = () =>
      expect(notifyWarning.mock.calls).toEqual([
        ['Two objects are called "Sticker / Star"', expect.any(String)],
      ])

    test('the code came first', () => {
      const sheet = setUp(star, {'Sticker / Star': {x: 40}}).sheet('Scene')
      const own = sheet.object('Sticker / Star', {x: 0, y: 1})
      const {factory, page} = registerStickers(sheet)
      expect(factory.objects).toEqual([])
      expect(page.size).toBe(0)
      expect(sheet.getObjects()).toEqual([own])
      expect(own.value).toEqual({x: 40, y: 1})
      isClash()
    })

    test('the code comes later, with other props', () => {
      const sheet = setUp(star, {'Sticker / Star': {x: 40}}).sheet('Scene')
      const {factory, page} = registerStickers(sheet)
      expect(page.size).toBe(1)
      const own = sheet.object('Sticker / Star', {x: 0, y: 1})
      expect(page.size).toBe(0)
      expect(factory.objects).toEqual([])
      expect(sheet.getObjects()).toEqual([own])
      expect(own.value).toEqual({x: 40, y: 1})
      expect(statusOf(sheet).made).toEqual([])
      isClash()
    })
  })

  test('a factory can reconfigure its object later', () => {
    const sheet = setUp(star).sheet('Scene')
    const {factory} = registerStickers(sheet)
    const [object] = factory.objects
    expect(
      sheet.object('Sticker / Star', {x: 0, y: 1}, {reconfigure: true}),
    ).toBe(object)
    expect(factory.objects).toEqual([object])
  })

  test('each sheet instance gets its own copy', () => {
    const project = setUp(star, {'Sticker / Star': {x: 40}})
    const a = registerStickers(project.sheet('Scene', 'a'))
    const b = registerStickers(project.sheet('Scene', 'b'))
    expect(a.factory.objects[0].value.x).toBe(40)
    expect(b.factory.objects[0].value.x).toBe(40)
    expect(a.factory.objects[0]).not.toBe(b.factory.objects[0])

    a.factory.dispose()
    expect(a.page.size).toBe(0)
    expect(b.page.size).toBe(1)
  })

  test('unloading the sheet cleans up, and it can be made again', () => {
    const project = setUp(star)
    const {factory, page} = registerStickers(project.sheet('Scene'))
    project.sheet('Scene').unload()
    expect(page.size).toBe(0)
    expect(factory.objects).toEqual([])
    expect(
      registerStickers(project.sheet('Scene')).factory.objects,
    ).toHaveLength(1)
  })

  test('a subscription made by the factory ends with the object', () => {
    const sheet = setUp(star).sheet('Scene')
    const onValues = jest.fn()
    const {factory} = registerStickers(sheet)
    const [object] = factory.objects
    object.onValuesChange(onValues)
    factory.dispose()
    onValues.mockClear()
    object.initialValue = {x: 9}
    getCoreTicker().tick()
    expect(onValues).not.toHaveBeenCalled()
  })

  test('rejects a create that is not a function', () => {
    const sheet = setUp().sheet('Scene')
    expect(() =>
      sheet.factory('Sticker', undefined as $IntentionalAny),
    ).toThrow(/must be a function/)
  })
})
