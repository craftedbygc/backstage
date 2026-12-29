import {themeToExport} from './knobState'

test('colours that match in both modes are set once', () => {
  expect(
    themeToExport({
      radius: 4,
      dark: {accent: '#5b6cff', panel: '#10131c'},
      light: {accent: '#5b6cff'},
    }),
  ).toEqual({
    radius: 4,
    accent: '#5b6cff',
    dark: {panel: '#10131c'},
    light: {},
  })
  expect(
    themeToExport({dark: {accent: '#fff'}, light: {accent: '#fff'}}),
  ).toEqual({accent: '#fff'})
})
