import {formatAxisValue, padExtremums} from './graphAxis'

describe('formatAxisValue', () => {
  test('uses fewer decimals as the value grows', () => {
    expect(formatAxisValue(400)).toBe('400')
    expect(formatAxisValue(123.456)).toBe('123')
    expect(formatAxisValue(12.345)).toBe('12.3')
    expect(formatAxisValue(1.2345)).toBe('1.23')
  })

  test('trims trailing zeros', () => {
    expect(formatAxisValue(0.5)).toBe('0.5')
    expect(formatAxisValue(2)).toBe('2')
    expect(formatAxisValue(10)).toBe('10')
  })

  test('handles negatives, zero and non-finite values', () => {
    expect(formatAxisValue(-0.001)).toBe('0')
    expect(formatAxisValue(-12.34)).toBe('-12.3')
    expect(formatAxisValue(Number.NaN)).toBe('')
  })
})

describe('padExtremums', () => {
  it('leaves headroom above and below a range', () => {
    expect(padExtremums(0, 10)).toEqual([-1, 11])
  })
  it('gives a flat track a real range', () => {
    const [lo, hi] = padExtremums(5, 5)
    expect(lo).toBeLessThan(5)
    expect(hi).toBeGreaterThan(5)
  })
})
