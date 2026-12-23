import {codeOfEasing} from './EasingSettings'
import {
  EASING_PRESETS,
  areEasingsSimilar,
  easingFromText,
  staysInRange,
  textOfEasing,
} from './shared'
import {rowsOf} from './useUIOptionGrid'

describe('easings as text', () => {
  test('every preset reads back as itself', () => {
    for (const {label, easing} of EASING_PRESETS) {
      if (easing === 'hold') continue
      expect([label, easingFromText(textOfEasing(easing))]).toEqual([
        label,
        easing,
      ])
    }
  })

  test.each([
    ['0.2, 0.9, 0.3, 1.1', [0.2, 0.9, 0.3, 1.1]],
    ['cubic-bezier(.2,.9,.3,1.1);', [0.2, 0.9, 0.3, 1.1]],
    ['spring(0.5)', {type: 'spring', bounce: 0.5}],
    ['spring({ bounce: .5, duration: 628 })', {type: 'spring', bounce: 0.5}],
    ['Bounce(4, 0.3)', {type: 'bounce', count: 4, height: 0.3}],
    ['bounce(4)', {type: 'bounce', count: 4, height: 0.25}],
  ])('reads %s', (text, easing) => {
    expect(easingFromText(text)).toEqual(easing)
  })

  test.each([
    '',
    '0.2, 0.9, 0.3',
    '0.2, 0.9, 0.3, ',
    '2, 0, 0, 1',
    'spring',
    'spring(',
    'spring(2)',
    'spring(0.5, 1)',
    'bounce(3, 0.2, 1)',
    'bounce(2.5)',
    'Quad Out',
    'hold',
  ])('leaves %j alone', (text) => {
    expect(easingFromText(text)).toBeNull()
  })
})

test('easings as code to copy', () => {
  expect(codeOfEasing([0.25001, 0.46, 0.45, 0.94], 1)).toBe(
    'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
  )
  expect(codeOfEasing({type: 'spring', bounce: 0.5}, 1.4)).toBe(
    'spring({bounce: 0.5, duration: 628})',
  )
  // In page mode, a tween has no length in seconds.
  expect(codeOfEasing({type: 'spring', bounce: 0.5}, undefined)).toBeUndefined()
  expect(codeOfEasing('hold', 1)).toBeUndefined()
})

test('similar easings', () => {
  expect(areEasingsSimilar([0, 0, 1, 1], [0, 0.01, 1, 1])).toBe(true)
  expect(areEasingsSimilar([0, 0, 1, 1], [0, 0.1, 1, 1])).toBe(false)
  expect(areEasingsSimilar([0, 0, 1, 1], 'hold')).toBe(false)
  expect(
    areEasingsSimilar(
      {type: 'spring', bounce: 0.5},
      {type: 'spring', bounce: 0.25},
    ),
  ).toBe(false)
})

test('clips are offered curves that stay between 0 and 1', () => {
  const labels = EASING_PRESETS.filter(({easing}) => staysInRange(easing)).map(
    ({label}) => label,
  )
  expect(labels).toContain('Quad Out')
  for (const label of ['Back Out', 'Spring', 'Bounce', 'Hold']) {
    expect(labels).not.toContain(label)
  }
})

test('each section of the grid starts on a new row', () => {
  expect(rowsOf([2, 5], 4)).toEqual([
    {start: 0, size: 2},
    {start: 2, size: 4},
    {start: 6, size: 1},
  ])
  expect(rowsOf([0, 4], 4)).toEqual([{start: 0, size: 4}])
})
