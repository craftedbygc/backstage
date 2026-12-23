import {degreesToRadians, radiansToDegrees} from './degrees'
import {roundNumberToPrecision} from './numberPrecision'

describe('degrees', () => {
  it('shows an angle as it was typed', () => {
    for (const precision of [0, 1, 3]) {
      for (const typed of [0, 1, -45, 90, 123.456, 359.999, 3600]) {
        const shown = roundNumberToPrecision(typed, precision)
        const stored = degreesToRadians(shown, precision)
        expect(
          roundNumberToPrecision(radiansToDegrees(stored), precision),
        ).toBe(shown)
      }
    }
  })

  it('stores radians', () => {
    expect(degreesToRadians(180, 3)).toBeCloseTo(Math.PI, 7)
  })
})
