/*
 * @jest-environment jsdom
 */
import {
  loadPlacement,
  PLACEMENT_KEY,
  savePlacement,
} from './remoteEditorPlacement'

const single = {availWidth: 1920, availHeight: 1040, isExtended: false}

const windowAt = (left: number, top: number, width = 800, height = 600) =>
  ({
    screenX: left,
    screenY: top,
    innerWidth: width,
    innerHeight: height,
    localStorage,
  }) as unknown as Window

describe('remote editor window placement', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => jest.restoreAllMocks())

  it('restores what was saved', () => {
    savePlacement(windowAt(100, 50))
    expect(loadPlacement(single)).toEqual({
      left: 100,
      top: 50,
      width: 800,
      height: 600,
    })
  })

  it('brings a window from an unplugged monitor back on screen', () => {
    savePlacement(windowAt(2500, -900, 2400, 600))
    expect(loadPlacement(single)).toEqual({
      left: 0,
      top: 0,
      width: 1920,
      height: 600,
    })
  })

  it('leaves the position to the browser with several monitors', () => {
    savePlacement(windowAt(2500, 100))
    expect(loadPlacement({...single, isExtended: true})?.left).toBe(2500)
  })

  it('ignores a minimised window and unreadable values', () => {
    savePlacement(windowAt(-32000, -32000, 0, 0))
    expect(loadPlacement(single)).toBeUndefined()
    localStorage.setItem(PLACEMENT_KEY, '{"left":1')
    expect(loadPlacement(single)).toBeUndefined()
  })

  it('does nothing when storage is unavailable', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => savePlacement(windowAt(1, 1))).not.toThrow()
    expect(loadPlacement(single)).toBeUndefined()
  })
})
