import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {sheetLevelDivergesFromSavedState} from './objectHasDivergedFromSavedState'

const sheet = (length: number, overrides = {}): SheetState_Historic =>
  ({
    staticOverrides: {byObject: {}},
    sequencesById: {
      default: {
        type: 'PositionalSequence',
        length,
        subUnitsPerUnit: 30,
        tracksByObject: {},
      },
    },
    variantObjectOverrides: overrides,
  } as unknown as SheetState_Historic)

describe('sheetLevelDivergesFromSavedState', () => {
  it('is false for equal sheets', () => {
    expect(sheetLevelDivergesFromSavedState(sheet(5), sheet(5))).toBe(false)
  })
  it('is true when the sequence length changed', () => {
    expect(sheetLevelDivergesFromSavedState(sheet(6), sheet(5))).toBe(true)
  })
  it('is true when variant object overrides changed, not for empty ones', () => {
    expect(
      sheetLevelDivergesFromSavedState(sheet(5, {mobile: ['a']}), sheet(5)),
    ).toBe(true)
    expect(
      sheetLevelDivergesFromSavedState(sheet(5, {mobile: []}), sheet(5)),
    ).toBe(false)
  })
})
