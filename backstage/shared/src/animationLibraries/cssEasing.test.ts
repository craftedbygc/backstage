import {parseCssEasing} from './cssEasing'

describe('parseCssEasing', () => {
  test('linear() with and without positions', () => {
    const even = parseCssEasing('linear(0, 0.8, 1)')!
    expect(even(0)).toBe(0)
    expect(even(0.25)).toBeCloseTo(0.4)
    expect(even(0.75)).toBeCloseTo(0.9)
    expect(even(1)).toBe(1)
    // The way browsers write it back, with a flat part.
    const placed = parseCssEasing('linear(0 0%, 0.5 20% 40%, 1 100%)')!
    expect(placed(0.1)).toBeCloseTo(0.25)
    expect(placed(0.3)).toBeCloseTo(0.5)
    expect(placed(0.7)).toBeCloseTo(0.75)
  })

  test('cubic beziers and their keywords', () => {
    expect(parseCssEasing('ease-in-out')!(0.5)).toBeCloseTo(0.5, 4)
    expect(parseCssEasing('ease-in')!(0.5)).toBeCloseTo(
      parseCssEasing('cubic-bezier(0.42, 0, 1, 1)')!(0.5),
      6,
    )
  })

  test('nothing for linear, steps and what it cannot read', () => {
    for (const easing of ['linear', 'steps(4)', 'cubic-bezier(1, 2)', '?']) {
      expect(parseCssEasing(easing)).toBeUndefined()
    }
  })
})
