import {initialsOf} from './initials'

describe('initialsOf', () => {
  it.each([
    ['Alex Morgan', 'AM'],
    ['Ada King Lovelace', 'AL'],
    ['  alex   morgan ', 'AM'],
    ['Alex', 'A'],
    ['alex@example.com', 'A'],
    ['alex.morgan@example.com', 'AM'],
    ['Élodie (Studio)', 'ÉS'],
    ['李 小龙', '李小'],
    ['…', '?'],
    ['', '?'],
  ])('%j → %j', (name, initials) => {
    expect(initialsOf(name)).toBe(initials)
  })
})
