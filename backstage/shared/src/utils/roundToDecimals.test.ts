import {round} from 'lodash-es'
import roundToDecimals from './roundToDecimals'

describe(`roundToDecimals()`, () => {
  test(`rounds what is written, not the nearest float`, () => {
    expect(roundToDecimals(1.005, 2)).toBe(1.01)
    expect(roundToDecimals(3.2999974, 3)).toBe(3.3)
    expect(roundToDecimals(-1.0055, 3)).toBe(-1.005)
  })

  test(`gives what lodash's round gives`, () => {
    const values = [0, -0, 1, -1, 0.5, -0.5, 1.005, -0.0001, 123456.789]
    values.push(1e-7, -1e-7, 5e-324, 1e21, 1.7e308, Infinity, -Infinity, NaN)
    // Numbers of every size, the same ones on every run
    let seed = 1
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let i = 0; i < 2000; i++) {
      values.push((random() - 0.5) * 10 ** Math.floor(random() * 30 - 12))
    }

    for (const decimals of [0, 1, 3, 3.7, 10, 20, 300, -2, NaN, Infinity]) {
      for (const value of values) {
        const actual = roundToDecimals(value, decimals)
        const expected = round(value, decimals)
        // Tells `-0` from `0`
        if (!Object.is(actual, expected)) {
          expect([value, decimals, actual]).toEqual([value, decimals, expected])
        }
      }
    }
  })
})
