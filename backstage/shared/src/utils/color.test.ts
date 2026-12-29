import {
  alphaToPercent,
  formatAlphaSuffix,
  parseHexKeepingAlpha,
  rgb2hex,
  rgba2hex,
} from './color'

describe('hex + alpha helpers', () => {
  it('rgb2hex ignores alpha', () => {
    expect(rgb2hex({r: 1, g: 0, b: 0, a: 0.5})).toBe('#ff0000')
  })

  it('formats alpha as a dim percentage, null when opaque', () => {
    expect(formatAlphaSuffix(1)).toBeNull()
    expect(formatAlphaSuffix(0.999)).toBeNull()
    expect(formatAlphaSuffix(0.5)).toBe('50%')
    expect(formatAlphaSuffix(0)).toBe('0%')
    expect(alphaToPercent(2)).toBe(100)
    expect(alphaToPercent(-1)).toBe(0)
  })

  it('keeps the current alpha for rgb hex', () => {
    expect(parseHexKeepingAlpha('#ff0000', 0.5)).toEqual({
      r: 1,
      g: 0,
      b: 0,
      a: 0.5,
    })
    expect(parseHexKeepingAlpha('f00', 0.25)?.a).toBe(0.25)
  })

  it('takes alpha from rgba hex', () => {
    expect(parseHexKeepingAlpha('#ff000000', 1)?.a).toBe(0)
    expect(parseHexKeepingAlpha('#f00f', 0.2)?.a).toBe(1)
  })

  it('doubles each digit of the short forms', () => {
    const parse = (hex: string) => rgba2hex(parseHexKeepingAlpha(hex, 1)!)
    expect(parse('#f80')).toBe('#ff8800ff')
    expect(parse('#f80c')).toBe('#ff8800cc')
  })

  it('rejects invalid input', () => {
    expect(parseHexKeepingAlpha('#ff00', 1)).not.toBeNull()
    expect(parseHexKeepingAlpha('#ff000', 1)).toBeNull()
    expect(parseHexKeepingAlpha('zzz', 1)).toBeNull()
  })
})
