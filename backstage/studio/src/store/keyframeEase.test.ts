/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import type {KeyframeEase} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {val} from '@unseenco/backstage/dataverse'

// Studio Lite has no keyframe editing.
const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

const spring: KeyframeEase = {type: 'spring', bounce: 0.5}
const keyframe = (id: string, position: number, ease?: KeyframeEase) => ({
  id,
  position,
  value: 0,
  connectedRight: true,
  handles: [0.1, 0.2, 0.3, 0.4],
  type: 'bezier',
  ...(ease && {ease}),
})

async function setup(sequenceVariant = 'default') {
  const {obj} = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequencesById: {
      [sequenceVariant]: {
        type: 'PositionalSequence',
        length: 5,
        subUnitsPerUnit: 30,
        tracksByObject: {
          obj: {
            trackIdByPropPath: {'["position","x"]': 'x'},
            trackData: {
              x: {
                type: 'BasicKeyframedTrack',
                keyframes: [keyframe('a', 0, spring), keyframe('b', 1)],
              },
            },
          },
        },
      },
    },
  } as any)
  const track = {...obj.address, trackId: 'x' as any}
  const keyframes = (): any[] =>
    (
      val(
        getStudio().atomP.historic.coreByProject[obj.address.projectId]
          .sheetsById[obj.address.sheetId],
      ) as any
    ).sequencesById[sequenceVariant].tracksByObject.obj.trackData.x.keyframes
  return {track, keyframes}
}

testFull('picking a curve or hold clears the ease', async () => {
  const {track, keyframes} = await setup()
  getStudio().transaction(({stateEditors}) => {
    stateEditors.coreByProject.historic.sheetsById.sequence.setKeyframeType({
      ...track,
      keyframeId: 'a' as any,
      keyframeType: 'bezier',
    })
  })
  expect(keyframes()[0]).toEqual(keyframe('a', 0))
})

testFull(
  'a spring or bounce replaces a hold, and keeps the handles',
  async () => {
    const {track, keyframes} = await setup('mobile')
    const inVariant = {
      ...track,
      keyframeId: 'b' as any,
      sequenceVariant: 'mobile',
    }
    getStudio().transaction(({stateEditors}) => {
      const {setKeyframeType, setKeyframeEase} =
        stateEditors.coreByProject.historic.sheetsById.sequence
      setKeyframeType({...inVariant, keyframeType: 'hold'})
      setKeyframeEase({...inVariant, ease: spring})
    })
    expect(keyframes()[1]).toEqual(keyframe('b', 1, spring))
  },
)

testFull('a pasted keyframe keeps its ease', async () => {
  const {track, keyframes} = await setup()
  getStudio().transaction(({stateEditors}) => {
    stateEditors.coreByProject.historic.sheetsById.sequence.setKeyframeAtPosition(
      {
        ...track,
        position: 2,
        value: 1,
        ease: spring,
        snappingFunction: (p: number) => p,
      },
    )
  })
  expect(keyframes()[2]).toMatchObject({position: 2, ease: spring})
})
