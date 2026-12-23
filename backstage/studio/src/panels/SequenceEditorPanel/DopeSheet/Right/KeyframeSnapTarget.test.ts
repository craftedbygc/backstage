import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {
  clearAnimationRegistryForTests,
  registerAnimationInRegistry,
} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {gsap} from 'gsap'
import type {HistoricPositionalSequence} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  collectClipEdgeSnapPositions,
  collectSequenceEditorSnapPositions,
  clipEdgeTimes,
  mergeKeyframeSnapPositions,
  type KeyframeSnapPositions,
} from './KeyframeSnapTarget'

const sheetAddress = {
  projectId: 'P',
  sheetId: 'S',
  sheetInstanceId: 'default',
} as $IntentionalAny

describe('GSAP clip edge snapping helpers', () => {
  test('clipEdgeTimes returns start and end in sequence units', () => {
    expect(clipEdgeTimes({start: 2, duration: 3})).toEqual([2, 5])
  })

  test('collectClipEdgeSnapPositions lists both clip edges per track', () => {
    const tracksByObject = {
      obj1: {
        trackIdByPropPath: {},
        trackData: {
          clipA: {
            type: 'GsapClipTrack',
            gsapAnimationId: 'a',
            start: 1,
            duration: 2,
          },
          pos: {
            type: 'BasicKeyframedTrack',
            keyframes: [],
          },
        },
      },
    }

    expect(
      collectClipEdgeSnapPositions(
        tracksByObject as HistoricPositionalSequence['tracksByObject'],
      ),
    ).toEqual({
      obj1: {
        clipA: [1, 3],
      },
    })
  })

  test('the ends of an animation clip are snapped to', () => {
    const tracksByObject = {
      obj1: {
        trackIdByPropPath: {},
        trackData: {
          clipA: {
            type: 'SequenceClipTrack',
            source: {sheetId: 'S', objectKey: 'Orbit'},
            start: 1,
            duration: 2,
          },
        },
      },
    } as $IntentionalAny
    expect(collectClipEdgeSnapPositions(tracksByObject)).toEqual({
      obj1: {clipA: [1, 3]},
    })
    expect(
      collectClipEdgeSnapPositions(
        tracksByObject,
        (_clip, {trackId}) => trackId !== 'clipA',
      ),
    ).toEqual({obj1: {}})
  })

  test('collectSequenceEditorSnapPositions merges keyframes and clip edges', () => {
    const tracksByObject = {
      obj1: {
        trackIdByPropPath: {},
        trackData: {
          clipA: {
            type: 'GsapClipTrack',
            gsapAnimationId: 'a',
            start: 0,
            duration: 1,
          },
          pos: {
            type: 'BasicKeyframedTrack',
            keyframes: [{id: 'kf1', position: 4, value: 0}],
          },
        },
      },
    }

    expect(
      collectSequenceEditorSnapPositions(
        tracksByObject as HistoricPositionalSequence['tracksByObject'],
        {
          sheetAddress,
          shouldIncludeKeyframe: () => true,
        },
      ),
    ).toEqual({
      obj1: {
        clipA: [0, 1],
        pos: [4],
      },
    })
  })

  test('mergeKeyframeSnapPositions dedupes positions on the same track', () => {
    expect(
      mergeKeyframeSnapPositions(
        {obj: {t1: [1, 2]}} as KeyframeSnapPositions,
        {obj: {t1: [2, 3]}} as KeyframeSnapPositions,
      ),
    ).toEqual({obj: {t1: [1, 2, 3]}} as KeyframeSnapPositions)
  })

  test('the labels of a registered timeline are snapped to as well', () => {
    const tracksByObject = {
      'GSAP / T': {
        trackIdByPropPath: {},
        trackData: {
          clipA: {
            type: 'GsapClipTrack',
            gsapAnimationId: 'T',
            start: 1,
            duration: 4,
            timelineSpan: 2,
            timelineChildren: [
              {childId: 'c', label: 'C', localStart: 0, localDuration: 2},
            ],
          },
        },
      },
    } as $IntentionalAny
    const collect = () =>
      collectSequenceEditorSnapPositions(tracksByObject, {
        sheetAddress,
        shouldIncludeKeyframe: () => true,
      }) as $IntentionalAny

    expect(collect()['GSAP / T'].clipA).toEqual([1, 5])
    registerAnimationInRegistry({
      id: 'T',
      label: 'T',
      animation: gsap
        .timeline({paused: true})
        .to({x: 0}, {x: 1, duration: 2})
        .addLabel('middle', 0.5) as $IntentionalAny,
      sheetObject: {
        address: {...sheetAddress, objectKey: 'GSAP / T'},
      } as $IntentionalAny,
    })
    expect(collect()['GSAP / T'].clipA).toEqual([1, 5, 2])
    clearAnimationRegistryForTests()
  })

  test('children of an eased clip snap where they really play', () => {
    const clip = {
      type: 'GsapClipTrack',
      gsapAnimationId: 'a',
      start: 1,
      duration: 2,
      timelineSpan: 2,
      timelineChildren: [
        {childId: 'c', label: 'C', localStart: 1, localDuration: 1},
      ],
    }
    const positions = (ease?: number[]): number[] => {
      const all: $IntentionalAny = collectClipEdgeSnapPositions({
        obj1: {trackIdByPropPath: {}, trackData: {clipA: {...clip, ease}}},
      } as $IntentionalAny)
      return all.obj1.clipA
    }

    expect(positions()).toEqual([1, 3, 2])
    const [start, end, childStart] = positions([0.42, 0, 1, 1])
    expect([start, end]).toEqual([1, 3])
    expect(childStart).toBeCloseTo(2.31, 2)
  })
})
