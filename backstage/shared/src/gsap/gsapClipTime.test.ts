import type {GsapClipEase} from './gsapClipTime'
import {
  createGsapClipEasing,
  gsapClipDurationsForResetSpan,
  gsapClipDurationsForSpan,
  gsapClipLocalToSequence,
  gsapClipRenderedProgress,
  gsapClipRepeatPositions,
  gsapClipSequenceToLocal,
  normalizeGsapClipEase,
} from './gsapClipTime'

const CURVES: Record<string, GsapClipEase> = {
  easeIn: [0.42, 0, 1, 1],
  quintOut: [0.23, 1, 0.32, 1],
  // Flat at both ends: the hardest to invert.
  expoInOut: [1, 0, 0, 1],
  expoIn: [0.78, 0, 0.81, 0],
  // Flat in the middle.
  slowMiddle: [0, 1, 1, 0],
}

describe('normalizeGsapClipEase', () => {
  test('is undefined for linear and for anything that is not a curve', () => {
    expect(normalizeGsapClipEase(undefined)).toBeUndefined()
    expect(normalizeGsapClipEase([0.5, 0.5, 0.5, 0.5])).toBeUndefined()
    expect(normalizeGsapClipEase([0, 0, 1, 1])).toBeUndefined()
    expect(normalizeGsapClipEase([0.1, 0, 1])).toBeUndefined()
    expect(normalizeGsapClipEase([0.1, 0, NaN, 1])).toBeUndefined()
  })

  test('limits every value to 0..1 and keeps three decimals', () => {
    expect(normalizeGsapClipEase([-0.2, -0.55, 0.26549, 1.55])).toEqual([
      0, 0, 0.265, 1,
    ])
  })
})

describe('createGsapClipEasing', () => {
  test('eases like CSS, with exact ends', () => {
    const ease = createGsapClipEasing([0.42, 0, 0.58, 1])!
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
    expect(ease(0.5)).toBeCloseTo(0.5, 6)
    expect(ease(0.25)).toBeCloseTo(0.1292, 3)
    expect(createGsapClipEasing([0, 0, 1, 1])).toBeUndefined()
  })
})

describe('local time <-> sequence position', () => {
  const clip = {start: 2, duration: 4}

  test('is a plain scale without an ease', () => {
    expect(gsapClipLocalToSequence(clip, 0.5, 2)).toBe(3)
    expect(gsapClipSequenceToLocal(clip, 3, 2)).toBe(0.5)
  })

  test.each(Object.entries(CURVES))('round-trips through %s', (_, ease) => {
    const eased = {...clip, ease}
    let last = -Infinity
    for (let i = 0; i <= 40; i++) {
      const local = (i / 40) * 2
      const position = gsapClipLocalToSequence(eased, local, 2)
      expect(position).toBeGreaterThan(last)
      last = position
      expect(gsapClipSequenceToLocal(eased, position, 2)).toBeCloseTo(local, 6)
    }
  })

  test('a local time sits where playback reaches it', () => {
    const eased = {...clip, ease: CURVES.easeIn}
    const position = gsapClipLocalToSequence(eased, 0.5, 2)
    const progress = createGsapClipEasing(eased.ease)!(
      (position - eased.start) / eased.duration,
    )
    expect(progress * 2).toBeCloseTo(0.5, 6)
    expect(position).toBeGreaterThan(3)
  })

  test('keeps the clip ends exact and is linear outside them', () => {
    const eased = {...clip, ease: CURVES.quintOut}
    expect(gsapClipLocalToSequence(eased, 0, 2)).toBe(2)
    expect(gsapClipLocalToSequence(eased, 2, 2)).toBe(6)
    expect(gsapClipSequenceToLocal(eased, 8, 2)).toBe(3)
    expect(gsapClipLocalToSequence(eased, 3, 2)).toBe(8)
    expect(gsapClipSequenceToLocal(eased, 0, 2)).toBe(-1)
  })
})

describe('looping clips', () => {
  const clip = {start: 2, duration: 5, cycleDuration: 2}

  test('a cycle covers the whole animation, and time runs on after it', () => {
    expect(gsapClipLocalToSequence(clip, 0.5, 1)).toBe(3)
    expect(gsapClipLocalToSequence(clip, 1, 1)).toBe(4)
    expect(gsapClipSequenceToLocal(clip, 5, 1)).toBeCloseTo(1.5)
    const eased = {...clip, ease: CURVES.quintOut}
    const position = gsapClipLocalToSequence(eased, 0.5, 1)
    expect(position).toBeLessThan(3)
    expect(gsapClipSequenceToLocal(eased, position, 1)).toBeCloseTo(0.5, 6)
  })

  test('renders the start of the next cycle, but the end state at the clip end', () => {
    expect(gsapClipRenderedProgress(0, 3, false)).toBe(0)
    expect(gsapClipRenderedProgress(0.5, 3, false)).toBeCloseTo(0.5)
    expect(gsapClipRenderedProgress(1 / 3, 3, false)).toBe(0)
    expect(gsapClipRenderedProgress(1, 3, true)).toBe(1)
    // Float noise in duration / cycleDuration.
    expect(gsapClipRenderedProgress(1, 5.4 / 1.8, true)).toBe(1)
    expect(gsapClipRenderedProgress(1, 2.5, true)).toBe(0.5)
    expect(gsapClipRenderedProgress(1, 0.5, true)).toBe(0.5)
    expect(gsapClipRenderedProgress(0.3, 1, false)).toBe(0.3)
  })

  test('repeats at each whole cycle inside the clip', () => {
    expect(gsapClipRepeatPositions(clip)).toEqual([4, 6])
    expect(
      gsapClipRepeatPositions({start: 0, duration: 5.4, cycleDuration: 1.8}),
    ).toHaveLength(2)
    expect(gsapClipRepeatPositions({start: 0, duration: 5})).toEqual([])
  })

  test('a longer timeline makes the cycle longer, and the clip only when it must', () => {
    expect(gsapClipDurationsForSpan({duration: 2}, 3)).toEqual({duration: 3})
    expect(gsapClipDurationsForSpan({duration: 4}, 3)).toEqual({duration: 4})
    expect(
      gsapClipDurationsForSpan({duration: 5, cycleDuration: 2}, 3),
    ).toEqual({duration: 5, cycleDuration: 3})
    expect(
      gsapClipDurationsForSpan({duration: 2, cycleDuration: 2}, 3),
    ).toEqual({duration: 3, cycleDuration: 3})
    expect(
      gsapClipDurationsForSpan({duration: 1, cycleDuration: 2}, 3),
    ).toEqual({duration: 1, cycleDuration: 3})
  })

  test('a reset that makes the timeline shorter keeps the speed of the clip', () => {
    const reset = gsapClipDurationsForResetSpan
    expect(reset({duration: 3}, 3, 1.1)).toEqual({duration: 1.1})
    expect(reset({duration: 6}, 3, 2)).toEqual({duration: 4})
    expect(reset({duration: 3, cycleDuration: 3}, 3, 2)).toEqual({
      duration: 2,
      cycleDuration: 2,
    })
    expect(reset({duration: 7, cycleDuration: 6}, 3, 2)).toEqual({
      duration: 7,
      cycleDuration: 4,
    })
    // Longer again: as when a child is retimed.
    expect(reset({duration: 2}, 2, 3)).toEqual({duration: 3})
  })
})
