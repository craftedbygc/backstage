/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import {val} from '@unseenco/backstage/dataverse'

// Backstage Lite has no sequence editor.
const isLite = process.env.BACKSTAGE_LITE_TEST === '1'
const describeFull = isLite ? describe.skip : describe

async function setup(clip: Partial<GsapClipTrack> = {}) {
  const {studio, project} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const address = {
    projectId: project.address.projectId,
    sheetId: 'Sheet' as never,
    objectKey: 'GSAP / Intro' as ObjectAddressKey,
  }
  let trackId!: SequenceTrackId
  studio.transaction(({stateEditors}) => {
    trackId =
      stateEditors.coreByProject.historic.sheetsById.sequence.addGsapClipTrack({
        ...address,
        gsapAnimationId: 'intro',
        start: 0,
        duration: 2,
        ...clip,
      })
  })
  const setEase = (ease: number[] | undefined) =>
    studio.tempTransaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById.sequence.setGsapClipTrackEase(
        {...address, trackId, ease},
      )
    })
  const track = () =>
    val(
      studio.atomP.historic.coreByProject[address.projectId].sheetsById[
        address.sheetId
      ].sequencesById.default.tracksByObject[address.objectKey].trackData[
        trackId
      ],
    ) as GsapClipTrack
  return {studio, address, trackId, setEase, track}
}

describeFull('setGsapClipTrackEase', () => {
  test('saves a limited curve, and linear removes it', async () => {
    const {setEase, track} = await setup()
    expect(track()).not.toHaveProperty('ease')
    setEase([0.6, -0.28, 0.735, 1.5]).commit()
    expect(track().ease).toEqual([0.6, 0, 0.735, 1])
    setEase([0.5, 0.5, 0.5, 0.5]).commit()
    expect(track()).not.toHaveProperty('ease')
  })

  test('is one undo step, and setting the same curve changes nothing', async () => {
    const {studio, setEase, track} = await setup()
    setEase([0.42, 0, 1, 1]).discard()
    setEase([0.42, 0, 0.58, 1]).commit()
    const before = track()
    setEase([0.42, 0, 0.58, 1]).commit()
    expect(track()).toBe(before)
    studio.undo()
    expect(track()).not.toHaveProperty('ease')
  })

  test('"Reset to original state" removes it', async () => {
    const {studio, address, trackId, setEase, track} = await setup()
    setEase([0.42, 0, 1, 1]).commit()
    studio.transaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById.sequence.resetGsapClipTrackToOriginal(
        {...address, trackId},
      )
    })
    expect(track()).not.toHaveProperty('ease')
  })
})

describeFull('a clip that loops', () => {
  test('resizing keeps its cycle, and reset restores both', async () => {
    const {studio, address, trackId, track} = await setup({cycleDuration: 2})
    expect(track()).toMatchObject({
      cycleDuration: 2,
      baselineTiming: {duration: 2, cycleDuration: 2},
    })
    studio.transaction(({stateEditors}) => {
      const {sequence} = stateEditors.coreByProject.historic.sheetsById
      sequence.setGsapClipTrackTiming({...address, trackId, duration: 5})
      sequence.setGsapClipTrackTiming({...address, trackId, cycleDuration: 1})
    })
    expect(track()).toMatchObject({duration: 5, cycleDuration: 1})
    studio.transaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById.sequence.resetGsapClipTrackToOriginal(
        {...address, trackId},
      )
    })
    expect(track()).toMatchObject({duration: 2, cycleDuration: 2})
  })
})

describeFull('resetting a child of a timeline', () => {
  /** Two tweens of 1s, and then `b` moved from 1s to `start`. */
  const setupTimeline = async (start: number, duration: number) => {
    const child = (childId: string, localStart: number) => ({
      childId,
      label: childId,
      localStart,
      localDuration: 1,
    })
    const inCode = [child('a', 0), child('b', 1)]
    const s = await setup({timelineSpan: 2, timelineChildren: inCode})
    const {studio} = s
    const address = {...s.address, trackId: s.trackId}
    studio.transaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById.sequence.setGsapTimelineChildTiming(
        {
          ...address,
          childId: 'b',
          localStart: start,
          timelineSpan: start + 1,
          parentDuration: duration,
        },
      )
    })
    const reset = (childId: string, timelineSpan: number) =>
      studio.transaction(({stateEditors}) => {
        stateEditors.coreByProject.historic.sheetsById.sequence.resetGsapTimelineChildToOriginal(
          {...address, childId, timelineSpan},
        )
      })
    return {...s, inCode, reset}
  }

  test('undoes the length it added to the clip, in one undo step', async () => {
    const {studio, track, inCode, reset} = await setupTimeline(3, 4)
    const before = track()
    reset('b', 2)
    expect(track()).toMatchObject({
      duration: 2,
      timelineSpan: 2,
      timelineChildren: inCode,
    })
    studio.undo()
    expect(track()).toEqual(before)
  })

  test('keeps the speed of a clip that was resized since', async () => {
    const {track, reset} = await setupTimeline(3, 8)
    reset('b', 2)
    expect(track()).toMatchObject({duration: 4, timelineSpan: 2})
  })

  test('leaves the clip alone when the other children need its length', async () => {
    const {track, reset} = await setupTimeline(3, 4)
    reset('a', 4)
    expect(track()).toMatchObject({duration: 4, timelineSpan: 4})
  })
})
