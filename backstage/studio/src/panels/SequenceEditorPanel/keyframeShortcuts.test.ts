/*
 * @jest-environment jsdom
 */
// Jumping between keyframes under a filter, and nudging selected keyframes.
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import * as t from '@unseenco/backstage/propTypes'
import {val} from '@unseenco/backstage/dataverse'
import type {SheetId} from '@unseenco/backstage-shared/utils/ids'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {getAiPreviewSession, runToolSync} from '@unseenco/backstage/studio/ai'
import {jumpToKeyframe} from './PlaybackControls/sequencePlayback'
import {nudgeSelectedKeyframes} from './DopeSheet/Right/keyframeSelectionMoves'
import {setSequencerFilterQuery} from './sequencerFilter'
import {
  DEFAULT_SEQUENCE_VARIANT,
  getSequenceStateFromSheet,
} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

/** Planet is keyed at 0s and 2s, Moon at 1s. */
async function setup() {
  const s = await setupTestSheet({} as $IntentionalAny)
  const {studio, sheet} = s
  const projectId = s.project.address.projectId
  sheet.publicApi.object('Planet', {x: t.number(0)})
  sheet.publicApi.object('Moon', {x: t.number(0)})
  const animate = (name: string, times: number[]) => {
    const res = runToolSync('animateProp', {
      object: `${projectId}::Sheet::${name}`,
      propPath: 'x',
      keyframes: times.map((time) => ({time, value: time})),
    })
    if (!res.ok) throw new Error(JSON.stringify(res.error))
  }
  animate('Planet', [0, 2])
  animate('Moon', [1])
  getAiPreviewSession(studio).commit()

  const tracksOf = (name: string) =>
    getSequenceStateFromSheet(
      val(
        studio.atomP.historic.coreByProject[projectId].sheetsById[
          'Sheet' as SheetId
        ],
      ),
      DEFAULT_SEQUENCE_VARIANT,
    )!.tracksByObject[name as $IntentionalAny]!.trackData
  /** A selection of the object's keyframes at the given indices. */
  const select = (name: string, ...indices: number[]) => {
    const [trackId, track] = Object.entries(
      tracksOf(name),
    )[0] as $IntentionalAny
    const byKeyframeId = Object.fromEntries(
      indices.map((i) => [track.keyframes[i].id, true]),
    )
    return {[name]: {byTrackId: {[trackId]: {byKeyframeId}}}} as $IntentionalAny
  }
  const positions = (name: string): number[] =>
    (Object.values(tracksOf(name))[0] as $IntentionalAny).keyframes.map(
      (kf: {position: number}) => kf.position,
    )
  return {
    studio,
    sheet,
    sequence: getStudioSequence(sheet),
    select,
    positions,
  }
}

afterEach(() => setSequencerFilterQuery(''))

testFull('jumping visits every keyframe without a filter', async () => {
  const {sequence} = await setup()
  sequence.position = 0
  jumpToKeyframe(sequence, 1)
  expect(sequence.position).toBe(1)
})

testFull('jumping under a filter skips hidden rows both ways', async () => {
  const {sequence} = await setup()
  setSequencerFilterQuery('planet')
  sequence.position = 0
  jumpToKeyframe(sequence, 1)
  expect(sequence.position).toBe(2)
  jumpToKeyframe(sequence, -1)
  expect(sequence.position).toBe(0)
})

testFull('a nudge moves by frames in one undo step', async () => {
  const {studio, sheet, sequence, select, positions} = await setup()
  const frame = 1 / sequence.subUnitsPerUnit
  nudgeSelectedKeyframes(
    sheet,
    {...select('Planet', 1), ...select('Moon', 0)},
    10,
  )
  expect(positions('Planet')[1]).toBeCloseTo(2 + 10 * frame, 2)
  expect(positions('Moon')[0]).toBeCloseTo(1 + 10 * frame, 2)
  studio.undo()
  expect(positions('Planet')).toEqual([0, 2])
  expect(positions('Moon')).toEqual([1])
})

testFull('a nudge stops at the start, adding no undo step', async () => {
  const {studio, sheet, select, positions} = await setup()
  nudgeSelectedKeyframes(sheet, select('Moon', 0), 10)
  const moved = positions('Moon')
  nudgeSelectedKeyframes(sheet, select('Planet', 0), -1)
  expect(positions('Planet')).toEqual([0, 2])
  // The last undo step is still the Moon's move
  studio.undo()
  expect(positions('Moon')).not.toEqual(moved)
})
