/*
 * @jest-environment jsdom
 */
import {
  clampSide,
  fitScale,
  listPresets,
  renamePreset,
  withPreset,
} from './previewDevices'

const phone = {width: 390, height: 844}
const big = {width: 430, height: 932}
const laptop = {width: 1280, height: 800}

describe('listPresets', () => {
  test('later lists change sizes by name, whatever its case, or add to them', () => {
    expect(
      listPresets(
        {Tablet: laptop, Phone: phone},
        {phone: big},
        {Laptop: laptop},
      ),
    ).toEqual([
      {id: 'tablet', label: 'Tablet', ...laptop},
      {id: 'phone', label: 'phone', ...big},
      {id: 'laptop', label: 'Laptop', ...laptop},
    ])
  })
})

describe('withPreset', () => {
  const sizes = {Phone: big, Laptop: laptop}

  test('changes one in its place, or adds it', () => {
    expect(Object.entries(withPreset(sizes, 'Phone', phone))).toEqual([
      ['Phone', phone],
      ['Laptop', laptop],
    ])
    expect(withPreset({}, 'Phone', big, phone)).toEqual({Phone: big})
  })
  test('leaves out one without a size, or with the size it has anyway', () => {
    expect(withPreset(sizes, 'phone', undefined)).toEqual({Laptop: laptop})
    expect(withPreset(sizes, 'Phone', phone, phone)).toEqual({Laptop: laptop})
  })
  test('renamePreset keeps the order', () => {
    expect(Object.keys(renamePreset(sizes, 'Phone', 'Big'))).toEqual([
      'Big',
      'Laptop',
    ])
  })
})

test('clampSide gives whole numbers a page can have', () => {
  expect([1, 390.4, 99999].map(clampSide)).toEqual([200, 390, 4000])
})

describe('fitScale', () => {
  test('shrinks to fit the tighter side', () => {
    expect(fitScale(phone, {width: 195, height: 844})).toBe(0.5)
    expect(fitScale(phone, {width: 390, height: 211})).toBe(0.25)
  })
  test('never grows, and never goes below zero', () => {
    expect(fitScale(phone, {width: 4000, height: 4000})).toBe(1)
    expect(fitScale(phone, {width: -20, height: 100})).toBe(0)
  })
})
