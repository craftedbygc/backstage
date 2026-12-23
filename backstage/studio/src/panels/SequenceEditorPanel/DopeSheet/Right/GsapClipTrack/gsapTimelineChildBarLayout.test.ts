import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  gsapTimelineChildClipInSequenceSpace,
  moveGsapTimelineChild,
  resizeGsapTimelineChildEnd,
  resizeGsapTimelineChildStart,
} from './gsapTimelineChildBarLayout'

type Parent = Pick<
  GsapClipTrack,
  'start' | 'duration' | 'ease' | 'cycleDuration'
>

const child = {localStart: 1, localDuration: 1}
const SPAN = 4
const linear: Parent = {start: 2, duration: 4}
const eased: Parent = {...linear, ease: [0.42, 0, 1, 1]}

const barOf = (parent: Parent, timing: typeof child) => {
  const {start, duration} = gsapTimelineChildClipInSequenceSpace(
    parent,
    timing,
    SPAN,
  )
  return {start, end: start + duration}
}

describe('gsapTimelineChildClipInSequenceSpace', () => {
  test('maps child local timing into parent sequence span', () => {
    expect(gsapTimelineChildClipInSequenceSpace(linear, child, SPAN)).toEqual({
      start: 3,
      duration: 1,
    })
  })

  test('sits later in a clip that eases in', () => {
    const bar = barOf(eased, child)
    expect(bar.start).toBeGreaterThan(3)
    expect(bar.end).toBeGreaterThan(4)
    expect(bar.end).toBeLessThan(6)
  })
})

const looping: Parent = {start: 2, duration: 10, cycleDuration: 4}

test('children of a looping clip show in its first cycle', () => {
  expect(barOf(looping, child)).toEqual({start: 3, end: 4})
})

describe.each([
  ['a linear clip', linear],
  ['an eased clip', eased],
  ['a looping clip', looping],
])('dragging a child in %s', (_, parent) => {
  const bar = barOf(parent, child)

  test('without movement keeps the exact saved values', () => {
    expect(moveGsapTimelineChild(parent, child, SPAN, bar.start)).toBe(child)
    expect(resizeGsapTimelineChildStart(parent, child, SPAN, bar.start)).toBe(
      child,
    )
    expect(resizeGsapTimelineChildEnd(parent, child, SPAN, bar.end)).toBe(child)
  })

  test('moving puts the start under the pointer and keeps the length', () => {
    const moved = moveGsapTimelineChild(parent, child, SPAN, 4.3)
    expect(barOf(parent, moved).start).toBeCloseTo(4.3, 6)
    expect(moved.localDuration).toBe(1)
  })

  test('resizing moves one edge and leaves the other', () => {
    const start = resizeGsapTimelineChildStart(parent, child, SPAN, 2.6)
    expect(barOf(parent, start).start).toBeCloseTo(2.6, 6)
    expect(barOf(parent, start).end).toBeCloseTo(bar.end, 6)

    const end = resizeGsapTimelineChildEnd(parent, child, SPAN, 5.5)
    expect(barOf(parent, end).start).toBe(bar.start)
    expect(barOf(parent, end).end).toBeCloseTo(5.5, 6)
  })

  test('stops at the start of the timeline and at the other edge', () => {
    expect(moveGsapTimelineChild(parent, child, SPAN, 0).localStart).toBe(0)
    expect(resizeGsapTimelineChildStart(parent, child, SPAN, 0)).toEqual({
      localStart: 0,
      localDuration: 2,
    })
    expect(
      resizeGsapTimelineChildStart(parent, child, SPAN, 9).localDuration,
    ).toBeCloseTo(0.01)
    expect(
      resizeGsapTimelineChildEnd(parent, child, SPAN, 2).localDuration,
    ).toBe(0.01)
  })
})
