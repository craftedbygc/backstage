/*
 * @jest-environment jsdom
 */
import {getProject} from '@unseenco/backstage'

describe('sheetObject.onDetach', () => {
  test('runs once on detachObject, not for the re-created instance', () => {
    const sheet = getProject('on-detach-object').sheet('Scene')
    const obj = sheet.object('Box', {x: 0})
    const fn = jest.fn()
    const cancelled = jest.fn()
    obj.onDetach(fn)
    obj.onDetach(cancelled)()

    sheet.detachObject('Box')
    expect(fn).toHaveBeenCalledTimes(1)
    expect(cancelled).not.toHaveBeenCalled()

    const again = sheet.object('Box', {x: 0})
    expect(again).not.toBe(obj)
    sheet.detachObject('Box')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  test('runs for every object on sheet.unload and project.unloadSheet', () => {
    const project = getProject('on-detach-unload')
    const a = project.sheet('A')
    const b = project.sheet('B')
    const fns = [jest.fn(), jest.fn(), jest.fn()]
    a.object('One', {x: 0}).onDetach(fns[0])
    a.object('Two', {x: 0}).onDetach(fns[1])
    b.object('Three', {x: 0}).onDetach(fns[2])

    a.unload()
    expect(fns[0]).toHaveBeenCalledTimes(1)
    expect(fns[1]).toHaveBeenCalledTimes(1)
    expect(fns[2]).not.toHaveBeenCalled()

    project.unloadSheet('B')
    expect(fns[2]).toHaveBeenCalledTimes(1)
  })
})
