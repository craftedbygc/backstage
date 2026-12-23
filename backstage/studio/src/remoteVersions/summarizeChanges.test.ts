import {listChangedProps} from './changedProps'
import {summarizeChangedProps} from './summarizeChanges'

const summarizeChanges = (...args: Parameters<typeof listChangedProps>) =>
  summarizeChangedProps(listChangedProps(...args))

test('counts changed leaf values per sheet', () => {
  const base = {
    sheetsById: {
      Home: {staticOverrides: {byObject: {Title: {opacity: 1, y: 0}}}},
      About: {staticOverrides: {byObject: {}}},
    },
  }
  const state = {
    sheetsById: {
      Home: {
        staticOverrides: {byObject: {Title: {opacity: 0.5, y: 0, x: 3}}},
      },
      About: {staticOverrides: {byObject: {}}},
      Footer: {staticOverrides: {byObject: {Nav: {blur: 2}}}},
    },
  }
  expect(summarizeChanges(base, state)).toEqual({
    changed: 3,
    sheets: ['Footer', 'Home'],
  })
  expect(summarizeChanges(base, base)).toEqual({changed: 0, sheets: []})
  expect(summarizeChanges(undefined, {sheetsById: {}})).toEqual({
    changed: 0,
    sheets: [],
  })
})

test('a value replaced by an object counts both', () => {
  expect(
    summarizeChanges({sheetsById: {A: {v: 1}}}, {sheetsById: {A: {v: {x: 1}}}}),
  ).toEqual({changed: 2, sheets: ['A']})
})
