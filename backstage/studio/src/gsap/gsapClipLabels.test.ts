import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  clearAnimationRegistryForTests,
  getAnimationEntry,
  registerAnimationInRegistry,
} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {gsap} from 'gsap'
import {
  layoutGsapClipLabels,
  readGsapClipLabels,
  readGsapLabelSnapPositionsForChild,
} from './gsapClipLabels'

afterEach(clearAnimationRegistryForTests)

function setup() {
  const o = {a: 0, b: 0}
  const timeline = gsap
    .timeline({paused: true})
    .to(o, {a: 1, duration: 1}, 0)
    .addLabel('free', 1.5)
    .addLabel('b', 2)
    .to(o, {b: 1, duration: 2}, 'b')
  const sheetObject = {
    address: {projectId: 'P', sheetId: 'S', objectKey: 'GSAP / T'},
  } as $IntentionalAny
  registerAnimationInRegistry({
    id: 'GSAP / T',
    label: 'T',
    animation: timeline as $IntentionalAny,
    sheetObject,
  })
  const clip: GsapClipTrack = {
    type: 'GsapClipTrack',
    gsapAnimationId: 'GSAP / T',
    start: 1,
    duration: 8,
    timelineSpan: 4,
    timelineChildren: [
      {childId: 'child_0', label: 'A', localStart: 0, localDuration: 1},
      {childId: 'child_1', label: 'B', localStart: 2, localDuration: 2},
    ],
  }
  return {clip, entry: getAnimationEntry(sheetObject)!}
}

describe('readGsapClipLabels', () => {
  test('places the labels through the length of the clip', () => {
    const {clip, entry} = setup()
    expect(readGsapClipLabels(clip, entry)).toEqual([
      {name: 'free', position: 4},
      {name: 'b', position: 5},
    ])
  })

  test('only in the first cycle of a loop, and not past its end', () => {
    const {clip, entry} = setup()
    const loop = {...clip, cycleDuration: 4}
    expect(readGsapClipLabels(loop, entry).map((l) => l.position)).toEqual([
      2.5, 3,
    ])
    expect(readGsapClipLabels({...loop, duration: 1.8}, entry)).toEqual([
      {name: 'free', position: 2.5},
    ])
  })

  test('nothing when the timeline is not registered', () => {
    expect(readGsapClipLabels(setup().clip, undefined)).toEqual([])
  })
})

test('a child snaps to the labels that stay when it moves', () => {
  const {clip, entry} = setup()
  expect(readGsapLabelSnapPositionsForChild(clip, 'child_0', entry)).toEqual([
    4, 5,
  ])
  expect(readGsapLabelSnapPositionsForChild(clip, 'child_1', entry)).toEqual([
    4,
  ])
})

describe('layoutGsapClipLabels', () => {
  const clip = {start: 1, duration: 4}
  const layout = (labels: Array<[string, number]>, pxPerUnit = 100) =>
    layoutGsapClipLabels(
      labels.map(([name, position]) => ({name, position})),
      clip,
      (units) => units * pxPerUnit,
      60,
    )

  test('names a label only when nothing is in the way', () => {
    expect(
      layout([
        ['under the name', 1.5],
        ['tight', 2],
        ['roomy', 2.25],
      ]),
    ).toEqual([
      {names: ['under the name'], left: 50, isNamed: false},
      {names: ['tight'], left: 100, isNamed: false},
      {names: ['roomy'], left: 125, isNamed: true},
    ])
  })

  test('labels at the same time share a mark, which stays inside the bar', () => {
    expect(
      layout([
        ['a', 1],
        ['b', 1],
        ['end', 5],
      ]),
    ).toEqual([
      {names: ['a', 'b'], left: 5, isNamed: false},
      {names: ['end'], left: 395, isNamed: false},
    ])
  })
})
