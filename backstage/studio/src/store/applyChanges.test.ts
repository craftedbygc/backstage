import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {applyChanges} from './applyChanges'

// `own` is the person's state, `shown` the one with the agent's edits, and
// `edited` the shown one after an edit by the person.

const withSheet = (sheet: object) =>
  ({
    coreByProject: {P: {sheetsById: {S: sheet}, revisionHistory: []}},
  }) as $IntentionalAny
const sheetOf = (s: $IntentionalAny) => s.coreByProject.P.sheetsById.S

const carry = (own: object, shown: object, edited: object) =>
  sheetOf(applyChanges(withSheet(shown), withSheet(edited), withSheet(own)))

describe('a sheet without static overrides', () => {
  // A hand-written or old state file can lack them; core reads such sheets.
  const sheet = {sequencesById: {default: {length: 5, tracksByObject: {}}}}

  test('takes an edit that adds none', () => {
    const {default: seq} = sheet.sequencesById
    const agent = {sequencesById: {default: {...seq, length: 6}}}
    const edited = {
      sequencesById: {default: {...seq, length: 6, subUnitsPerUnit: 60}},
    }
    expect(carry(sheet, agent, edited).sequencesById.default).toEqual({
      ...seq,
      subUnitsPerUnit: 60,
    })
  })

  test('takes its first one', () => {
    const {default: seq} = sheet.sequencesById
    const agent = {sequencesById: {default: {...seq, length: 6}}}
    const edited = {...agent, staticOverrides: {byObject: {Box: {x: 1}}}}
    expect(carry(sheet, agent, edited)).toEqual({
      ...sheet,
      staticOverrides: {byObject: {Box: {x: 1}}},
    })
  })
})

describe('lists of names', () => {
  const withBlocked = (paths: string[] | undefined) => ({
    staticOverrides: {byObject: {}},
    sequencesById: {
      alt: {
        length: 5,
        tracksByObject: {
          Box: {
            trackIdByPropPath: {},
            trackData: {},
            ...(paths && {unsequencedPropPaths: paths}),
          },
        },
      },
    },
  })
  const blocked = (own?: string[], shown?: string[], edited?: string[]) =>
    carry(withBlocked(own), withBlocked(shown), withBlocked(edited))
      .sequencesById.alt.tracksByObject.Box.unsequencedPropPaths

  test('only what the person added or removed is carried over', () => {
    expect(blocked(undefined, ['agent'], ['agent', 'mine'])).toEqual(['mine'])
    expect(blocked(['a'], ['a', 'agent'], ['agent'])).toEqual([])
    expect(blocked(['a', 'b'], ['a'], undefined)).toEqual(['b'])
    expect(blocked(['a', 'b'], ['a'], ['a', 'mine'])).toEqual([
      'a',
      'b',
      'mine',
    ])
  })
})
