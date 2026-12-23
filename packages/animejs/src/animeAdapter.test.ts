import * as animeV5 from 'animejs'
import * as animeV4 from 'animejs-v4'
import {createAnimeAdapter} from './animeAdapter'

// v4 and v5 expose the same public API for what these tests use.
type Anime = typeof animeV5

const versions: Array<[string, Anime]> = [
  ['v5', animeV5],
  ['v4', animeV4 as unknown as Anime],
]
const units = ['ms', 's'] as const

describe.each(versions)('Anime.js %s adapter', (_name, anime) => {
  const {animate, createTimeline, createTimer, engine} = anime
  const adapter = createAnimeAdapter(engine)

  describe.each(units)('time unit %s', (unit) => {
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

    const render = (animation: unknown, seconds: number) =>
      adapter.seek(animation, seconds, {callbacks: false})

    describe('tweens', () => {
      test('reads kind, id and duration in seconds', () => {
        const target = {x: 0}
        const auto = animate(target, {
          x: 100,
          duration: 2 * sec,
          autoplay: false,
        })
        const named = animate(target, {
          x: 100,
          duration: 1 * sec,
          autoplay: false,
          id: 'move',
        })
        expect(adapter.kindOf(auto)).toBe('tween')
        expect(adapter.readId(auto)).toBeUndefined()
        expect(adapter.readId(named)).toBe('move')
        expect(adapter.readDuration(auto)).toBeCloseTo(2, 6)
        expect(adapter.readDuration(named)).toBeCloseTo(1, 6)
      })

      test('seeks forwards, backwards and past the end', () => {
        const target = {x: 0}
        const tween = animate(target, {
          x: 100,
          duration: 1 * sec,
          ease: 'linear',
          autoplay: false,
        })
        render(tween, 0.5)
        expect(target.x).toBeCloseTo(50, 3)
        render(tween, 1)
        expect(target.x).toBeCloseTo(100, 3)
        render(tween, 0.25)
        expect(target.x).toBeCloseTo(25, 3)
        render(tween, 5)
        expect(target.x).toBeCloseTo(100, 3)
        render(tween, 0)
        expect(target.x).toBeCloseTo(0, 3)
      })

      test('seek keeps a playing animation paused', () => {
        const target = {x: 0}
        const tween = animate(target, {x: 100, duration: 1 * sec})
        render(tween, 0.5)
        expect(tween.paused).toBe(true)
      })

      test('runs the animation callbacks only when asked to', () => {
        const target = {x: 0}
        const onUpdate = jest.fn()
        const tween = animate(target, {
          x: 100,
          duration: 1 * sec,
          autoplay: false,
          onUpdate,
        })
        adapter.seek(tween, 0.4, {callbacks: false})
        expect(onUpdate).not.toHaveBeenCalled()
        adapter.seek(tween, 0.6, {callbacks: true})
        expect(onUpdate).toHaveBeenCalled()
      })

      test('a delay is not part of the duration, the seek time starts after it', () => {
        const target = {x: 0}
        const tween = animate(target, {
          x: 100,
          duration: 1 * sec,
          delay: 0.5 * sec,
          ease: 'linear',
          autoplay: false,
        })
        expect(adapter.readDuration(tween)).toBeCloseTo(1, 6)
        render(tween, 0.5)
        expect(target.x).toBeCloseTo(50, 3)
      })

      test('a finite loop counts all repeats', () => {
        const target = {x: 0}
        const tween = animate(target, {
          x: 100,
          duration: 1 * sec,
          loop: 2,
          ease: 'linear',
          autoplay: false,
        })
        expect(adapter.readDuration(tween)).toBeCloseTo(3, 6)
        render(tween, 2.5)
        expect(target.x).toBeCloseTo(50, 3)
      })

      test('an infinite loop reports one cycle and ends on its last frame', () => {
        const target = {x: 0}
        const tween = animate(target, {
          x: 100,
          duration: 1 * sec,
          loop: true,
          ease: 'linear',
          autoplay: false,
        })
        const duration = adapter.readDuration(tween)
        expect(duration).toBeCloseTo(1, 6)
        render(tween, duration)
        expect(target.x).toBeGreaterThan(99.9)
      })

      test('an infinite alternating loop reports the way there and back', () => {
        const target = {x: 0}
        const tween = animate(target, {
          x: 100,
          duration: 1 * sec,
          loop: true,
          alternate: true,
          ease: 'linear',
          autoplay: false,
        })
        const duration = adapter.readDuration(tween)
        expect(duration).toBeCloseTo(2, 6)
        render(tween, 1)
        expect(target.x).toBeCloseTo(100, 3)
        render(tween, duration)
        expect(target.x).toBeLessThan(0.1)
      })

      test('a timer is a tween without targets', () => {
        const timer = createTimer({duration: 2 * sec, autoplay: false})
        expect(adapter.kindOf(timer)).toBe('tween')
        expect(adapter.readTargets(timer)).toEqual([])
        expect(adapter.readDuration(timer)).toBeCloseTo(2, 6)
        expect(() => render(timer, 1)).not.toThrow()
      })

      test('reads every target', () => {
        const a = {x: 0}
        const b = {x: 0}
        const tween = animate([a, b], {x: 1, autoplay: false})
        expect(adapter.readTargets(tween)).toEqual([a, b])
      })

      test.each(['paused straight away', 'allowed to finish'])(
        'still seeks after the engine ran it (%s)',
        async (how) => {
          const target = {x: 0}
          const tween = animate(target, {
            x: 100,
            duration: 0.03 * sec,
            ease: 'linear',
          })
          if (how === 'paused straight away') adapter.pause(tween)
          for (let i = 0; i < 8; i++) {
            await new Promise((resolve) => setTimeout(resolve, 10))
            engine.update(performance.now())
          }
          // The engine cancels a tickable that is both completed and paused.
          expect(tween.cancelled).toBe(how === 'allowed to finish')
          adapter.pause(tween)
          render(tween, 0.015)
          expect(target.x).toBeCloseTo(50, 3)
          expect(tween.cancelled).toBe(false)
          render(tween, 0)
          expect(target.x).toBeCloseTo(0, 3)
        },
      )
    })

    test('isInfinite is about the animation itself, not its children', () => {
      const tween = (loop: number | boolean) =>
        animate({x: 0}, {x: 1, duration: 1 * sec, loop, autoplay: false})
      const timer = (loop: number | boolean) =>
        createTimer({duration: 1 * sec, loop, autoplay: false})
      const timeline = (loop: number | boolean) =>
        createTimeline({autoplay: false, loop}).add(
          {x: 0},
          {x: 1, duration: 1 * sec, loop: true},
          0,
        )
      for (const make of [tween, timer, timeline]) {
        expect(adapter.isInfinite(make(true))).toBe(true)
        expect(adapter.isInfinite(make(2))).toBe(false)
        expect(adapter.isInfinite(make(false))).toBe(false)
      }
      const outer = createTimeline({autoplay: false}).sync(timeline(true), 0)
      expect(adapter.isInfinite(outer)).toBe(false)
      expect(
        adapter.isInfinite(adapter.readChildren(outer)[0]!.animation),
      ).toBe(true)
    })

    describe('infinite children', () => {
      const infiniteChild = () => {
        const a = {x: 0}
        const b = {y: 0}
        const tl = createTimeline({autoplay: false, defaults: {ease: 'linear'}})
          .add(a, {x: 100, duration: 1 * sec}, 0)
          .add(b, {y: 100, duration: 0.5 * sec, loop: true}, 0.5 * sec)
        return {a, b, tl}
      }

      test('a timeline reports its furthest child end, an infinite child as one cycle', () => {
        const {tl} = infiniteChild()
        expect(adapter.readDuration(tl)).toBeCloseTo(1, 5)
        expect(adapter.readChildren(tl)[1]).toMatchObject({
          localDuration: expect.closeTo(0.5, 5),
        })
      })

      test('own loops multiply it, and an infinite own loop is one cycle', () => {
        const target = {y: 0}
        const make = (loop: number | boolean) =>
          createTimeline({autoplay: false, loop})
            .add(target, {y: 100, duration: 0.5 * sec, loop: true}, 0)
            .add({x: 0}, {x: 1, duration: 1 * sec}, 0)
        expect(adapter.readDuration(make(1))).toBeCloseTo(2, 5)
        expect(adapter.readDuration(make(true))).toBeCloseTo(1, 5)
      })

      test('nested timelines with an infinite child are finite too', () => {
        const inner = createTimeline({autoplay: false}).add(
          {y: 0},
          {y: 1, duration: 0.5 * sec, loop: true},
          0,
        )
        const outer = createTimeline({autoplay: false}).sync(inner, 1 * sec)
        expect(adapter.readDuration(outer)).toBeCloseTo(1.5, 5)
        expect(adapter.readChildren(outer)[0]).toMatchObject({
          localDuration: expect.closeTo(0.5, 5),
        })
      })

      test('seeks to the end without wrapping the infinite child', () => {
        const {b, tl} = infiniteChild()
        render(tl, adapter.readDuration(tl))
        expect(b.y).toBeGreaterThan(99.9)
        render(tl, 0.75)
        expect(b.y).toBeCloseTo(50, 3)
      })

      test('resizing an infinite child scales its cycle', () => {
        const {b, tl} = infiniteChild()
        const byId = new Map(
          adapter.readChildren(tl).map((c) => [c.childId, c.animation]),
        )
        expect(
          adapter.writeChildTimings(
            tl,
            [{childId: 'child_1', localStart: 0.5, localDuration: 1}],
            byId,
          ),
        ).toBe(true)
        const child = adapter.readChildren(tl)[1]!
        expect(child.localDuration).toBeCloseTo(1, 5)
        expect(child.localStart).toBeCloseTo(0.5, 5)
        expect(adapter.readDuration(tl)).toBeCloseTo(1.5, 5)
        render(tl, 1)
        expect(b.y).toBeCloseTo(50, 3)
        render(tl, 1.5)
        expect(b.y).toBeGreaterThan(99.9)
      })
    })

    describe('describe()', () => {
      test('shows one row per property, keyframes joined', () => {
        const target = {x: 0, y: 5}
        const tween = animate(target, {
          x: [{to: 100}, {to: 200}],
          y: [5, 50],
          duration: 1 * sec,
          delay: 0.25 * sec,
          loop: 2,
          alternate: true,
          autoplay: false,
        })
        const rows = Object.fromEntries(
          adapter.describe(tween).map((r) => [r.key, r.displayValue]),
        )
        expect(rows.x).toBe('0 → 100 → 200')
        expect(rows.y).toBe('5 → 50')
        expect(rows.duration).toBe('3s')
        expect(rows.delay).toBe('0.25s')
        expect(rows.loop).toBe('2')
        expect(rows.alternate).toBe('true')
        expect(rows.speed).toBeUndefined()
      })

      test('reports "varies by target" and units', () => {
        const a = {w: '10px'}
        const b = {w: '20px'}
        const tween = animate([a, b], {w: '50px', autoplay: false})
        expect(adapter.describe(tween)).toContainEqual({
          key: 'w',
          displayValue: 'varies by target',
        })
        const same = animate({w: '10px'}, {w: '50px', autoplay: false})
        expect(adapter.describe(same)).toContainEqual({
          key: 'w',
          displayValue: '10px → 50px',
        })
      })

      test('cuts long values short, such as a morphed path', () => {
        const path = (n: number) => `M${`${n} ${n} L`.repeat(100)}${n} ${n}`
        const tween = animate({d: path(1)}, {d: path(2), autoplay: false})
        const row = adapter.describe(tween).find((r) => r.key === 'd')!
        expect(row.displayValue).toMatch(/^M1 1 L.*… → M2 2 L.*…$/)
        expect(row.displayValue.length).toBeLessThan(130)
      })

      test('describes colours', () => {
        const tween = animate({c: '#ff0000'}, {c: '#00ff00', autoplay: false})
        expect(adapter.describe(tween)).toContainEqual({
          key: 'c',
          displayValue: 'rgb(255, 0, 0) → rgb(0, 255, 0)',
        })
      })

      test('describes a timeline by duration, loop and labels', () => {
        const target = {x: 0}
        const tl = createTimeline({autoplay: false, loop: 1})
          .label('intro', 0)
          .add(target, {x: 100, duration: 1 * sec}, 0)
        const rows = Object.fromEntries(
          adapter.describe(tl).map((r) => [r.key, r.displayValue]),
        )
        expect(rows.duration).toBe('2s')
        expect(rows.loop).toBe('1')
        expect(rows.labels).toBe('intro 0s')
      })
    })

    describe('timelines', () => {
      const build = () => {
        const a = {x: 0}
        const b = {y: 0, z: 0}
        const tl = createTimeline({autoplay: false, defaults: {ease: 'linear'}})
          .add(a, {x: 100, duration: 1 * sec, id: 'first'}, 0)
          .call(() => {}, 0.2 * sec)
          .add(b, {y: 50, duration: 0.5 * sec, delay: 0.25 * sec}, 1 * sec)
          .set(b, {z: 1}, 0.3 * sec)
        return {a, b, tl}
      }

      test('reads kind, duration, targets and children', () => {
        const {a, b, tl} = build()
        expect(adapter.kindOf(tl)).toBe('timeline')
        expect(adapter.readDuration(tl)).toBeCloseTo(1.75, 6)
        expect(adapter.readTargets(tl)).toEqual([a, b])

        const children = adapter.readChildren(tl)
        // The call and the set are not clips, but they still take an index.
        expect(children.map((c) => c.childId)).toEqual(['child_0', 'child_2'])
        expect(children[0]).toMatchObject({label: 'first'})
        expect(children[0]!.localStart).toBeCloseTo(0, 6)
        expect(children[0]!.localDuration).toBeCloseTo(1, 6)
        expect(children[1]).toMatchObject({label: 'Animation 3'})
        expect(children[1]!.localStart).toBeCloseTo(1.25, 6)
        expect(children[1]!.localDuration).toBeCloseTo(0.5, 6)
        expect(adapter.readChildren(tl).map((c) => c.childId)).toEqual(
          children.map((c) => c.childId),
        )
      })

      test('a tween has no children', () => {
        const tween = animate({x: 0}, {x: 1, autoplay: false})
        expect(adapter.readChildren(tween)).toEqual([])
      })

      test('nested timelines are children too', () => {
        const inner = createTimeline({autoplay: false}).add(
          {x: 0},
          {x: 1, duration: 1 * sec},
          0,
        )
        const outer = createTimeline({autoplay: false}).sync(inner, 0.5 * sec)
        const children = adapter.readChildren(outer)
        expect(children).toHaveLength(1)
        expect(children[0]!.childId).toBe('nested_0')
        expect(adapter.kindOf(children[0]!.animation)).toBe('timeline')
        expect(children[0]!.localStart).toBeCloseTo(0.5, 6)
        expect(children[0]!.localDuration).toBeCloseTo(1, 6)
      })

      test('synced timers are children, labelled by their id', () => {
        const timer = createTimer({
          duration: 1 * sec,
          autoplay: false,
          id: 'clock',
        })
        const tl = createTimeline({autoplay: false}).sync(timer, 0.5 * sec)
        const children = adapter.readChildren(tl)
        expect(children).toHaveLength(1)
        expect(children[0]).toMatchObject({label: 'clock'})
        expect(children[0]!.localStart).toBeCloseTo(0.5, 6)
        expect(children[0]!.localDuration).toBeCloseTo(1, 6)
      })

      test('synced animations expose their targets', () => {
        const target = {x: 0}
        const synced = animate(target, {
          x: 100,
          duration: 1 * sec,
          ease: 'linear',
          autoplay: false,
        })
        const tl = createTimeline({autoplay: false}).sync(synced, 0)
        expect(adapter.readTargets(tl)).toEqual([target])
        render(tl, 0.5)
        expect(target.x).toBeCloseTo(50, 3)
      })

      test('seeks through the whole timeline', () => {
        const {a, b, tl} = build()
        render(tl, 0.5)
        expect(a.x).toBeCloseTo(50, 3)
        render(tl, 1.5)
        expect(a.x).toBeCloseTo(100, 3)
        expect(b.y).toBeCloseTo(25, 3)
        render(tl, 0.25)
        expect(a.x).toBeCloseTo(25, 3)
        render(tl, 10)
        expect(b.y).toBeCloseTo(50, 3)
      })

      describe('writeChildTimings', () => {
        const retime = (
          tl: ReturnType<typeof build>['tl'],
          timings: Array<{
            childId: string
            localStart: number
            localDuration: number
          }>,
        ) => {
          const byId = new Map(
            adapter.readChildren(tl).map((c) => [c.childId, c.animation]),
          )
          return adapter.writeChildTimings(tl, timings, byId)
        }

        test('moves and resizes children and the timeline follows', () => {
          const {a, b, tl} = build()
          expect(
            retime(tl, [
              {childId: 'child_0', localStart: 0.5, localDuration: 2},
              {childId: 'child_2', localStart: 3, localDuration: 1},
            ]),
          ).toBe(true)

          const children = adapter.readChildren(tl)
          expect(children[0]!.localStart).toBeCloseTo(0.5, 5)
          expect(children[0]!.localDuration).toBeCloseTo(2, 5)
          expect(children[1]!.localStart).toBeCloseTo(3, 5)
          expect(children[1]!.localDuration).toBeCloseTo(1, 5)
          expect(adapter.readDuration(tl)).toBeCloseTo(4, 5)

          // forwards
          render(tl, 0)
          expect(a.x).toBeCloseTo(0, 3)
          render(tl, 1.5)
          expect(a.x).toBeCloseTo(50, 3)
          render(tl, 3.5)
          expect(a.x).toBeCloseTo(100, 3)
          expect(b.y).toBeCloseTo(25, 3)
          // past the end
          render(tl, 20)
          expect(a.x).toBeCloseTo(100, 3)
          expect(b.y).toBeCloseTo(50, 3)
          // backwards
          render(tl, 1)
          expect(a.x).toBeCloseTo(25, 3)
          render(tl, 0.25)
          expect(a.x).toBeCloseTo(0, 3)
        })

        test('writing the same timings twice changes nothing', () => {
          const {tl} = build()
          const timings = [
            {childId: 'child_0', localStart: 0.5, localDuration: 2},
            {childId: 'child_2', localStart: 3, localDuration: 1},
          ]
          retime(tl, timings)
          const once = adapter
            .readChildren(tl)
            .map((c) => [c.localStart, c.localDuration])
          const duration = adapter.readDuration(tl)
          expect(retime(tl, timings)).toBe(true)
          expect(
            adapter
              .readChildren(tl)
              .map((c) => [c.localStart, c.localDuration]),
          ).toEqual(once)
          expect(adapter.readDuration(tl)).toBe(duration)
        })

        test('writes back what was read', () => {
          const {tl} = build()
          const before = adapter.readChildren(tl)
          const duration = adapter.readDuration(tl)
          retime(
            tl,
            before.map(({childId, localStart, localDuration}) => ({
              childId,
              localStart,
              localDuration,
            })),
          )
          expect(
            adapter
              .readChildren(tl)
              .map((c) => [c.localStart, c.localDuration]),
          ).toEqual(before.map((c) => [c.localStart, c.localDuration]))
          expect(adapter.readDuration(tl)).toBe(duration)
        })

        test('shrinking the last child shrinks the timeline', () => {
          const {tl} = build()
          retime(tl, [{childId: 'child_2', localStart: 1, localDuration: 0.25}])
          expect(adapter.readDuration(tl)).toBeCloseTo(1.25, 5)
          expect(adapter.readChildren(tl)[1]!.localStart).toBeCloseTo(1, 5)
        })

        test('keeps the loops of the timeline', () => {
          const target = {x: 0}
          const tl = createTimeline({autoplay: false, loop: 1}).add(
            target,
            {x: 100, duration: 1 * sec, ease: 'linear'},
            0,
          )
          expect(adapter.readDuration(tl)).toBeCloseTo(2, 6)
          retime(tl, [{childId: 'child_0', localStart: 0, localDuration: 2}])
          expect(adapter.readDuration(tl)).toBeCloseTo(4, 5)
          render(tl, 3)
          expect(target.x).toBeCloseTo(50, 3)
        })

        test('retimes a nested timeline and a synced child', () => {
          const target = {x: 0}
          const inner = createTimeline({autoplay: false}).add(
            target,
            {x: 100, duration: 1 * sec, ease: 'linear'},
            0,
          )
          const outer = createTimeline({autoplay: false}).sync(inner, 0)
          retime(outer, [
            {childId: 'nested_0', localStart: 1, localDuration: 2},
          ])
          render(outer, 2)
          expect(target.x).toBeCloseTo(50, 3)
          expect(adapter.readDuration(outer)).toBeCloseTo(3, 5)

          const timer = createTimer({duration: 1 * sec, autoplay: false})
          const tl = createTimeline({autoplay: false}).sync(timer, 0)
          retime(tl, [{childId: 'child_0', localStart: 1, localDuration: 3}])
          expect(adapter.readChildren(tl)[0]).toMatchObject({
            localStart: expect.closeTo(1, 5),
            localDuration: expect.closeTo(3, 5),
          })
          expect(adapter.readDuration(tl)).toBeCloseTo(4, 5)
        })

        test('returns false for what it cannot retime', () => {
          const {tl} = build()
          expect(
            retime(tl, [{childId: 'nope', localStart: 0, localDuration: 1}]),
          ).toBe(false)
          expect(
            adapter.writeChildTimings(
              animate({x: 0}, {x: 1, autoplay: false}),
              [],
              new Map(),
            ),
          ).toBe(false)
        })
      })
    })

    describe('seeking to the same time again', () => {
      test.each([0, 0.5, 1.5, 2.5, 3])(
        'a timeline at %s writes its values back, without callbacks',
        (time) => {
          const target = {v: 0}
          const onUpdate = jest.fn()
          const tl = createTimeline({autoplay: false, onUpdate})
            .add(target, {v: [0, 1], duration: 1 * sec, ease: 'linear'}, 0)
            .add(target, {v: 0.2, duration: 1 * sec, ease: 'linear'}, 2 * sec)
          adapter.seek(tl, 3, {callbacks: true})
          adapter.seek(tl, time, {callbacks: true})
          const right = target.v
          onUpdate.mockClear()

          target.v = 99
          adapter.seek(tl, time, {callbacks: true})
          expect(target.v).toBeCloseTo(right, 5)
          expect(onUpdate).not.toHaveBeenCalled()
        },
      )

      test('an animation that has not played yet writes its start', () => {
        const target = {v: 0}
        const tween = animate(target, {
          v: [10, 20],
          duration: 1 * sec,
          autoplay: false,
        })
        target.v = 99
        render(tween, 0)
        expect(target.v).toBeCloseTo(10, 5)
      })
    })

    describe('start values (documented behaviour)', () => {
      test('a second clip on the same property starts from the creation-time value', () => {
        const target = {x: 0}
        animate(target, {
          x: 100,
          duration: 1 * sec,
          ease: 'linear',
          autoplay: false,
          composition: 'none',
        })
        const second = animate(target, {
          x: 300,
          duration: 1 * sec,
          ease: 'linear',
          autoplay: false,
          composition: 'none',
        })
        render(second, 0)
        // Not 100: the value was read when `second` was created.
        expect(target.x).toBeCloseTo(0, 3)
      })

      test('explicit from values chain clips', () => {
        const target = {x: 0}
        animate(target, {
          x: 100,
          duration: 1 * sec,
          ease: 'linear',
          autoplay: false,
          composition: 'none',
        })
        const second = animate(target, {
          x: [100, 300],
          duration: 1 * sec,
          ease: 'linear',
          autoplay: false,
          composition: 'none',
        })
        render(second, 0)
        expect(target.x).toBeCloseTo(100, 3)
        render(second, 0.5)
        expect(target.x).toBeCloseTo(200, 3)
      })
    })
  })
})

describe('WAAPI animations', () => {
  const adapter = createAnimeAdapter(animeV5.engine)
  const waapiLike = (over: Record<string, unknown> = {}) => ({
    targets: [{}],
    animations: [],
    duration: 1500,
    paused: false,
    persist: false,
    pause: jest.fn(),
    seek: jest.fn(),
    ...over,
  })

  test('are tweens with a duration in seconds', () => {
    const animation = waapiLike()
    expect(adapter.kindOf(animation)).toBe('tween')
    expect(adapter.readDuration(animation)).toBeCloseTo(1.5, 6)
    expect(adapter.readTargets(animation)).toHaveLength(1)
    expect(adapter.readChildren(animation)).toEqual([])
  })

  test('isInfinite follows the length of the native animations', () => {
    expect(adapter.isInfinite(waapiLike())).toBe(false)
    expect(adapter.isInfinite(waapiLike({duration: Infinity}))).toBe(true)
  })

  test('seek pauses a playing animation, then seeks in ms', () => {
    const animation = waapiLike()
    adapter.seek(animation, 0.5, {callbacks: false})
    expect(animation.pause).toHaveBeenCalled()
    expect(animation.seek).toHaveBeenCalledWith(500, true)
  })

  test('seeking the end of an infinite animation stops short of the wrap', () => {
    const animation = waapiLike({
      animations: [
        {effect: {getTiming: () => ({duration: 800, direction: 'normal'})}},
      ],
      duration: Infinity,
    })
    adapter.seek(animation, 0.8, {callbacks: false})
    const [ms] = animation.seek.mock.calls[0] as [number]
    expect(ms).toBeLessThan(800)
    expect(ms).toBeGreaterThan(799.9)
  })

  test('an infinite animation reports one cycle, there and back when it alternates', () => {
    const effect = (direction: string) => ({
      animations: [{effect: {getTiming: () => ({duration: 800, direction})}}],
      duration: Infinity,
    })
    expect(adapter.readDuration(waapiLike(effect('normal')))).toBeCloseTo(
      0.8,
      6,
    )
    expect(adapter.readDuration(waapiLike(effect('alternate')))).toBeCloseTo(
      1.6,
      6,
    )
  })
})

describe('Anime.js v4: separate animations on one property', () => {
  const {animate, engine} = animeV4 as unknown as Anime
  const adapter = createAnimeAdapter(engine)

  beforeEach(() => {
    engine.useDefaultMainLoop = false
  })
  afterEach(() => {
    engine.useDefaultMainLoop = true
  })

  const pair = (composition?: 'none') => {
    const target = {x: 0}
    const options = {
      duration: 1000,
      ease: 'linear',
      autoplay: false,
      ...(composition ? {composition} : {}),
    }
    const first = animate(target, {x: [0, 100], ...options})
    animate(target, {x: [100, 300], ...options})
    return {target, first}
  }

  test('by default the newer animation takes the property', () => {
    const {target, first} = pair()
    adapter.seek(first, 0.5, {callbacks: false})
    expect(target.x).not.toBeCloseTo(50, 1)
  })

  test("composition: 'none' keeps both animations working", () => {
    const {target, first} = pair('none')
    adapter.seek(first, 0.5, {callbacks: false})
    expect(target.x).toBeCloseTo(50, 3)
  })
})

describe('Anime.js v5: separate animations on one property', () => {
  const {animate, createTimeline, engine} = animeV5
  const adapter = createAnimeAdapter(engine)

  beforeEach(() => {
    engine.useDefaultMainLoop = false
  })
  afterEach(() => {
    engine.useDefaultMainLoop = true
  })

  test('seeking the older animation hands the property back', () => {
    const target = {x: 0}
    const options = {
      duration: 1000,
      ease: 'linear',
      autoplay: false,
    } as const
    const first = animate(target, {x: [0, 100], ...options})
    animate(target, {x: [100, 300], ...options})
    adapter.seek(first, 0.5, {callbacks: false})
    expect(target.x).toBeCloseTo(50, 3)
  })

  test('two animations that share one of their properties both keep it', () => {
    const target = {x: 0, y: 0, z: 0}
    const options = {
      duration: 1000,
      ease: 'linear',
      autoplay: false,
    } as const
    const first = animate(target, {x: [0, 100], y: [0, 10], ...options})
    const second = animate(target, {x: [100, 300], z: [0, 10], ...options})
    for (let round = 0; round < 2; round++) {
      adapter.seek(first, 0.5, {callbacks: false})
      expect(target.x).toBeCloseTo(50, 3)
      adapter.seek(second, 0.5, {callbacks: false})
      expect(target.x).toBeCloseTo(200, 3)
    }
  })

  test.each([false, true])(
    'timelines with steps on one property both keep it (synced: %s)',
    (synced) => {
      const target = {x: 0}
      const pulse = () => {
        const timeline = createTimeline({
          autoplay: false,
          defaults: {ease: 'linear'},
        })
          .add(target, {x: [0, 100], duration: 500}, 0)
          .add(target, {x: [100, 0], duration: 500}, 500)
        return synced
          ? createTimeline({autoplay: false}).sync(timeline, 0)
          : timeline
      }
      const first = pulse()
      const second = pulse()
      for (let round = 0; round < 2; round++) {
        for (const timeline of [first, second]) {
          adapter.seek(timeline, 0.25, {callbacks: false})
          expect(target.x).toBeCloseTo(50, 1)
          adapter.seek(timeline, 0.75, {callbacks: false})
          expect(target.x).toBeCloseTo(50, 1)
          adapter.seek(timeline, 1, {callbacks: false})
          expect(target.x).toBeCloseTo(0, 1)
        }
      }
    },
  )
})
