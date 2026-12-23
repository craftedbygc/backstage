import {fitScale, previewSize} from './previewDevices'

describe('previewSize', () => {
  test('swaps the sides when rotated', () => {
    expect(previewSize({device: 'phone'})).toEqual({width: 390, height: 844})
    expect(previewSize({device: 'phone', rotated: true})).toEqual({
      width: 844,
      height: 390,
    })
  })
})

describe('fitScale', () => {
  const phone = previewSize({device: 'phone'})

  test('shrinks to fit the tighter side', () => {
    expect(fitScale(phone, {width: 195, height: 844})).toBe(0.5)
    expect(fitScale(phone, {width: 390, height: 211})).toBe(0.25)
  })
  test('never grows, and never goes below zero', () => {
    expect(fitScale(phone, {width: 4000, height: 4000})).toBe(1)
    expect(fitScale(phone, {width: -20, height: 100})).toBe(0)
  })
})
