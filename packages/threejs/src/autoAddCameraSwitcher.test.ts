/*
 * @jest-environment jsdom
 */
import {OrthographicCamera, PerspectiveCamera} from 'three'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {autoAddCameraSwitcher} from './autoAddCameraSwitcher'

async function setup() {
  const {sheet, ticker} = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequence: {
      type: 'PositionalSequence',
      subUnitsPerUnit: 30,
      length: 10,
      tracksByObject: {},
    },
  })
  return {sheet: sheet.publicApi, ticker}
}

describe('autoAddCameraSwitcher', () => {
  test('registers a camera menu and follows its value', async () => {
    const {sheet, ticker} = await setup()
    const wide = new PerspectiveCamera()
    const top = new OrthographicCamera()
    const switcher = autoAddCameraSwitcher(sheet, [
      {name: 'Wide', camera: wide},
      {name: 'Top', camera: top},
    ])
    expect(switcher.sheetObject.address.objectKey).toBe('Camera switcher')
    expect(privateAPI(switcher.sheetObject).template.getTypeLabel()).toBe(
      'Camera switcher',
    )
    expect(switcher.cameras.map((c) => c.name)).toEqual(['Wide', 'Top'])
    expect(switcher.sheetObject.value).toEqual({camera: 'Wide'})
    expect(switcher.getCamera()).toBe(wide)
    expect(switcher.getCameraName()).toBe('Wide')

    const calls: Array<[unknown, string]> = []
    switcher.onChange((camera, name) => calls.push([camera, name]))
    ticker.tick()
    switcher.sheetObject.initialValue = {camera: 'Top'}
    ticker.tick()
    expect(switcher.getCamera()).toBe(top)
    expect(switcher.getCameraName()).toBe('Top')
    expect(calls).toEqual([[top, 'Top']])
  })

  test('names unnamed cameras and honours objectKey and namespace', async () => {
    const {sheet} = await setup()
    const switcher = autoAddCameraSwitcher(
      sheet,
      [new PerspectiveCamera(), new PerspectiveCamera()],
      {objectKey: 'Cuts', namespace: 'Shot / '},
    )
    expect(switcher.sheetObject.address.objectKey).toBe('Shot / Cuts')
    expect(switcher.cameras.map((c) => c.name)).toEqual(['Camera', 'Camera 2'])
  })

  test('throws for an empty list', async () => {
    const {sheet} = await setup()
    expect(() => autoAddCameraSwitcher(sheet, [])).toThrow(/at least one/)
  })

  test('unsubscribe stops notifications', async () => {
    const {sheet, ticker} = await setup()
    const switcher = autoAddCameraSwitcher(sheet, [
      {name: 'A', camera: new PerspectiveCamera()},
      {name: 'B', camera: new PerspectiveCamera()},
    ])
    const cb = jest.fn()
    const off = switcher.onChange(cb)
    off()
    ticker.tick()
    switcher.sheetObject.initialValue = {camera: 'B'}
    ticker.tick()
    expect(cb).not.toHaveBeenCalled()
    expect(switcher.getCameraName()).toBe('B')
  })

  test('dispose detaches and stops following', async () => {
    const {sheet, ticker} = await setup()
    const switcher = autoAddCameraSwitcher(sheet, [
      {name: 'A', camera: new PerspectiveCamera()},
      {name: 'B', camera: new PerspectiveCamera()},
    ])
    const cb = jest.fn()
    switcher.onChange(cb)
    switcher.dispose()
    switcher.dispose()
    expect(
      sheet.getObjects().some((o) => o.address.objectKey === 'Camera switcher'),
    ).toBe(false)
    ticker.tick()
    expect(cb).not.toHaveBeenCalled()
  })

  test('sheet.detachObject cleans up too', async () => {
    const {sheet} = await setup()
    const switcher = autoAddCameraSwitcher(sheet, [new PerspectiveCamera()])
    const cb = jest.fn()
    switcher.onChange(cb)
    sheet.detachObject('Camera switcher')
    switcher.dispose()
    expect(cb).not.toHaveBeenCalled()
  })

  test('building it again on the same key reconfigures', async () => {
    const {sheet} = await setup()
    const cams = [new PerspectiveCamera()]
    autoAddCameraSwitcher(sheet, cams)
    expect(() => autoAddCameraSwitcher(sheet, cams)).not.toThrow()
  })
})
