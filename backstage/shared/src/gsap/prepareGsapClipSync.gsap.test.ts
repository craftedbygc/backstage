import {gsap} from 'gsap'
import {
  prepareGsapClipSyncGroups,
  syncPreparedGsapClipGroupsAtPosition,
} from './prepareGsapClipSync'
import type {GsapClipTiming} from './syncGsapClipProgress'

// These run the sync against the real gsap package: the ordering bugs they cover
// only show up with real start-value reads and same-time seek skipping.
describe('prepareGsapClipSync with real gsap', () => {
  const SHEET_KEY = 'p|s|si|gsap'

  const g = globalThis as typeof globalThis & {
    __unseenco_backstage_gsap_animationRegistry_v1__?: unknown
  }

  function setRegistry(
    entries: Record<string, {animation: unknown; callbacks?: boolean}>,
  ) {
    const byAnim = new Map(
      Object.entries(entries).map(([id, e]) => [id, {id, label: id, ...e}]),
    )
    g.__unseenco_backstage_gsap_animationRegistry_v1__ = {
      bySheetAddress: new Map([[SHEET_KEY, byAnim]]),
    }
  }

  const clip = (id: string, start: number, duration: number) =>
    ({
      sheetObjectAddressKey: SHEET_KEY,
      gsapAnimationId: id,
      start,
      duration,
    }) as GsapClipTiming

  function player(clips: GsapClipTiming[]) {
    const groups = prepareGsapClipSyncGroups(clips)
    return (position: number) =>
      syncPreparedGsapClipGroupsAtPosition(position, groups)
  }

  function twoTweensOnOneObject() {
    const o = {x: 0}
    const a = gsap.to(o, {x: 100, duration: 1, ease: 'none', paused: true})
    const b = gsap.to(o, {x: 300, duration: 1, ease: 'none', paused: true})
    setRegistry({a: {animation: a}, b: {animation: b}})
    return {o, play: player([clip('a', 0, 1), clip('b', 2, 1)])}
  }

  test('a later clip on the same target does not overwrite the clip that is playing', () => {
    const {o, play} = twoTweensOnOneObject()
    const seen: number[] = []
    for (const t of [0, 0.5, 1, 1.5, 2, 2.5, 3, 2.5, 1.5, 0.5, 0]) {
      play(t)
      seen.push(o.x)
    }
    expect(seen).toEqual([0, 50, 100, 100, 100, 200, 300, 200, 100, 50, 0])
  })

  test('jumps land on the same values', () => {
    const {o, play} = twoTweensOnOneObject()
    play(3)
    expect(o.x).toBe(300)
    play(0)
    expect(o.x).toBe(0)
    play(2.5)
    expect(o.x).toBe(200)
    play(0.5)
    expect(o.x).toBe(50)
    play(3)
    expect(o.x).toBe(300)
    play(1.5)
    expect(o.x).toBe(100)
  })

  test('a started clip that did not change wins again after an earlier one changed', () => {
    const o = {x: 0}
    const a = gsap.to(o, {x: 100, duration: 4, ease: 'none', paused: true})
    const b = gsap.to(o, {x: 300, duration: 1, ease: 'none', paused: true})
    setRegistry({a: {animation: a}, b: {animation: b}})
    const play = player([clip('a', 0, 4), clip('b', 1, 1)])

    play(3)
    expect(o.x).toBe(300)
    play(3.5) // a changes, b is still finished
    expect(o.x).toBe(300)
  })

  test('before the first clip starts, a later from value does not show', () => {
    const o = {x: 0}
    const a = gsap.fromTo(o, {x: 10}, {x: 100, duration: 1, paused: true})
    const b = gsap.fromTo(o, {x: 200}, {x: 300, duration: 1, paused: true})
    setRegistry({a: {animation: a}, b: {animation: b}})
    expect(o.x).toBe(200)

    player([clip('a', 1, 1), clip('b', 3, 1)])(0)
    expect(o.x).toBe(10)
  })

  test('a separate sync of a changed clip list resets a clip moved past the playhead', () => {
    const {o, play} = twoTweensOnOneObject()
    play(2.5)
    expect(o.x).toBe(200)

    // What Studio's drag preview does: new groups, same animations.
    syncPreparedGsapClipGroupsAtPosition(
      2.5,
      prepareGsapClipSyncGroups([clip('a', 0, 1), clip('b', 4, 1)]),
      true,
    )
    expect(o.x).toBe(100)
  })

  test('two syncs of one sheet run callbacks once per move', () => {
    const onUpdate = jest.fn()
    const a = gsap.to({x: 0}, {x: 1, duration: 1, paused: true, onUpdate})
    setRegistry({a: {animation: a, callbacks: true}})
    const core = player([clip('a', 0, 1)])
    const studio = player([clip('a', 0, 1)])

    core(0.5)
    studio(0.5)
    expect(onUpdate).toHaveBeenCalledTimes(1)
  })

  test('clips are grouped by any shared target, not only the first', () => {
    const shared = {v: 0}
    const a = gsap.to([{p: 0}, shared], {v: 1, p: 1, duration: 1, paused: true})
    const b = gsap.to([{q: 0}, shared], {v: 2, q: 1, duration: 1, paused: true})
    const c = gsap.to({r: 0}, {r: 1, duration: 1, paused: true})
    setRegistry({a: {animation: a}, b: {animation: b}, c: {animation: c}})
    const groups = prepareGsapClipSyncGroups([
      clip('a', 0, 1),
      clip('b', 2, 1),
      clip('c', 4, 1),
    ])
    expect(
      groups.map((gr) => gr.items.map((i) => i.timing.gsapAnimationId)),
    ).toEqual([['a', 'b'], ['c']])
  })

  test('a timeline groups with tweens on its descendants targets', () => {
    const o = {x: 0}
    const tl = gsap.timeline({paused: true}).to(o, {x: 1, duration: 1})
    const t = gsap.to(o, {x: 2, duration: 1, paused: true})
    setRegistry({tl: {animation: tl}, t: {animation: t}})
    const groups = prepareGsapClipSyncGroups([
      clip('tl', 0, 1),
      clip('t', 2, 1),
    ])
    expect(groups).toHaveLength(1)
  })

  test('repeats cover the whole clip, and an infinite repeat shows its end state', () => {
    const o = {x: 0, y: 0}
    const finite = gsap.to(o, {
      x: 100,
      duration: 1,
      repeat: 2,
      ease: 'none',
      paused: true,
    })
    const infinite = gsap.to(o, {
      y: 100,
      duration: 1,
      repeat: -1,
      ease: 'none',
      paused: true,
    })
    setRegistry({finite: {animation: finite}, infinite: {animation: infinite}})
    const play = player([clip('finite', 0, 6), clip('infinite', 10, 2)])

    play(4.5) // 75% of three cycles: a quarter into the third
    expect(o.x).toBeCloseTo(25)
    play(6)
    expect(o.x).toBeCloseTo(100)
    play(12)
    expect(o.y).toBeCloseTo(100, 1)
  })

  test('callbacks only run when the entry asks for them', () => {
    const onUpdate = jest.fn()
    const quiet = gsap.to({x: 0}, {x: 1, duration: 1, paused: true, onUpdate})
    setRegistry({quiet: {animation: quiet}})
    player([clip('quiet', 0, 1)])(0.5)
    expect(onUpdate).not.toHaveBeenCalled()

    const loud = gsap.to({x: 0}, {x: 1, duration: 1, paused: true, onUpdate})
    setRegistry({loud: {animation: loud, callbacks: true}})
    player([clip('loud', 0, 1)])(0.5)
    expect(onUpdate).toHaveBeenCalled()
  })

  test('every target in a group shows its own first start value', () => {
    const [p, q] = [{v: 0}, {v: 0, w: 0}]
    const both = gsap.fromTo([p, q], {v: 1}, {v: 2, duration: 1, paused: true})
    const later = gsap.fromTo(p, {v: 5}, {v: 6, duration: 1, paused: true})
    const own = {w: 0}
    const alone = gsap.fromTo(
      [own, q],
      {w: 7},
      {w: 8, duration: 1, paused: true},
    )
    setRegistry({
      both: {animation: both},
      later: {animation: later},
      alone: {animation: alone},
    })
    p.v = q.v = own.w = 99
    player([clip('both', 1, 1), clip('later', 3, 1), clip('alone', 5, 1)])(0)
    expect([p.v, q.v, own.w]).toEqual([1, 1, 7])
  })

  test('changing the clip list keeps the values of a finished timeline', () => {
    const o = {v: 0}
    const tl = gsap
      .timeline({paused: true})
      .fromTo(o, {v: 0}, {v: 1, duration: 1, ease: 'none'}, 0)
      .to(o, {v: 0.2, duration: 1, ease: 'none'}, 2)
    const other = gsap.to({x: 0}, {x: 1, duration: 1, paused: true})
    setRegistry({tl: {animation: tl}, other: {animation: other}})
    player([clip('tl', 0, 3), clip('other', 4, 1)])(5)
    expect(o.v).toBeCloseTo(0.2, 6)

    syncPreparedGsapClipGroupsAtPosition(
      5,
      prepareGsapClipSyncGroups([clip('tl', 0, 3), clip('other', 4.5, 1)]),
      true,
    )
    expect(o.v).toBeCloseTo(0.2, 6)
  })
})
