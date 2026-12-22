/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {
  asKeyframeId,
  asSequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'

import type {HistoricPositionalSequence} from '@unseenco/backstage/projects/store/types/SheetState_Historic'

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

function sequenceState(
  subUnitsPerUnit: number | undefined,
): HistoricPositionalSequence {
  return {
    type: 'PositionalSequence' as const,
    length: 20,
    // `undefined`: a project saved before the field existed.
    subUnitsPerUnit: subUnitsPerUnit as number,
    tracksByObject: {
      ['obj' as ObjectAddressKey]: {
        trackIdByPropPath: {
          [encodePathToProp(['position', 'y'])]: asSequenceTrackId('1'),
        },
        trackData: {
          ['1' as SequenceTrackId]: {
            type: 'BasicKeyframedTrack' as const,
            keyframes: [
              {
                id: asKeyframeId('0'),
                position: 1.5,
                connectedRight: false,
                handles: [0.5, 0.5, 0.5, 0.5] as [
                  number,
                  number,
                  number,
                  number,
                ],
                type: 'bezier' as const,
                value: 3,
              },
            ],
          },
        },
      },
    },
  }
}

describeFull('sequence sub-units per unit', () => {
  test('a project that never stored a value gets 60, keys stay put', async () => {
    const {sheet, objPublicAPI} = await setupTestSheet({
      staticOverrides: {byObject: {}},
      // A project saved before the field existed.
      sequence: sequenceState(undefined),
    })
    expect(sheet.getSequence().subUnitsPerUnit).toBe(60)
    const keyframes = sheet.publicApi.sequence.getKeyframes(
      objPublicAPI.props.position.y,
    )
    expect(keyframes[0].position).toBe(1.5)
  })

  test('a stored value is kept', async () => {
    const {sheet, objPublicAPI} = await setupTestSheet({
      staticOverrides: {byObject: {}},
      sequence: sequenceState(30),
    })
    expect(sheet.getSequence().subUnitsPerUnit).toBe(30)
    const keyframes = sheet.publicApi.sequence.getKeyframes(
      objPublicAPI.props.position.y,
    )
    expect(keyframes[0].position).toBe(1.5)
  })

  test('an invalid stored value falls back to 60', async () => {
    const {sheet} = await setupTestSheet({
      staticOverrides: {byObject: {}},
      sequence: sequenceState(0),
    })
    expect(sheet.getSequence().subUnitsPerUnit).toBe(60)
  })
})
