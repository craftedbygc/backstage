import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {number, rgba} from '@unseenco/backstage/propTypes'
import createKeyframedTrackReader from './readKeyframedTrack'

const keyframe = (
  position: number,
  value: Keyframe['value'],
  overrides: Partial<Keyframe> = {},
) =>
  ({
    id: 'k' + position,
    position,
    value,
    connectedRight: true,
    // linear
    handles: [1, 1, 0, 0],
    type: 'bezier',
    ...overrides,
  }) as Keyframe

// Lite has no interpolation.
const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

describeFull('createKeyframedTrackReader()', () => {
  test('interpolates between connected keyframes and holds the value elsewhere', () => {
    const read = createKeyframedTrackReader(number(0))
    const keyframes = [
      keyframe(1, 10),
      keyframe(2, 20, {type: 'hold'}),
      keyframe(3, 30, {connectedRight: false}),
      keyframe(4, 40),
    ]
    const readAll = (positions: number[]) =>
      positions.map((position) => read(keyframes, position))

    expect(readAll([0, 1])).toEqual([10, 10])
    expect(read(keyframes, 1.5)).toBeCloseTo(15, 3)
    expect(readAll([2, 2.9, 3, 3.9, 4, 9])).toEqual([20, 20, 30, 30, 40, 40])
    // backwards, across several segments
    expect(readAll([2.5, 0])).toEqual([20, 10])
  })

  test('eases with a spring or a bounce instead of the handles, unless it holds', () => {
    const read = createKeyframedTrackReader(number(0))
    const ease = {type: 'spring', bounce: 0.5} as const
    const spring = [keyframe(0, 0, {ease}), keyframe(2, 100)]
    const peak = Math.max(
      ...Array.from({length: 40}, (_, i) => read(spring, i / 20)),
    )
    expect(peak).toBeCloseTo(116.3, 0)
    expect(read(spring, 1.999)).toBeCloseTo(100, 1)
    expect(read(spring, 2)).toBe(100)
    expect(
      read([keyframe(0, 0, {ease, type: 'hold'}), keyframe(2, 100)], 1),
    ).toBe(0)
  })

  test('uses the default for invalid values, and has no value without keyframes', () => {
    const read = createKeyframedTrackReader(number(7))
    expect(read([keyframe(0, 'invalid')], 0)).toBe(7)
    expect(read([], 0)).toBe(undefined)
    expect(read(undefined, 0)).toBe(undefined)
  })

  test('returns the same object while the value stays the same', () => {
    const read = createKeyframedTrackReader(rgba())
    const keyframes = [
      keyframe(1, {r: 1, g: 0, b: 0, a: 1}, {connectedRight: false}),
      keyframe(2, {r: 0, g: 0, b: 0, a: 1}),
      keyframe(3, {r: 0, g: 1, b: 0, a: 1}),
    ]
    const held = read(keyframes, 0)
    expect(read(keyframes, 0.5)).toBe(held)
    expect(read(keyframes, 1.5)).toBe(held)

    const between = read(keyframes, 2.5)
    expect(between).not.toBe(held)
    expect(read(keyframes, 2.5)).toBe(between)
  })

  test('picks up edited keyframes at the same position', () => {
    const read = createKeyframedTrackReader(number(0))
    expect(read([keyframe(0, 1)], 5)).toBe(1)
    expect(read([keyframe(0, 2)], 5)).toBe(2)
  })
})
