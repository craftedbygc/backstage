import {tabSlot} from './tabSlot'

// A narrow tab between two wide ones.
const tabs = [
  {left: 0, width: 100},
  {left: 102, width: 40},
  {left: 144, width: 100},
]

it('stays until its middle crosses that of the next tab', () => {
  expect(tabSlot(tabs, 1, 102)).toBeUndefined()
  expect(tabSlot(tabs, 1, 173)).toBeUndefined()
  expect(tabSlot(tabs, 1, 175)).toEqual({side: 'after', index: 2})
  expect(tabSlot(tabs, 1, 31)).toBeUndefined()
  expect(tabSlot(tabs, 1, 29)).toEqual({side: 'before', index: 0})
})

it('passes several tabs at once', () => {
  expect(tabSlot(tabs, 0, 500)).toEqual({side: 'after', index: 2})
  expect(tabSlot(tabs, 2, -500)).toEqual({side: 'before', index: 0})
})
