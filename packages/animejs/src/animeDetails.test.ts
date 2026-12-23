/*
 * @jest-environment jsdom
 */
import * as animeV5 from 'animejs'
import * as animeV4 from 'animejs-v4'
import {introspectGsapAnimationDetails} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import {createAnimeAdapter} from './animeAdapter'

type Anime = typeof animeV5

/** What browsers make of `element.animate()`, which jsdom lacks: evenly spread keyframes. */
function fakeAnimate(
  this: Element,
  keyframes: Record<string, string | string[]>,
  timing: KeyframeAnimationOptions,
) {
  const frames = Object.entries(keyframes).flatMap(([property, value]) => {
    const values = Array.isArray(value) ? value : [value]
    return values.map((v, i) => ({
      offset: null,
      computedOffset: values.length === 1 ? 1 : i / (values.length - 1),
      easing: 'linear',
      composite: 'auto',
      [property]: v,
    }))
  })
  return {
    currentTime: 0,
    playbackRate: 1,
    pause() {},
    play() {},
    cancel() {},
    commitStyles() {},
    effect: {
      target: this,
      getKeyframes: () => frames,
      getTiming: () => ({...timing}),
    },
  }
}

const versions: Array<[string, Anime]> = [
  ['v5', animeV5],
  ['v4', animeV4 as unknown as Anime],
]

describe.each(versions)('Anime.js %s', (_name, anime) => {
  const {animate, createTimeline, createTimer, engine, stagger, waapi} = anime
  const adapter = createAnimeAdapter(engine, anime.eases)

  let boxes: HTMLElement[]
  beforeAll(() => {
    Object.assign(globalThis, {CSS: {registerProperty: () => {}}})
    Object.assign(Element.prototype, {animate: fakeAnimate})
  })
  beforeEach(() => {
    engine.useDefaultMainLoop = false
    document.body.innerHTML = '<i class="box"></i><i class="box"></i>'
    boxes = Array.from(document.body.children) as HTMLElement[]
  })
  afterEach(() => {
    engine.timeUnit = 'ms'
    engine.useDefaultMainLoop = true
  })

  const rowsOf = (animation: unknown) =>
    Object.fromEntries(
      adapter.describe(animation).map((r) => [r.key, r.displayValue]),
    )

  const showParts = (animation: unknown) =>
    adapter
      .readParts(animation)
      .map(
        (p) =>
          `${p.label}: ` +
          p.segments.map((s) => `${s.start}+${s.duration}`).join(' '),
      )

  describe('easing', () => {
    const easeOf = (params: Record<string, unknown>) =>
      rowsOf(animate({x: 0, y: 0}, {x: 1, autoplay: false, ...params})).ease

    test('the default ease', () => {
      expect(easeOf({})).toBe('out(2)')
    })

    test.each([
      'linear',
      'in(1.5)',
      'inOut(3)',
      'outIn(4)',
      'outQuad',
      'inOutSine',
      'outCirc',
      'inExpo',
      'outInBounce',
      'outBack',
      'inOutBack(3)',
      'outElastic',
      'inElastic(1.5, 0.6)',
    ])('%s', (ease) => {
      expect(easeOf({ease})).toBe(ease)
    })

    test('eases that are functions', () => {
      expect(easeOf({ease: anime.eases.out(3)})).toBe('out(3)')
      expect(easeOf({ease: anime.steps(4)})).toBe('steps(4)')
      expect(easeOf({ease: anime.steps(4, true)})).toBe('steps(4, true)')
      expect(easeOf({ease: anime.cubicBezier(0.1, 0.7, 0.3, 1)})).toBe('custom')
    })

    test('a spring, without running its onComplete', () => {
      const onComplete = jest.fn()
      expect(easeOf({ease: anime.spring({bounce: 0.3, onComplete})})).toBe(
        'spring',
      )
      expect(onComplete).not.toHaveBeenCalled()
    })

    test('says "varies" when properties differ', () => {
      expect(easeOf({y: {to: 1, ease: 'inQuad'}})).toBe('varies')
    })

    test('a playback ease, also of a timeline', () => {
      const timeline = createTimeline({
        autoplay: false,
        playbackEase: 'inOutQuad',
      }).add({x: 0}, {x: 1})
      expect(rowsOf(timeline).playbackEase).toBe('inOutQuad')
      expect(rowsOf(timeline).ease).toBeUndefined()
      expect(rowsOf(createTimer({autoplay: false})).ease).toBeUndefined()
    })
  })

  describe('waapi.animate()', () => {
    test('describes properties, easing, delay and loop', () => {
      const animation = waapi.animate(boxes[0]!, {
        opacity: 0.5,
        translateX: [0, 100, 50],
        width: {from: 10, to: 20},
        duration: 1000,
        delay: 250,
        loop: 2,
        alternate: true,
        ease: 'outQuad',
        autoplay: false,
      })
      expect(rowsOf(animation)).toEqual({
        opacity: '→ 0.5',
        translateX: '0px → 100px → 50px',
        width: '10px → 20px',
        duration: '3s',
        delay: '0.25s',
        ease: 'out(2)',
        loop: '2',
        alternate: 'true',
      })
      expect(adapter.readDuration(animation)).toBeCloseTo(3.25, 6)
    })

    test('names eases, and shows CSS easings as they are', () => {
      const easeOf = (ease: unknown, over = {}) =>
        rowsOf(
          waapi.animate(boxes[0]!, {
            opacity: 1,
            ease: ease as 'linear',
            autoplay: false,
            ...over,
          }),
        ).ease
      expect(easeOf('linear')).toBe('linear')
      expect(easeOf('inOutSine')).toBe('inOutSine')
      expect(easeOf('outBack(2)')).toBe('outBack(2)')
      expect(easeOf('ease-in-out')).toBe('ease-in-out')
      expect(easeOf('cubic-bezier(0.1, 0.7, 0.3, 1)')).toBe(
        'cubic-bezier(0.1, 0.7, 0.3, 1)',
      )
      expect(easeOf(anime.spring({bounce: 0.5}))).toBe('custom')
      expect(easeOf('linear', {width: {to: 5, ease: 'inQuad'}})).toBe('varies')
    })

    test.each(['ms', 's'] as const)('durations are right in %s', (unit) => {
      engine.timeUnit = unit
      const sec = unit === 's' ? 1 : 1000
      const make = (loop: boolean) =>
        waapi.animate(boxes[0]!, {
          opacity: 1,
          duration: 1 * sec,
          delay: 0.5 * sec,
          loop,
          autoplay: false,
        })
      expect(adapter.readDuration(make(false))).toBeCloseTo(1.5, 6)
      expect(adapter.readDuration(make(true))).toBeCloseTo(1.5, 6)
      expect(adapter.isInfinite(make(false))).toBe(false)
      expect(adapter.isInfinite(make(true))).toBe(true)
      expect(rowsOf(make(true))).toMatchObject({
        duration: '1s',
        delay: '0.5s',
        loop: 'infinite',
      })
    })

    test('has parts for staggers and keyframes', () => {
      const options = {duration: 1000, ease: 'linear', autoplay: false} as const
      const together = {opacity: 1, delay: 500, ...options}
      expect(showParts(waapi.animate(boxes, together))).toEqual([])
      const staggered = {opacity: 1, delay: stagger(200), ...options}
      expect(showParts(waapi.animate(boxes, staggered))).toEqual([
        'i.box 1: 0+1',
        'i.box 2: 0.2+1',
      ])
      expect(showParts(waapi.animate(boxes, {...staggered, loop: 1}))).toEqual([
        'i.box 1: 0+2',
        'i.box 2: 0.2+2',
      ])
      const keyframes = {opacity: [0, 1, 0], width: 5, ...options}
      expect(showParts(waapi.animate(boxes, keyframes))).toEqual([
        'opacity: 0+0.5 0.5+0.5',
        'width: 0+1',
      ])
    })

    test('the easing decides when a keyframe is reached', () => {
      const [part] = adapter.readParts(
        waapi.animate(boxes[0]!, {
          opacity: [0, 1, 0],
          duration: 1000,
          ease: 'inQuad',
          autoplay: false,
        }),
      )
      expect(part!.segments[1]!.start).toBeCloseTo(Math.SQRT1_2, 3)
    })
  })

  test('children of a synced timeline follow it in the details', () => {
    const inner = createTimeline({id: 'Intro', autoplay: false})
      .add(boxes[0]!, {opacity: [0, 1], duration: 500, id: 'fade'})
      .add(boxes[1]!, {opacity: [0, 1], duration: 500})
    const outer = createTimeline({autoplay: false})
      .sync(inner, 0)
      .add(boxes[0]!, {width: [0, 5], id: 'grow'})
    const {blocks} = introspectGsapAnimationDetails(adapter, outer)
    expect(blocks.map((b) => b.name)).toEqual([
      'Intro',
      'Intro / fade',
      'Intro / Animation 2',
      'grow',
    ])
    expect(blocks[1]).toMatchObject({
      targets: [{element: boxes[0]}],
      vars: expect.arrayContaining([{key: 'opacity', displayValue: '0 → 1'}]),
    })
  })

  test('identical elements are numbered in part labels', () => {
    document.body.insertAdjacentHTML('beforeend', '<b id="hero"></b>')
    const tween = animate(Array.from(document.body.children), {
      opacity: [0, 1],
      delay: stagger(100),
      autoplay: false,
    })
    expect(adapter.readParts(tween).map((p) => p.label)).toEqual([
      'i.box 1',
      'i.box 2',
      '#hero',
    ])
  })
})
