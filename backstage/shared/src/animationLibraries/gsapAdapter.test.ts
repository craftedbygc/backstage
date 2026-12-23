import {gsap} from 'gsap'
import {gsapAdapter} from './gsapAdapter'

describe('gsapAdapter', () => {
  const quiet = {callbacks: false}

  test('readDuration covers every repeat, and one cycle of an infinite one', () => {
    const o = {x: 0}
    const to = (vars: gsap.TweenVars) =>
      gsap.to(o, {x: 1, paused: true, ...vars})
    expect(gsapAdapter.readDuration(to({duration: 2, repeat: 2}))).toBe(6)
    expect(
      gsapAdapter.readDuration(to({duration: 2, repeat: -1, repeatDelay: 1})),
    ).toBe(3)
    expect(
      gsapAdapter.readDuration(to({duration: 2, repeat: -1, yoyo: true})),
    ).toBe(4)
  })

  test('a finite timeline holding an infinite child reports the furthest child end', () => {
    const o = {x: 0, y: 0}
    const tl = gsap.timeline({paused: true})
    tl.to(o, {x: 1, duration: 2})
    tl.to(o, {y: 1, duration: 1.5, repeat: -1, ease: 'none'}, 1)
    const child = gsapAdapter.readChildren(tl).find((c) => c.localStart === 1)!
    expect(gsapAdapter.readDuration(tl)).toBe(
      child.localStart + child.localDuration,
    )
    expect(gsapAdapter.readDuration(tl)).toBe(2.5)

    // its own repeats multiply it; infinite repeats count one cycle
    const twice = gsap
      .timeline({paused: true, repeat: 1})
      .to(o, {y: 1, duration: 1, repeat: -1})
    expect(gsapAdapter.readDuration(twice)).toBe(2)
    const forever = gsap
      .timeline({paused: true, repeat: -1})
      .to(o, {y: 1, duration: 1, repeat: -1})
    expect(gsapAdapter.readDuration(forever)).toBe(1)
  })

  test("a repeat seek rewrites the value at times that aren't round", () => {
    for (const t of [0.5, 1 / 3, 0.7, 2 / 3]) {
      const o = {x: 0}
      const tl = gsap
        .timeline({paused: true})
        .to(o, {x: 100, duration: 1, ease: 'none'})
      gsapAdapter.seek(tl, t, quiet)
      o.x = 999
      gsapAdapter.seek(tl, t, quiet)
      expect(o.x).toBeCloseTo(100 * t, 1)
    }
  })

  test('isInfinite is about the animation itself, not its children', () => {
    const o = {x: 0}
    const to = (vars: gsap.TweenVars) =>
      gsap.to(o, {x: 1, duration: 1, paused: true, ...vars})
    const timeline = (vars: gsap.TimelineVars) =>
      gsap
        .timeline({paused: true, ...vars})
        .add(to({repeat: -1, paused: false}))
    expect(gsapAdapter.isInfinite(to({repeat: -1}))).toBe(true)
    expect(gsapAdapter.isInfinite(to({repeat: 3}))).toBe(false)
    expect(gsapAdapter.isInfinite(to({}))).toBe(false)
    expect(gsapAdapter.isInfinite(timeline({repeat: -1}))).toBe(true)
    expect(gsapAdapter.isInfinite(timeline({}))).toBe(false)
  })

  test('the end margin is only used where the seek would wrap', () => {
    const o = {x: 0, y: 0}
    const tl = gsap.timeline({paused: true})
    tl.to(o, {x: 100, duration: 2, ease: 'none'})
    tl.to(o, {y: 100, duration: 1, repeat: -1, ease: 'none'}, 1)
    gsapAdapter.seek(tl, 1.5, quiet)
    expect(o.x).toBeCloseTo(75)
    expect(o.y).toBeCloseTo(50)
    gsapAdapter.seek(tl, gsapAdapter.readDuration(tl), quiet)
    expect(o.x).toBeCloseTo(100, 1)
    expect(o.y).toBeGreaterThan(99)

    // a finite animation is seeked to exactly its end
    const finite = gsap.to(o, {x: 7, duration: 1, paused: true})
    gsapAdapter.seek(finite, 1, quiet)
    expect(o.x).toBe(7)
  })

  test('seek covers all cycles of a repeating tween', () => {
    const o = {x: 0}
    const tween = gsap.to(o, {
      x: 100,
      duration: 1,
      repeat: 2,
      ease: 'none',
      paused: true,
    })
    gsapAdapter.seek(tween, 2.25, quiet)
    expect(o.x).toBeCloseTo(25)
    gsapAdapter.seek(tween, 3, quiet)
    expect(o.x).toBeCloseTo(100)
  })

  test('seek stops just before the wrap of an infinite animation', () => {
    const o = {x: 0}
    const tween = gsap.to(o, {
      x: 100,
      duration: 1,
      repeat: -1,
      ease: 'none',
      paused: true,
    })
    gsapAdapter.seek(tween, gsapAdapter.readDuration(tween), quiet)
    expect(o.x).toBeCloseTo(100, 1)

    const yoyo = gsap.to(o, {
      x: 0,
      duration: 1,
      repeat: -1,
      yoyo: true,
      ease: 'none',
      paused: true,
    })
    gsapAdapter.seek(yoyo, gsapAdapter.readDuration(yoyo), quiet)
    expect(o.x).toBeCloseTo(100, 1)
  })

  test('seek leaves the animation paused and honours the callbacks flag', () => {
    const onComplete = jest.fn()
    const tween = gsap.to({x: 0}, {x: 1, duration: 1, paused: true, onComplete})
    gsapAdapter.seek(tween, 1, quiet)
    expect(onComplete).not.toHaveBeenCalled()
    expect(tween.paused()).toBe(true)

    const loud = gsap.to({x: 0}, {x: 1, duration: 1, paused: true, onComplete})
    gsapAdapter.seek(loud, 1, {callbacks: true})
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  test('seek falls back for test doubles without totalTime', () => {
    const time = jest.fn()
    gsapAdapter.seek({time, duration: () => 2}, 1, quiet)
    expect(time).toHaveBeenCalledWith(1, true)
    const progress = jest.fn()
    gsapAdapter.seek({progress, duration: () => 2}, 1, quiet)
    expect(progress).toHaveBeenCalledWith(0.5, true)
  })

  test('readTargets of a timeline are those of its descendants, once each', () => {
    const a = {x: 0}
    const b = {x: 0}
    const nested = gsap.timeline().to(b, {x: 1})
    const tl = gsap
      .timeline({paused: true})
      .to(a, {x: 1})
      .to(b, {x: 2})
      .add(nested)
    expect(gsapAdapter.readTargets(tl)).toEqual([a, b])
  })

  test('a tween has no children', () => {
    const tween = gsap.to({x: 0}, {x: 1, paused: true})
    expect(gsapAdapter.readChildren(tween)).toEqual([])
    expect(gsapAdapter.kindOf(tween)).toBe('tween')
  })

  test('writeChildTimings moves and resizes children, nested timelines included', () => {
    const o = {x: 0}
    const nested = gsap.timeline().to(o, {x: 1, duration: 1})
    const tl = gsap
      .timeline({paused: true})
      .to(o, {x: 5, duration: 1})
      .add(nested, 2)
    const byId = new Map(
      gsapAdapter.readChildren(tl).map((c) => [c.childId, c.animation]),
    )
    expect(
      gsapAdapter.writeChildTimings(
        tl,
        [
          {childId: 'child_0', localStart: 1, localDuration: 2},
          {childId: 'nested_0', localStart: 4, localDuration: 2},
        ],
        byId,
      ),
    ).toBe(true)
    expect(
      gsapAdapter
        .readChildren(tl)
        .map((c) => [c.childId, c.localStart, c.localDuration]),
    ).toEqual([
      ['child_0', 1, 2],
      ['nested_0', 4, 2],
    ])
    expect(gsapAdapter.readDuration(tl)).toBe(6)
  })

  test.each([0, 0.5, 1.5, 2.5, 3])(
    'seeking a timeline to %s again writes its values back, without callbacks',
    (time) => {
      const o = {v: 0}
      const onUpdate = jest.fn()
      const tl = gsap
        .timeline({paused: true, onUpdate})
        .fromTo(o, {v: 0}, {v: 1, duration: 1, ease: 'none'}, 0)
        .to(o, {v: 0.2, duration: 1, ease: 'none'}, 2)
      gsapAdapter.seek(tl, 3, {callbacks: true})
      gsapAdapter.seek(tl, time, {callbacks: true})
      const right = o.v
      onUpdate.mockClear()

      gsapAdapter.seek(tl, time, {callbacks: true})
      expect(o.v).toBeCloseTo(right, 6)
      o.v = 99
      gsapAdapter.seek(tl, time, {callbacks: true})
      expect(o.v).toBeCloseTo(right, 6)
      expect(onUpdate).not.toHaveBeenCalled()
    },
  )

  test('seeking to 0 before the first play writes from values but reads nothing', () => {
    const o = {from: 5, to: 5}
    const from = gsap.from(o, {from: 50, duration: 1, paused: true})
    const to = gsap.to(o, {to: 100, duration: 1, ease: 'none', paused: true})
    o.from = 99
    gsapAdapter.seek(from, 0, quiet)
    gsapAdapter.seek(to, 0, quiet)
    expect(o.from).toBe(50)

    // A start value set after registration still counts.
    o.to = 20
    gsapAdapter.seek(to, 0.5, quiet)
    expect(o.to).toBe(60)
    // And the end of a `from()` is the value from before it was created.
    gsapAdapter.seek(from, 1, quiet)
    expect(o.from).toBe(5)
  })
})
