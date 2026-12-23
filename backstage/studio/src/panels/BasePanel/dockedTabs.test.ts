import {maxDockedPanesWidth} from '@unseenco/backstage/studio/UIRoot/dockedLayoutConstants'
import {splitTabs} from './dockedTabs'

describe('splitTabs', () => {
  const ids = ['a', 'b', 'c', 'd', 'e']

  it('shows every tab that fits', () => {
    expect(splitTabs(['a', 'b', 'c'], 'a', 304)).toEqual({
      shown: ['a', 'b', 'c'],
      inMenu: [],
    })
  })

  it('moves the rest into the menu, and leaves room for its button', () => {
    expect(splitTabs(ids, 'b', 304)).toEqual({
      shown: ['a', 'b'],
      inMenu: ['c', 'd', 'e'],
    })
  })

  it('always shows the active tab', () => {
    expect(splitTabs(ids, 'd', 304)).toEqual({
      shown: ['a', 'd'],
      inMenu: ['b', 'c', 'e'],
    })
    expect(splitTabs(ids, 'd', 0).shown).toEqual(['d'])
  })
})

it('narrows the column to 220 before the page goes under 320', () => {
  expect(maxDockedPanesWidth(2000)).toBe(600)
  expect(maxDockedPanesWidth(320 + 340)).toBe(340)
  expect(maxDockedPanesWidth(320 + 100)).toBe(220)
})
