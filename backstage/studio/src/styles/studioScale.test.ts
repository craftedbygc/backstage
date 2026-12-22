/*
 * @jest-environment jsdom
 */
import {setStudioScale} from './tokens'
import {
  getStudioRect,
  studioWindowSize,
  toStudioPx,
  toStudioRect,
} from './studioScale'

const rect = {left: 100, top: 50, width: 200, height: 80} as DOMRect

afterEach(() => setStudioScale(1))

describe('studio scale', () => {
  test('at 100%, screen px and Studio px are the same', () => {
    expect(toStudioPx(120)).toBe(120)
    expect(toStudioRect(rect)).toBe(rect)
  })

  test('screen measurements are divided by the scale', () => {
    setStudioScale(1.25)
    expect(toStudioPx(125)).toBe(100)
    expect(toStudioRect(rect)).toMatchObject({
      left: 80,
      top: 40,
      width: 160,
      height: 64,
      right: 240,
      bottom: 104,
    })
    expect(
      getStudioRect({getBoundingClientRect: () => rect} as Element).x,
    ).toBe(80)
    expect(studioWindowSize().width).toBe(window.innerWidth / 1.25)
  })
})
