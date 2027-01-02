import type {MergeChange} from './diff3'
import {
  clipData,
  clipName,
  colourToHex,
  compareFields,
  compareKeyframes,
  cssOfValue,
  formatValue,
  summarizeSide,
} from './describe'

const change = (
  kind: MergeChange['kind'],
  values: Partial<Pick<MergeChange, 'base' | 'theirs' | 'mine'>>,
): MergeChange => ({
  id: 'x',
  path: {sheetId: 'S'},
  kind,
  op: 'modify',
  side: 'conflict',
  pick: null,
  ...values,
})

const kf = (id: string, position: number, value: unknown) => ({
  id,
  position,
  value,
  handles: [0.5, 1, 0.5, 0],
  connectedRight: true,
})

test('colours read as hex', () => {
  expect(colourToHex({r: 1, g: 0, b: 0.5, a: 1})).toBe('#ff0080')
  expect(colourToHex({r: 0, g: 0, b: 0, a: 0.5})).toBe('#00000080')
  const c = change('static', {theirs: {r: 0, g: 1, b: 0, a: 1}})
  expect(summarizeSide(c, 'theirs')).toBe('#00ff00')
})

test('summaries stay short for structured values', () => {
  const len = change('sequenceLength', {
    theirs: {length: 10, subUnitsPerUnit: 30},
  })
  expect(summarizeSide(len, 'theirs')).toBe('10s · 30 fps')
  expect(summarizeSide(len, 'base')).toBe('—')

  const track = change('track', {
    mine: {
      type: 'BasicKeyframedTrack',
      keyframes: [kf('b', 2, 5), kf('a', 0, 1), kf('c', 1.25, 3)],
    },
  })
  expect(summarizeSide(track, 'mine')).toBe('3 keyframes · 0s–2s')

  const one = change('keyframe', {theirs: kf('a', 0.4, 100)})
  expect(summarizeSide(one, 'theirs')).toBe('100 at 0.4s')

  const bound = change('track', {
    theirs: {
      trackId: 't',
      data: {type: 'BasicKeyframedTrack', keyframes: [kf('a', 1, 2)]},
    },
  })
  expect(summarizeSide(bound, 'theirs')).toBe('2 at 1s')

  const eased = change('keyframe', {
    base: kf('a', 2, 200),
    mine: {...kf('a', 2, 200), connectedRight: false},
  })
  expect(summarizeSide(eased, 'mine')).toBe('200 at 2s · easing')
  expect(summarizeSide(eased, 'base')).toBe('200 at 2s')

  const sprung = change('keyframe', {
    base: kf('a', 2, 200),
    mine: {...kf('a', 2, 200), ease: {type: 'spring', bounce: 0.5}},
  })
  expect(summarizeSide(sprung, 'mine')).toBe('200 at 2s · easing')

  const clip = change('gsapClip', {
    theirs: {type: 'GsapClipTrack', start: 0.5, duration: 1.2},
  })
  expect(summarizeSide(clip, 'theirs')).toBe('clip at 0.5s, 1.2s long')

  // As diff3 plans it: the clip with its track id.
  const wrapped = change('gsapClip', {
    theirs: {
      trackId: 'c1',
      data: {type: 'GsapClipTrack', gsapAnimationId: 'panel', start: 2},
    },
  })
  expect(summarizeSide(wrapped, 'theirs')).toBe('clip at 2s')
  expect(clipName(wrapped)).toBe('panel')
  expect(clipData(wrapped.theirs)).toMatchObject({start: 2})

  const easedClip = change('gsapClip', {
    theirs: {
      type: 'GsapClipTrack',
      start: 0.5,
      duration: 1.2,
      ease: [0.42, 0, 1, 1],
      cycleDuration: 0.4,
    },
  })
  expect(summarizeSide(easedClip, 'theirs')).toBe(
    'clip at 0.5s, 1.2s long · repeats every 0.4s · eased 0.42, 0, 1, 1',
  )
})

test('fields compare side by side, differing ones first', () => {
  const rows = compareFields({
    base: {start: 0, duration: 1, ease: 'none'},
    theirs: {start: 0, duration: 2, ease: 'none'},
    mine: {start: 0, duration: 1, ease: 'power2'},
  })
  expect(rows.map((r) => [r.path, r.differs])).toEqual([
    ['duration', true],
    ['ease', true],
    ['start', false],
  ])
  expect(rows[0]).toMatchObject({base: 1, theirs: 2, mine: 1})
})

test('plain values and colours are one row', () => {
  expect(compareFields({base: 1, theirs: 2, mine: 1})).toEqual([
    {path: 'value', base: 1, theirs: 2, mine: 1, differs: true},
  ])
  const c = {r: 1, g: 1, b: 1, a: 1}
  expect(compareFields({base: c, theirs: c, mine: undefined})).toHaveLength(1)
})

test('keyframes line up by time across recreated tracks', () => {
  const track = (...kfs: unknown[]) => ({
    type: 'BasicKeyframedTrack',
    keyframes: kfs,
  })
  const rows = compareKeyframes({
    base: undefined,
    theirs: track(kf('t1', 0, 0), kf('t2', 1, 100)),
    mine: track(kf('m1', 0, 0), kf('m2', 1, 80), kf('m3', 2, 50)),
  })!
  expect(rows.map((r) => [r.position, !!r.theirs, !!r.mine])).toEqual([
    [0, true, true],
    [1, true, true],
    [2, false, true],
  ])
  // Same keyframe on both sides, but not in the (empty) published state.
  expect(rows[0].differs).toBe(true)
  expect(
    compareKeyframes({base: 1, theirs: 2, mine: 3} as never),
  ).toBeUndefined()
})

test('a gradient is one value, shown as its colours', () => {
  const saved = [
    {color: {r: 1, g: 0, b: 0, a: 1}, at: 0},
    {color: {r: 0, g: 0, b: 1, a: 1}, at: 0.5},
  ]
  expect(formatValue(saved)).toBe('2 colours')
  expect(cssOfValue(saved)).toBe(
    'linear-gradient(90deg, #ff0000 0%, #0000ff 50%)',
  )
  expect(cssOfValue(saved[0].color)).toBe('#ff0000')
  expect(cssOfValue([1, 2])).toBeUndefined()
})
