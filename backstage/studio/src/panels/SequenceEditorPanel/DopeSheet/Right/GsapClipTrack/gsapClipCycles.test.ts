import {
  gsapClipCycleWhenResized,
  gsapClipRepeatMarks,
  snapGsapClipDurationToCycles,
} from './gsapClipCycles'

const px = (units: number) => units * 100
const units = (px: number) => px / 100

const looping = (repeat: number) => ({
  id: 'a',
  label: 'A',
  animation: {
    progress: jest.fn(),
    duration: () => 1,
    repeat: () => repeat,
  },
})

describe('gsapClipCycleWhenResized', () => {
  test('keeps the saved cycle', () => {
    expect(
      gsapClipCycleWhenResized({duration: 3, cycleDuration: 1}, undefined),
    ).toBe(1)
  })

  test('a clip saved without one takes its current length, if it loops forever', () => {
    expect(gsapClipCycleWhenResized({duration: 3}, looping(-1))).toBe(3)
    expect(gsapClipCycleWhenResized({duration: 3}, looping(2))).toBeUndefined()
    expect(gsapClipCycleWhenResized({duration: 3}, undefined)).toBeUndefined()
  })
})

describe('snapGsapClipDurationToCycles', () => {
  test('snaps within 6px of a whole number of cycles', () => {
    expect(snapGsapClipDurationToCycles(2.05, 1, units)).toBe(2)
    expect(snapGsapClipDurationToCycles(1.95, 1, units)).toBe(2)
    expect(snapGsapClipDurationToCycles(2.1, 1, units)).toBe(2.1)
  })

  test('leaves other lengths alone', () => {
    expect(snapGsapClipDurationToCycles(2.05, undefined, units)).toBe(2.05)
    // Less than one cycle is allowed, zero isn't a snap point.
    expect(snapGsapClipDurationToCycles(0.03, 1, units)).toBe(0.03)
    // Short cycles: there is still room between them.
    expect(snapGsapClipDurationToCycles(0.05, 0.1, units)).toBe(0.05)
  })
})

describe('gsapClipRepeatMarks', () => {
  test('one mark at each repeat, none at the ends', () => {
    const clip = {start: 1, duration: 3.5, cycleDuration: 1}
    expect(gsapClipRepeatMarks(clip, px)).toEqual([100, 200, 300])
    expect(gsapClipRepeatMarks({...clip, duration: 1}, px)).toEqual([])
    expect(gsapClipRepeatMarks({start: 1, duration: 3}, px)).toEqual([])
  })

  test('follows the ease', () => {
    const [first] = gsapClipRepeatMarks(
      {start: 0, duration: 2, cycleDuration: 1, ease: [0.42, 0, 1, 1]},
      px,
    )
    expect(first).toBeGreaterThan(100)
  })

  test('none when they would fill the bar', () => {
    expect(
      gsapClipRepeatMarks({start: 0, duration: 1, cycleDuration: 0.01}, px),
    ).toEqual([])
  })
})
