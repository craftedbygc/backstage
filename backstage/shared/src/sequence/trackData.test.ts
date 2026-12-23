import {
  gsapClipEndTime,
  gsapClipSyncProgress,
  isBasicKeyframedTrack,
  isGsapClipTrack,
  maxGsapClipEndTime,
} from './trackData'

describe('trackData helpers', () => {
  test('gsapClipSyncProgress holds completed state after clip end', () => {
    const clip = {start: 5, duration: 1}
    expect(gsapClipSyncProgress(4, clip)).toBe(0)
    expect(gsapClipSyncProgress(5.5, clip)).toBe(0.5)
    expect(gsapClipSyncProgress(6, clip)).toBe(1)
    expect(gsapClipSyncProgress(7, clip)).toBe(1)
    expect(gsapClipSyncProgress(100, clip)).toBe(1)
  })

  test('gsapClipSyncProgress at clip end and one step before', () => {
    const clip = {start: 8, duration: 0.35}
    const end = gsapClipEndTime(clip)
    expect(gsapClipSyncProgress(end, clip)).toBe(1)
    expect(gsapClipSyncProgress(end - 1 / 30, clip)).toBeLessThan(1)
    expect(gsapClipSyncProgress(end + 1e-4, clip)).toBe(1)
  })

  test('maxGsapClipEndTime', () => {
    expect(
      maxGsapClipEndTime([
        {start: 0, duration: 2},
        {start: 8, duration: 0.35},
      ]),
    ).toBe(8.35)
  })

  test('type guards', () => {
    expect(
      isBasicKeyframedTrack({type: 'BasicKeyframedTrack', keyframes: []}),
    ).toBe(true)
    expect(
      isGsapClipTrack({
        type: 'GsapClipTrack',
        gsapAnimationId: 'a',
        start: 0,
        duration: 1,
      }),
    ).toBe(true)
  })
})
