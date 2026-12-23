import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  clearAnimationRegistryForTests,
  getAnimationEntry,
  registerAnimationInRegistry,
} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {gsap} from 'gsap'
import {
  createGsapPartPlacement,
  gsapPartBars,
  readGsapHostParts,
} from './gsapClipParts'
import type {GsapPartsHost} from './gsapClipParts'

afterEach(clearAnimationRegistryForTests)

const sheetObject = {
  address: {projectId: 'P', sheetId: 'S', objectKey: 'GSAP / T'},
} as $IntentionalAny

function register(animation: unknown) {
  registerAnimationInRegistry({
    id: 'GSAP / T',
    label: 'T',
    animation: animation as $IntentionalAny,
    sheetObject,
  })
  return getAnimationEntry(sheetObject)!
}

const clipOf = (over: Partial<GsapClipTrack>): GsapClipTrack => ({
  type: 'GsapClipTrack',
  gsapAnimationId: 'GSAP / T',
  start: 0,
  duration: 1,
  ...over,
})

/** `[start, end]` of each bar, per part. */
function read(host: GsapPartsHost, entry: ReturnType<typeof register>) {
  const toSequence = createGsapPartPlacement(host, entry)
  return readGsapHostParts(host, entry).map((part) =>
    gsapPartBars(part, host.clip, toSequence).map(({start, duration}) =>
      [start, start + duration].map((n) => Math.round(n * 1000) / 1000),
    ),
  )
}

const targets = () => [{x: 0}, {x: 0}]
/** Two targets of 1s each, the second 1s later: 2s in all. */
const staggered = () => ({x: 1, duration: 1, stagger: 1, paused: true})

test('nothing when the animation is not registered', () => {
  expect(readGsapHostParts({clip: clipOf({})}, undefined)).toEqual([])
})

describe('parts of a tween clip', () => {
  test('follow the start and the length of the clip', () => {
    const entry = register(gsap.to(targets(), staggered()))
    expect(read({clip: clipOf({start: 1, duration: 4})}, entry)).toEqual([
      [[1, 3]],
      [[3, 5]],
    ])
  })

  test('follow its easing', () => {
    const entry = register(gsap.to(targets(), staggered()))
    const [[first], [second]] = read(
      {clip: clipOf({duration: 2, ease: [0.42, 0, 1, 1]})},
      entry,
    )
    expect(first[1]).toBeCloseTo(1.31, 2)
    expect(second).toEqual([first[1], 2])
  })

  test('are in the first cycle of a loop, up to the end of the clip', () => {
    const entry = register(gsap.to(targets(), {...staggered(), repeat: -1}))
    const loop = (duration: number) =>
      read({clip: clipOf({duration, cycleDuration: 4})}, entry)
    const cycle = loop(4)
    expect(cycle[0][0]).toEqual([0, 2])
    expect(loop(10)).toEqual(cycle)
    const short = loop(3)
    expect(short[0]).toEqual([[0, 2]])
    expect(short[1]).toEqual([[2, 3]])
    expect(loop(1)[1]).toEqual([])
  })
})

describe('parts of a tween in a timeline', () => {
  test('follow the timing of the child and of the clip', () => {
    const entry = register(
      gsap.timeline({paused: true}).to(targets(), staggered(), 0),
    )
    const child = {
      childId: 'child_0',
      label: 'A',
      localStart: 1,
      localDuration: 4,
    }
    const clip = clipOf({
      start: 2,
      duration: 10,
      timelineSpan: 5,
      timelineChildren: [child],
    })
    // The child is twice as long as in its code, and so is the clip.
    expect(read({clip, child}, entry)).toEqual([[[4, 8]], [[8, 12]]])
  })

  test('a child with its own repeat is scaled by one cycle', () => {
    const tween = {
      keyframes: [
        {x: 1, duration: 0.5},
        {x: 0, duration: 0.5},
      ],
      repeat: 1,
    }
    const entry = register(
      gsap.timeline({paused: true}).to({x: 0}, tween as $IntentionalAny, 0),
    )
    const child = {
      childId: 'child_0',
      label: 'A',
      localStart: 0,
      localDuration: 1,
    }
    const clip = clipOf({
      duration: 2,
      timelineSpan: 2,
      timelineChildren: [child],
    })
    const [bars] = read({clip, child}, entry)
    expect(bars.slice(0, 2)).toEqual([
      [0, 0.5],
      [0.5, 1],
    ])
  })
})
