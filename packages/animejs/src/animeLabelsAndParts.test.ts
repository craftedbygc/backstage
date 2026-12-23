import * as animeV5 from 'animejs'
import * as animeV4 from 'animejs-v4'
import {createAnimeAdapter} from './animeAdapter'

type Anime = typeof animeV5

const versions: Array<[string, Anime]> = [
  ['v5', animeV5],
  ['v4', animeV4 as unknown as Anime],
]

describe.each(versions)('Anime.js %s', (_name, anime) => {
  const {animate, createTimeline, createTimer, engine, stagger} = anime
  const adapter = createAnimeAdapter(engine, anime.eases)

  describe.each(['ms', 's'] as const)('time unit %s', (unit) => {
    /** One second in the current time unit. */
    const sec = unit === 's' ? 1 : 1000

    beforeEach(() => {
      engine.useDefaultMainLoop = false
      engine.timeUnit = unit
    })
    afterEach(() => {
      engine.timeUnit = 'ms'
      engine.useDefaultMainLoop = true
    })

    const link = (timeline: unknown) =>
      new Map(
        adapter.readChildren(timeline).map((c) => [c.childId, c.animation]),
      )

    describe('labels', () => {
      const build = () =>
        createTimeline({autoplay: false})
          .add({a: 0}, {a: 1, duration: 1 * sec}, 0)
          .label('b', 2 * sec)
          .label('middle', 1.5 * sec)
          .add({b: 0}, {b: 1, duration: 1 * sec}, 'b')
          .label('end', 3 * sec)
      const read = (timeline: unknown) =>
        adapter.readLabels(timeline).map((l) => [l.name, l.time])
      const near = (n: number) => expect.closeTo(n, 5)
      const at = (a: [number, number], b: [number, number]) => [
        {childId: 'child_0', localStart: a[0], localDuration: a[1]},
        {childId: 'child_1', localStart: b[0], localDuration: b[1]},
      ]

      test('are read in seconds, by time, and only from timelines', () => {
        expect(read(build())).toEqual([
          ['middle', near(1.5)],
          ['b', near(2)],
          ['end', near(3)],
        ])
        expect(read(animate({x: 0}, {x: 1, autoplay: false}))).toEqual([])
      })

      test('follow the child they were written beside, in the timeline too', () => {
        const tl = build()
        const children = link(tl)
        const timings = at([0, 1], [4, 2])
        adapter.writeChildTimings(tl, timings, children)
        expect(read(tl)).toEqual([
          ['middle', near(1.5)],
          ['b', near(4)],
          ['end', near(6)],
        ])
        expect(tl.labels.b).toBeCloseTo(4 * sec, 3)

        const before = {...tl.labels}
        adapter.writeChildTimings(tl, timings, children)
        expect({...tl.labels}).toEqual(before)

        // An animation added at the label starts where the label is now.
        tl.add({c: 0}, {c: 1, duration: 1 * sec}, 'b')
        expect(adapter.readChildren(tl)[2]!.localStart).toBeCloseTo(4, 5)
      })

      test('keep their child when another one comes to the same time', () => {
        const tl = build()
        const children = link(tl)
        adapter.writeChildTimings(tl, at([2, 1], [2, 1]), children)
        adapter.writeChildTimings(tl, at([5, 1], [2.5, 1]), children)
        expect(read(tl)).toEqual([
          ['middle', near(1.5)],
          ['b', near(2.5)],
          ['end', near(3.5)],
        ])
      })

      test('a label that a delayed child was added at keeps its distance', () => {
        const tl = createTimeline({autoplay: false})
          .add({a: 0}, {a: 1, duration: 1 * sec}, 0)
          // Also the end of the first child.
          .label('b', 1 * sec)
          .add({b: 0}, {b: 1, duration: 1 * sec, delay: 0.25 * sec}, 'b')
          .label('visible', 1.25 * sec)
        const children = link(tl)
        const write = (a: [number, number], b: [number, number]) => {
          for (let i = 0; i < 2; i++) {
            adapter.writeChildTimings(tl, at(a, b), children)
          }
          return read(tl)
        }
        const labels = (b: number, visible: number) => [
          ['b', near(b)],
          ['visible', near(visible)],
        ]
        expect(write([0, 1], [1.25, 1])).toEqual(labels(1, 1.25))
        expect(write([0, 2], [4, 2])).toEqual(labels(3.75, 4))
        // There is no room for it here, and it comes back afterwards.
        expect(write([0, 2], [0.1, 1])).toEqual(labels(0, 0.1))
        expect(write([0, 2], [3, 1])).toEqual(labels(2.75, 3))
      })

      test('a child that starts at the label goes before a delayed one', () => {
        const tl = createTimeline({autoplay: false})
          .label('b', 1 * sec)
          .add({a: 0}, {a: 1, duration: 1 * sec, delay: 0.25 * sec}, 'b')
          .add({b: 0}, {b: 1, duration: 1 * sec}, 'b')
        adapter.writeChildTimings(tl, at([5, 1], [3, 1]), link(tl))
        expect(read(tl)).toEqual([['b', near(3)]])
      })

      test('a rebuilt timeline is retimed from the timings in its code', () => {
        const first = link(build())
        const rebuilt = build()
        expect(
          adapter.writeChildTimings(rebuilt, at([0, 1], [4, 2]), first),
        ).toBe(true)
        expect(read(rebuilt)).toEqual([
          ['middle', near(1.5)],
          ['b', near(4)],
          ['end', near(6)],
        ])
      })

      test('of a synced timeline are in the time of the child', () => {
        const outer = createTimeline({autoplay: false}).sync(build(), 0)
        adapter.writeChildTimings(
          outer,
          [{childId: 'nested_0', localStart: 1, localDuration: 6}],
          link(outer),
        )
        const [child] = adapter.readChildren(outer)
        expect(read(child!.animation)).toEqual([
          ['middle', near(3)],
          ['b', near(4)],
          ['end', near(6)],
        ])
      })
    })

    describe('parts', () => {
      const show = (animation: unknown) =>
        adapter
          .readParts(animation)
          .map(
            (p) =>
              `${p.label}: ` +
              p.segments.map((s) => `${s.start}+${s.duration}`).join(' '),
          )
      const options = {duration: 1 * sec, autoplay: false}
      const pair = () => [
        {x: 0, y: 0},
        {x: 0, y: 0},
      ]

      test('nothing to show when all run together, and for a timeline', () => {
        const target = {x: 0, y: 0}
        expect(show(animate(target, {x: 1, y: 1, ...options}))).toEqual([])
        expect(
          show(animate(pair(), {x: 1, delay: 0.5 * sec, ...options})),
        ).toEqual([])
        expect(show(createTimer(options))).toEqual([])
        expect(
          show(createTimeline({autoplay: false}).add(target, {x: [0, 1, 2]})),
        ).toEqual([])
      })

      test('a stagger has a part per target', () => {
        const targets = pair()
        const tween = animate(targets, {
          x: 1,
          y: 1,
          delay: stagger(0.2 * sec, {start: 0.5 * sec}),
          ...options,
        })
        expect(adapter.readParts(tween)).toEqual([
          {
            partId: 'target_0',
            label: 'Object 1',
            target: targets[0],
            segments: [{start: 0, duration: 1}],
          },
          {
            partId: 'target_1',
            label: 'Object 2',
            target: targets[1],
            segments: [{start: 0.2, duration: 1}],
          },
        ])
      })

      test('keyframes and own timing have a part per property', () => {
        const target = {x: 0, y: 0}
        expect(
          show(animate(target, {x: [0, 10, 5], y: 3, ...options})),
        ).toEqual(['x: 0+0.5 0.5+0.5', 'y: 0+1'])
        const tween = animate(target, {
          x: [
            {to: 1, duration: 0.5 * sec},
            {to: 2, duration: 1 * sec, delay: 0.25 * sec},
          ],
          y: {to: 3, delay: 0.1 * sec},
          ...options,
        })
        expect(show(tween)).toEqual(['x: 0+0.5 0.75+1', 'y: 0.1+1'])
      })

      test('a part for each pair when both differ', () => {
        const tween = animate(pair(), {
          x: 1,
          y: {to: 1, duration: 0.5 * sec},
          delay: stagger(0.2 * sec),
          ...options,
        })
        expect(show(tween)).toEqual([
          'Object 1 x: 0+1',
          'Object 1 y: 0+0.5',
          'Object 2 x: 0.2+1',
          'Object 2 y: 0.2+0.5',
        ])
      })

      test.each([
        ['reversed', {reversed: true}],
        ['a playback ease', {playbackEase: 'inQuad'}],
      ] as Array<[string, object]>)(
        'are when the playhead gets there with %s',
        (_what, extra) => {
          const target = {x: 0, y: 0}
          const tween = animate(target, {
            x: [0, 10],
            y: {from: 0, to: 10, duration: 0.5 * sec},
            ...options,
            ...extra,
          })
          const y = adapter.readParts(tween).find((p) => p.label === 'y')!
          const {start, duration} = y.segments[0]!
          expect(duration).toBeLessThan(1)
          const valueAt = (seconds: number) => {
            adapter.seek(tween, seconds, {callbacks: false})
            return target.y
          }
          expect(valueAt(start + 0.02)).not.toBe(valueAt(start + 0.1))
          for (const outside of [start - 0.01, start + duration + 0.01]) {
            if (outside < 0 || outside > 1) continue
            expect([0, 10]).toContain(valueAt(outside))
          }
        },
      )

      test('are remembered until the animation is retimed', () => {
        const tl = createTimeline({autoplay: false}).add(
          pair(),
          {x: 1, duration: 1 * sec, delay: stagger(1 * sec)},
          0,
        )
        const child = adapter.readChildren(tl)[0]!.animation
        const before = adapter.readParts(child)
        expect(adapter.readParts(child)).toBe(before)
        adapter.writeChildTimings(
          tl,
          [{childId: 'child_0', localStart: 0, localDuration: 4}],
          link(tl),
        )
        expect(show(child)).toEqual(['Object 1: 0+2', 'Object 2: 2+2'])
      })

      test('of a synced child are stretched with it', () => {
        const inner = animate(pair(), {
          x: 1,
          delay: stagger(1 * sec),
          ...options,
        })
        const tl = createTimeline({autoplay: false}).sync(inner, 0)
        adapter.writeChildTimings(
          tl,
          [{childId: 'child_0', localStart: 0, localDuration: 4}],
          link(tl),
        )
        expect(show(adapter.readChildren(tl)[0]!.animation)).toEqual([
          'Object 1: 0+2',
          'Object 2: 2+2',
        ])
      })

      test('reading them changes nothing on the target', () => {
        const target = {x: 0}
        const tween = animate(target, {x: [10, 20, 30], ...options})
        target.x = 99
        adapter.readParts(tween)
        adapter.describe(tween)
        expect(target.x).toBe(99)
      })
    })
  })
})
