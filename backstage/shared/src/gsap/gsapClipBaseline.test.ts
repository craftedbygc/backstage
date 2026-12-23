import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  applyGsapClipBaselineToTrack,
  applyGsapTimelineChildBaselineToTrack,
  buildGsapClipBaselineTiming,
  gsapClipTimingDeviatesFromBaseline,
  gsapTimelineChildTimingDeviatesFromBaseline,
} from './gsapClipBaseline'

describe('gsapClipBaseline', () => {
  it('deep-clones timeline children when building baseline', () => {
    const timelineChildren = [
      {childId: 'child_0', label: 'A', localStart: 0, localDuration: 1},
    ]
    const baseline = buildGsapClipBaselineTiming({
      duration: 2,
      timelineSpan: 3,
      timelineChildren,
    })
    timelineChildren[0].localStart = 99
    expect(baseline.timelineChildren![0].localStart).toBe(0)
  })

  it('reset restores parent clip timing without changing start', () => {
    const track: GsapClipTrack = {
      type: 'GsapClipTrack',
      gsapAnimationId: 'anim-1',
      start: 5,
      duration: 10,
      timelineSpan: 8,
      timelineChildren: [
        {
          childId: 'child_0',
          label: 'A',
          localStart: 2,
          localDuration: 4,
        },
      ],
      baselineTiming: buildGsapClipBaselineTiming({
        duration: 3,
        timelineSpan: 3,
        timelineChildren: [
          {
            childId: 'child_0',
            label: 'A',
            localStart: 0,
            localDuration: 1,
          },
        ],
      }),
    }
    applyGsapClipBaselineToTrack(
      track,
      buildGsapClipBaselineTiming(track.baselineTiming!),
    )
    expect(track.start).toBe(5)
    expect(track.duration).toBe(3)
    expect(track.timelineSpan).toBe(3)
    expect(track.timelineChildren![0].localStart).toBe(0)
    expect(track.timelineChildren![0].localDuration).toBe(1)
  })

  it('reset restores a single child local timing', () => {
    const baseline = buildGsapClipBaselineTiming({
      duration: 2,
      timelineSpan: 2,
      timelineChildren: [
        {
          childId: 'child_0',
          label: 'A',
          localStart: 0,
          localDuration: 1,
        },
        {
          childId: 'child_1',
          label: 'B',
          localStart: 1,
          localDuration: 1,
        },
      ],
    })
    const track: GsapClipTrack = {
      type: 'GsapClipTrack',
      gsapAnimationId: 'anim-1',
      start: 0,
      duration: 2,
      timelineSpan: 2,
      timelineChildren: [
        {
          childId: 'child_0',
          label: 'A',
          localStart: 0.5,
          localDuration: 0.5,
        },
        {
          childId: 'child_1',
          label: 'B',
          localStart: 2,
          localDuration: 2,
        },
      ],
      baselineTiming: baseline,
    }
    expect(
      applyGsapTimelineChildBaselineToTrack(track, 'child_0', baseline),
    ).toBe(true)
    expect(track.timelineChildren![0].localStart).toBe(0)
    expect(track.timelineChildren![0].localDuration).toBe(1)
    expect(track.timelineChildren![1].localStart).toBe(2)
    expect(track.timelineChildren![1].localDuration).toBe(2)
  })

  it('detects parent clip deviation from baseline', () => {
    const baseline = buildGsapClipBaselineTiming({
      duration: 2,
      timelineSpan: 2,
      timelineChildren: [
        {
          childId: 'child_0',
          label: 'A',
          localStart: 0,
          localDuration: 1,
        },
      ],
    })
    const atBaseline: GsapClipTrack = {
      type: 'GsapClipTrack',
      gsapAnimationId: 'anim-1',
      start: 0,
      duration: 2,
      timelineSpan: 2,
      timelineChildren: baseline.timelineChildren,
      baselineTiming: baseline,
    }
    expect(gsapClipTimingDeviatesFromBaseline(atBaseline, baseline)).toBe(false)

    const editedDuration = {...atBaseline, duration: 3}
    expect(gsapClipTimingDeviatesFromBaseline(editedDuration, baseline)).toBe(
      true,
    )

    const editedChild: GsapClipTrack = {
      ...atBaseline,
      timelineChildren: [
        {
          childId: 'child_0',
          label: 'A',
          localStart: 0.5,
          localDuration: 1,
        },
      ],
    }
    expect(gsapClipTimingDeviatesFromBaseline(editedChild, baseline)).toBe(true)

    const repeated: GsapClipTrack = {
      ...atBaseline,
      cycleDuration: atBaseline.duration / 2,
    }
    expect(gsapClipTimingDeviatesFromBaseline(repeated, baseline)).toBe(true)
    applyGsapClipBaselineToTrack(repeated, baseline)
    expect(repeated).not.toHaveProperty('cycleDuration')

    const loopBaseline = {...baseline, cycleDuration: baseline.duration}
    applyGsapClipBaselineToTrack(repeated, loopBaseline)
    expect(repeated.cycleDuration).toBe(baseline.duration)
    // Saved without a cycle, at the same length: it plays the same.
    expect(gsapClipTimingDeviatesFromBaseline(atBaseline, loopBaseline)).toBe(
      false,
    )

    const eased: GsapClipTrack = {...atBaseline, ease: [0.42, 0, 1, 1]}
    expect(gsapClipTimingDeviatesFromBaseline(eased, baseline)).toBe(true)
    applyGsapClipBaselineToTrack(eased, baseline)
    expect(eased).not.toHaveProperty('ease')
    expect(gsapClipTimingDeviatesFromBaseline(eased, baseline)).toBe(false)
  })

  it('detects child clip deviation from baseline', () => {
    const baseline = buildGsapClipBaselineTiming({
      duration: 2,
      timelineSpan: 2,
      timelineChildren: [
        {
          childId: 'child_0',
          label: 'A',
          localStart: 0,
          localDuration: 1,
        },
      ],
    })
    const track: GsapClipTrack = {
      type: 'GsapClipTrack',
      gsapAnimationId: 'anim-1',
      start: 0,
      duration: 2,
      timelineSpan: 2,
      timelineChildren: [
        {
          childId: 'child_0',
          label: 'A',
          localStart: 0,
          localDuration: 1,
        },
      ],
      baselineTiming: baseline,
    }
    expect(
      gsapTimelineChildTimingDeviatesFromBaseline(track, 'child_0', baseline),
    ).toBe(false)

    track.timelineChildren![0].localStart = 0.25
    expect(
      gsapTimelineChildTimingDeviatesFromBaseline(track, 'child_0', baseline),
    ).toBe(true)
  })
})
