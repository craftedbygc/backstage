/*
 * @jest-environment jsdom
 */
import {getProject, onChange} from '@unseenco/backstage'
import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {pointerToPrism, prism, val} from '@unseenco/backstage/dataverse'

const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

let n = 0
const createProject = () => getProject(`End of listeners ${n++}`)
const tick = () => getCoreTicker().tick()

type Box = ISheetObject<{x: number; position: {y: number}}>
const createBox = (sheet: ISheet, key = 'Box'): Box =>
  sheet.object(key, {x: 0, position: {y: 0}})

/** Changes a value and returns how often that called `fn`. */
function callsAfterChange(fn: jest.Mock, box: Box, x: number) {
  fn.mockClear()
  box.initialValue = {x}
  tick()
  return fn.mock.calls.length
}

const isListenedTo = (box: Box) => privateAPI(box).getValues().isHot

describe('listeners of an object that is removed', () => {
  const removals: Array<[string, (sheet: ISheet) => void]> = [
    ['sheet.unload()', (sheet) => sheet.unload()],
    ['sheet.detachObject()', (sheet) => sheet.detachObject('Box')],
    [
      'project.unloadSheet()',
      ({project, address}) => project.unloadSheet(address.sheetId),
    ],
    ['project.unloadSheets()', ({project}) => project.unloadSheets()],
  ]
  test.each(removals)('end with %s', (_, remove) => {
    const sheet = createProject().sheet('Scene')
    const box = createBox(sheet)
    const fns = [jest.fn(), jest.fn(), jest.fn()]
    box.onValuesChange(fns[0])
    onChange(box.props.x, fns[1])
    onChange(box.props, fns[2])
    for (const [i, fn] of fns.entries()) {
      expect(callsAfterChange(fn, box, i + 1)).toBe(1)
    }
    expect(isListenedTo(box)).toBe(true)

    remove(sheet)

    // Nothing holds on to the object any more
    expect(isListenedTo(box)).toBe(false)
    for (const [i, fn] of fns.entries()) {
      expect(callsAfterChange(fn, box, i + 10)).toBe(0)
    }
  })

  test('are not told about a change just before', () => {
    const sheet = createProject().sheet('Scene')
    const box = createBox(sheet)
    const fn = jest.fn()
    box.onValuesChange(fn)
    fn.mockClear()

    box.initialValue = {x: 5}
    sheet.unload()
    tick()
    expect(fn).not.toHaveBeenCalled()
  })

  test('end for sheet.props() too', () => {
    const sheet = createProject().sheet('Scene')
    const props = sheet.props({speed: 1})
    const fn = jest.fn()
    props.onValuesChange(fn)
    fn.mockClear()

    sheet.unload()
    props.initialValue = {speed: 2}
    tick()
    expect(fn).not.toHaveBeenCalled()
  })

  test('have ended when onDetach runs', () => {
    const sheet = createProject().sheet('Scene')
    const box = createBox(sheet)
    box.onValuesChange(() => {})
    const onDetach = jest.fn(() => isListenedTo(box))
    box.onDetach(onDetach)

    sheet.unload()
    expect(onDetach).toHaveReturnedWith(false)
  })

  test('end when one unloads the sheet as it is made', () => {
    const sheet = createProject().sheet('Scene')
    const box = createBox(sheet)
    const before = jest.fn()
    box.onValuesChange(before)
    const fn = jest.fn(() => sheet.unload())
    const stop = box.onValuesChange(fn)

    expect(isListenedTo(box)).toBe(false)
    expect(callsAfterChange(fn, box, 1)).toBe(0)
    expect(callsAfterChange(before, box, 2)).toBe(0)
    expect(stop).not.toThrow()
  })

  test("don't come back when the object is made again", () => {
    const project = createProject()
    const old = createBox(project.sheet('Scene'))
    const oldFn = jest.fn()
    const stopOld = old.onValuesChange(oldFn)
    project.sheet('Scene').unload()

    const box = createBox(project.sheet('Scene'))
    expect(box).not.toBe(old)
    const fn = jest.fn()
    const stop = box.onValuesChange(fn)
    oldFn.mockClear()
    expect(callsAfterChange(fn, box, 1)).toBe(1)
    expect(oldFn).not.toHaveBeenCalled()

    // Neither does stopping the old one stop the new one
    stopOld()
    expect(callsAfterChange(fn, box, 2)).toBe(1)
    stop()
    expect(callsAfterChange(fn, box, 3)).toBe(0)
  })

  test('stay on other instances of the sheet, and other objects', () => {
    const project = createProject()
    const [one, two] = ['one', 'two'].map((id) => project.sheet('Scene', id))
    const removed = createBox(one)
    const others = [createBox(two), createBox(one, 'Other')]
    const fns = others.map((box) => {
      const fn = jest.fn()
      box.onValuesChange(fn)
      onChange(box.props.position.y, fn)
      return fn
    })
    removed.onValuesChange(() => {})

    one.detachObject('Box')
    expect(callsAfterChange(fns[0], others[0], 1)).toBe(1)
    expect(callsAfterChange(fns[1], others[1], 1)).toBe(1)

    one.unload()
    expect(callsAfterChange(fns[0], others[0], 2)).toBe(1)
    expect(callsAfterChange(fns[1], others[1], 2)).toBe(0)
  })

  test('can be stopped twice, and after the unload', () => {
    const sheet = createProject().sheet('Scene')
    const box = createBox(sheet)
    const fn = jest.fn()
    const other = jest.fn()
    const stop = box.onValuesChange(fn)
    const stopOther = box.onValuesChange(other)

    stop()
    stop()
    expect(callsAfterChange(fn, box, 1)).toBe(0)
    expect(callsAfterChange(other, box, 2)).toBe(1)

    sheet.unload()
    stop()
    stopOther()
    stopOther()
    expect(callsAfterChange(other, box, 3)).toBe(0)
  })

  test('last until they are stopped if they are added later', () => {
    const sheet = createProject().sheet('Scene')
    const box = createBox(sheet)
    sheet.unload()

    const fn = jest.fn()
    const stop = box.onValuesChange(fn)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(callsAfterChange(fn, box, 1)).toBe(1)
    stop()
    expect(isListenedTo(box)).toBe(false)
  })

  test('that listen to a prism, the page has to stop: it could be of anything', () => {
    const sheet = createProject().sheet('Scene')
    const box = createBox(sheet)
    const fns = [jest.fn(), jest.fn()]
    const stops = [
      onChange(
        prism(() => val(box.props.x) * 2),
        fns[0],
      ),
      onChange(pointerToPrism(box.props.x), fns[1]),
    ]

    sheet.unload()
    expect(callsAfterChange(fns[0], box, 1)).toBe(1)
    expect(callsAfterChange(fns[1], box, 2)).toBe(1)
    for (const stop of stops) stop()
    expect(isListenedTo(box)).toBe(false)
  })
})

describe('listeners of a sequence', () => {
  testFull('end when its sheet is unloaded', () => {
    const project = createProject()
    const [one, two] = ['one', 'two'].map((id) => project.sheet('Scene', id))
    const listen = (sheet: ISheet) => {
      const fn = jest.fn()
      onChange(sheet.sequence.pointer.position, fn)
      onChange(sheet.sequence.pointer, fn)
      fn.mockClear()
      return fn
    }
    const fns = [listen(one), listen(two)]

    one.unload()
    one.sequence.position = 1
    two.sequence.position = 1
    tick()
    expect(fns[0]).not.toHaveBeenCalled()
    expect(fns[1]).toHaveBeenCalledTimes(2)
  })

  testFull('end for each variant, and stay when an object goes', () => {
    const sheet = createProject().sheet('Scene')
    sheet.declareSequenceVariants(['default', 'mobile'])
    createBox(sheet)
    const {sequence} = sheet
    const fn = jest.fn()
    onChange(sequence.pointer.position, fn)
    sheet.setActiveSequenceVariant('mobile')
    fn.mockClear()

    sheet.detachObject('Box')
    sequence.position = 1
    tick()
    expect(fn).toHaveBeenCalledTimes(1)

    sheet.unload()
    sequence.position = 2
    tick()
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
