import {Color} from 'three'
import {rgba2hex} from '@unseenco/backstage-shared/utils/color'
import {applyBackstageRgbaToColor, colorToBackstageRgba} from './colorUtils'

describe('colorUtils', () => {
  test('colorToBackstageRgba matches Three.js hex for saturated colors', () => {
    for (const hex of [0xffffff, 0xff0000, 0x00ff00, 0x0000ff]) {
      const threeColor = new Color(hex)
      const backstageRgba = colorToBackstageRgba(threeColor)
      expect(rgba2hex(backstageRgba, {removeAlphaIfOpaque: true})).toBe(
        `#${threeColor.getHexString()}`,
      )
    }
  })

  test('applyBackstageRgbaToColor round-trips quantized sRGB values', () => {
    const source = new Color(0x808080)
    const rgba = colorToBackstageRgba(source)
    const target = new Color()
    applyBackstageRgbaToColor(target, rgba)
    expect(target.getHexString()).toBe(source.getHexString())
  })
})

describe('colorUtils original values', () => {
  test('writes the original channels back while at the default', () => {
    const hdr = new Color()
    hdr.setRGB(2.5, 0.123456, 0.5)
    const rgba = colorToBackstageRgba(hdr)
    const target = hdr.clone()
    target.setRGB(0, 0, 0)
    // Another colour instance has no registered original.
    applyBackstageRgbaToColor(target, {r: 1, g: 1, b: 1, a: 1})
    expect(target.r).toBeCloseTo(1)

    hdr.setRGB(2.5, 0.123456, 0.5)
    const again = colorToBackstageRgba(hdr)
    applyBackstageRgbaToColor(hdr, {
      r: Math.min(again.r, 1),
      g: again.g,
      b: again.b,
      a: 1,
    })
    expect(hdr.toArray()).toEqual([2.5, 0.123456, 0.5])
    expect(rgba.r).toBeGreaterThan(1)
  })
})
