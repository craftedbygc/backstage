import {gsap} from 'gsap'
import {gsapAdapter} from './gsapAdapter'
import {linkTimelineChildren} from './timelineChildren'
import {labelsHeldByChild} from './timelineLabels'

const quiet = {callbacks: false}

describe('GSAP labels', () => {
  const build = () => {
    const o = {a: 0, b: 0, c: 0}
    const timeline = gsap
      .timeline({paused: true})
      .to(o, {a: 1, duration: 1}, 0)
      .addLabel('middle', 1.5)
      .addLabel('b', 2)
      .to(o, {b: 1, duration: 1}, 'b')
      .addLabel('end')
    return {timeline, link: linkTimelineChildren(gsapAdapter, timeline)}
  }
  const read = (timeline: unknown) =>
    Object.fromEntries(
      gsapAdapter.readLabels(timeline).map((l) => [l.name, l.time]),
    )
  const at = (a: [number, number], b: [number, number]) => [
    {childId: 'child_0', localStart: a[0], localDuration: a[1]},
    {childId: 'child_1', localStart: b[0], localDuration: b[1]},
  ]

  test('are read by time, and only from timelines', () => {
    expect(gsapAdapter.readLabels(build().timeline)).toEqual([
      {name: 'middle', time: 1.5},
      {name: 'b', time: 2},
      {name: 'end', time: 3},
    ])
    expect(gsapAdapter.readLabels(gsap.to({x: 0}, {x: 1}))).toEqual([])
  })

  test('follow the child they were written beside, in the timeline too', () => {
    const {timeline, link} = build()
    const timings = at([0, 1], [4, 2])
    gsapAdapter.writeChildTimings(timeline, timings, link)
    expect(read(timeline)).toEqual({middle: 1.5, b: 4, end: 6})
    timeline.seek('b')
    expect(timeline.time()).toBe(4)

    const before = {...timeline.labels}
    gsapAdapter.writeChildTimings(timeline, timings, link)
    expect(timeline.labels).toEqual(before)
  })

  test('which child holds a label is known after a write', () => {
    const {timeline, link} = build()
    expect(labelsHeldByChild(link.get('child_1')).size).toBe(0)
    gsapAdapter.writeChildTimings(timeline, at([0, 1], [2, 1]), link)
    expect([...labelsHeldByChild(link.get('child_0'))]).toEqual([])
    expect([...labelsHeldByChild(link.get('child_1'))]).toEqual(['b', 'end'])

    // Moved in code to the end of the other child.
    timeline.labels.b = 1
    gsapAdapter.writeChildTimings(timeline, at([0, 1], [2, 1]), link)
    expect([...labelsHeldByChild(link.get('child_0'))]).toEqual(['b'])
    expect([...labelsHeldByChild(link.get('child_1'))]).toEqual(['end'])
    expect(labelsHeldByChild(undefined).size).toBe(0)
  })

  test('keep their child when another one comes to the same time', () => {
    const {timeline, link} = build()
    gsapAdapter.writeChildTimings(timeline, at([2, 1], [2, 1]), link)
    gsapAdapter.writeChildTimings(timeline, at([5, 1], [2.5, 1]), link)
    expect(read(timeline)).toEqual({middle: 1.5, b: 2.5, end: 3.5})
  })

  test('a label moved or added in code is tied to what is there then', () => {
    const {timeline, link} = build()
    gsapAdapter.writeChildTimings(timeline, at([0, 1], [4, 1]), link)
    timeline.addLabel('b', 0).addLabel('late', 4)
    gsapAdapter.writeChildTimings(timeline, at([1, 1], [6, 1]), link)
    expect(read(timeline)).toEqual({b: 1, middle: 1.5, late: 6, end: 7})
  })

  test('a label that a delayed child was added at keeps its distance', () => {
    const o = {a: 0, b: 0}
    const timeline = gsap
      .timeline({paused: true})
      .to(o, {a: 1, duration: 1}, 0)
      // Also the end of the first child.
      .addLabel('b', 1)
      .to(o, {b: 1, duration: 1, delay: 0.25}, 'b')
      .addLabel('visible', 1.25)
    const link = linkTimelineChildren(gsapAdapter, timeline)
    const write = (a: [number, number], b: [number, number]) => {
      for (let i = 0; i < 2; i++) {
        gsapAdapter.writeChildTimings(timeline, at(a, b), link)
      }
      return read(timeline)
    }
    expect(write([0, 1], [1.25, 1])).toEqual({b: 1, visible: 1.25})
    expect(write([0, 2], [4, 2])).toEqual({b: 3.75, visible: 4})
    // There is no room for it here, and it comes back afterwards.
    expect(write([0, 2], [0.1, 1])).toEqual({b: 0, visible: 0.1})
    expect(write([0, 2], [3, 1])).toEqual({b: 2.75, visible: 3})
  })

  test('a child that starts at the label goes before a delayed one', () => {
    const o = {a: 0, b: 0}
    const timeline = gsap
      .timeline({paused: true})
      .addLabel('b', 1)
      .to(o, {a: 1, duration: 1, delay: 0.25}, 'b')
      .to(o, {b: 1, duration: 1}, 'b')
    const link = linkTimelineChildren(gsapAdapter, timeline)
    // Children are listed by start, so the first is the one without a delay.
    gsapAdapter.writeChildTimings(timeline, at([3, 1], [5, 1]), link)
    expect(read(timeline)).toEqual({b: 3})
  })

  test('a rebuilt timeline is retimed from the timings in its code', () => {
    const first = build()
    const timings = at([0, 1], [4, 2])
    gsapAdapter.writeChildTimings(first.timeline, timings, first.link)
    const rebuilt = build()
    // The caller still holds the children of the first one.
    gsapAdapter.writeChildTimings(rebuilt.timeline, timings, first.link)
    expect(read(rebuilt.timeline)).toEqual({middle: 1.5, b: 4, end: 6})
    expect(gsapAdapter.readDuration(rebuilt.timeline)).toBe(6)
  })

  test('the id of a killed child is not given to another one', () => {
    const {timeline, link} = build()
    ;(link.get('child_0') as gsap.core.Tween).kill()
    gsapAdapter.writeChildTimings(timeline, at([0, 1], [4, 1]), link)
    expect((link.get('child_1') as gsap.core.Tween).startTime()).toBe(4)
  })
})

describe('GSAP parts', () => {
  const targets = () => [
    {x: 0, y: 0},
    {x: 0, y: 0},
    {x: 0, y: 0},
  ]
  /** `label: start+duration start+duration` */
  const show = (animation: unknown) =>
    gsapAdapter
      .readParts(animation)
      .map(
        (p) =>
          `${p.label}: ` +
          p.segments.map((s) => `${s.start}+${s.duration}`).join(' '),
      )
  const parts = (vars: gsap.TweenVars, of: object | object[] = targets()) =>
    show(gsap.to(of, {paused: true, ...vars}))

  test('nothing to show when all run together, and for a timeline', () => {
    expect(parts({x: 1, y: 1, duration: 2})).toEqual([])
    expect(parts({x: 1, stagger: 0.5}, {x: 0})).toEqual([])
    expect(gsapAdapter.readParts(gsap.timeline().to({x: 0}, {x: 1}))).toEqual(
      [],
    )
  })

  test('a stagger has a part per target', () => {
    const of = targets()
    const tween = gsap.to(of, {
      x: 1,
      y: 1,
      duration: 1,
      stagger: 0.2,
      paused: true,
    })
    expect(gsapAdapter.readParts(tween)).toEqual(
      of.map((target, i) => ({
        partId: `target_${i}`,
        label: `Object ${i + 1}`,
        target,
        segments: [{start: i * 0.2, duration: 1}],
      })),
    )
    expect(
      parts({x: 1, duration: 1, stagger: {amount: 1, from: 'end'}}),
    ).toEqual(['Object 1: 1+1', 'Object 2: 0.5+1', 'Object 3: 0+1'])
    expect(
      parts({x: 1, duration: 1, stagger: {amount: 1, grid: [1, 3], from: 1}}),
    ).toEqual(['Object 1: 1+1', 'Object 2: 0+1', 'Object 3: 1+1'])
  })

  test('durations and delays per target count as well', () => {
    expect(
      parts({
        x: 1,
        duration: (i: number) => 1 + i,
        delay: (i: number) => i * 0.5,
      }),
    ).toEqual(['Object 1: 0+1', 'Object 2: 0.5+2', 'Object 3: 1+3'])
  })

  test('repeats inside a stagger: all of them, or one cycle when endless', () => {
    expect(parts({x: 1, duration: 1, stagger: {each: 0.5, repeat: 1}})).toEqual(
      ['Object 1: 0+2', 'Object 2: 0.5+2', 'Object 3: 1+2'],
    )

    const endless = gsap.to(targets(), {
      x: 1,
      duration: 1,
      stagger: {each: 0.5, repeat: -1},
      paused: true,
    })
    expect(gsapAdapter.readDuration(endless)).toBe(2)
    expect(show(endless)).toEqual([
      'Object 1: 0+1',
      'Object 2: 0.5+1',
      'Object 3: 1+1',
    ])
  })

  test('keyframes in each of their forms have a part per property', () => {
    const of = {x: 0, y: 0}
    const inArray = [
      {x: 1, duration: 1},
      {x: 2, y: 3, duration: 0.5, delay: 0.25},
    ]
    expect(parts({keyframes: inArray}, of)).toEqual([
      'x: 0+1 1.25+0.5',
      'y: 1.25+0.5',
    ])
    const percents = {'0%': {x: 5}, '50%': {x: 1, y: 3}, '100%': {x: 2}}
    expect(parts({keyframes: percents, duration: 2}, of)).toEqual([
      'x: 0+1 1+1',
      'y: 0+1',
    ])
    expect(
      parts({keyframes: {x: [0, 5, 2], y: [1, 2]}, duration: 2}, of),
    ).toEqual(['x: 0+1 1+1', 'y: 0+2'])
  })

  test('keyframes follow the length and the ease of the tween', () => {
    const o = {x: 0, y: 0}
    const tween = gsap.to(o, {
      keyframes: [
        {x: 1, duration: 1},
        {y: 1, duration: 1},
      ],
      ease: 'power2.in',
      duration: 4,
      paused: true,
    })
    const [x, y] = gsapAdapter.readParts(tween)
    const start = y!.segments[0]!.start
    expect(x!.segments).toEqual([{start: 0, duration: start}])
    gsapAdapter.seek(tween, start - 0.01, quiet)
    expect(o.y).toBe(0)
    gsapAdapter.seek(tween, start + 0.01, quiet)
    expect(o.x).toBe(1)
    expect(o.y).toBeGreaterThan(0)
  })

  test('staggered keyframes', () => {
    const keyframes = [
      {x: 1, duration: 1},
      {x: 2, duration: 0.5},
    ]
    expect(parts({keyframes, stagger: 0.5})).toEqual([
      'Object 1: 0+1 1+0.5',
      'Object 2: 0.5+1 1.5+0.5',
      'Object 3: 1+1 2+0.5',
    ])
  })

  test('are remembered until the tween is retimed', () => {
    const timeline = gsap
      .timeline({paused: true})
      .to(targets(), {x: 1, duration: 1, stagger: 0.5})
    const tween = gsapAdapter.readChildren(timeline)[0]!.animation
    const before = gsapAdapter.readParts(tween)
    expect(gsapAdapter.readParts(tween)).toBe(before)
    gsapAdapter.writeChildTimings(
      timeline,
      [{childId: 'child_0', localStart: 1, localDuration: 4}],
      linkTimelineChildren(gsapAdapter, timeline),
    )
    expect(show(tween)).toEqual([
      'Object 1: 0+2',
      'Object 2: 1+2',
      'Object 3: 2+2',
    ])
  })

  test('reading them does not make a tween read its start values', () => {
    const of = [{x: 0}, {x: 0}]
    const tween = gsap.to(of, {
      x: 100,
      duration: 1,
      stagger: 1,
      ease: 'none',
      paused: true,
    })
    gsapAdapter.readParts(tween)
    of[0]!.x = 50
    gsapAdapter.seek(tween, 0.5, quiet)
    expect(of[0]!.x).toBe(75)
  })

  test('an endless stagger in a timeline takes one cycle and can be resized', () => {
    const of = [{x: 0}, {x: 0}]
    const timeline = gsap.timeline({paused: true}).to(of, {
      x: 100,
      duration: 1,
      ease: 'none',
      stagger: {each: 1, repeat: -1},
    })
    expect(gsapAdapter.readChildren(timeline)[0]).toMatchObject({
      localStart: 0,
      localDuration: 2,
    })
    const link = linkTimelineChildren(gsapAdapter, timeline)
    const timing = {childId: 'child_0', localStart: 1, localDuration: 4}
    for (let i = 0; i < 2; i++) {
      gsapAdapter.writeChildTimings(timeline, [timing], link)
      expect(gsapAdapter.readChildren(timeline)[0]).toMatchObject(timing)
      expect(gsapAdapter.readDuration(timeline)).toBe(5)
    }
    gsapAdapter.seek(timeline, 2, quiet)
    expect(of[0]!.x).toBeCloseTo(50)
    expect(of[1]!.x).toBe(0)
  })
})
