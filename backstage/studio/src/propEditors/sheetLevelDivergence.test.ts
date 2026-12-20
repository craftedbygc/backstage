import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import {
  sheetLevelDivergesFromSavedState,
  sheetObjectDivergesFromSavedState,
} from './objectHasDivergedFromSavedState'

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

describe('leftovers after clearing every object', () => {
  const clearedLeftover = {
    staticOverrides: {byObject: {}},
    sequencesById: {
      default: {
        type: 'PositionalSequence',
        length: 10,
        subUnitsPerUnit: 30,
        tracksByObject: {
          'Box / 0': {trackData: {}, trackIdByPropPath: {}},
        },
      },
    },
  } as unknown as SheetState_Historic
  const saved = {
    staticOverrides: {byObject: {}},
  } as unknown as SheetState_Historic

  it('ignores an untouched default sequence', () => {
    expect(sheetLevelDivergesFromSavedState(clearedLeftover, saved)).toBe(false)
  })
  it('ignores an empty per-object track entry', () => {
    expect(
      sheetObjectDivergesFromSavedState(
        clearedLeftover,
        saved,
        'Box / 0' as ObjectAddressKey,
        undefined,
      ),
    ).toBe(false)
  })
})
