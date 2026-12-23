import {gsap} from 'gsap'
import {gsapAdapter} from '@unseenco/backstage-shared/animationLibraries/gsapAdapter'
import {
  isGsapTimeline,
  readGsapTimelineChildren,
} from './introspectGsapTimelineChildren'

describe('readGsapTimelineChildren', () => {
  test('isGsapTimeline detects children', () => {
    const timeline = {
      getChildren: () => [{startTime: () => 0, duration: () => 1}],
      duration: () => 2,
    }
    expect(isGsapTimeline(timeline)).toBe(true)
    expect(readGsapTimelineChildren(timeline)).toEqual([
      expect.objectContaining({
        childId: 'child_0',
        localStart: 0,
        localDuration: 1,
      }),
    ])
  })

  test('single tween is not a timeline', () => {
    const tween = {duration: () => 1}
    expect(isGsapTimeline(tween)).toBe(false)
  })

  test('ids: tweens keep child_n, nested timelines get nested_n', () => {
    const target = {x: 0, y: 0}
    const nestedA = gsap.timeline().to(target, {y: 1, duration: 1})
    const nestedB = gsap.timeline().to(target, {y: 2, duration: 1})
    const timeline = gsap.timeline({paused: true})
    timeline
      .add(nestedA, 3)
      .to(target, {x: 1, duration: 1}, 0)
      .add(nestedB, 1)
      .to(target, {x: 2, duration: 1}, 2)

    expect(
      readGsapTimelineChildren(timeline).map(
        (c) => `${c.childId}@${c.localStart}`,
      ),
    ).toEqual(['child_0@0', 'nested_0@1', 'child_1@2', 'nested_1@3'])
  })

  test('a timeline that only holds timelines is still a timeline', () => {
    const nested = gsap.timeline().to({a: 0}, {a: 1, duration: 1})
    const outer = gsap.timeline({paused: true}).add(nested)
    expect(gsapAdapter.kindOf(outer)).toBe('timeline')
    expect(gsapAdapter.readChildren(outer)).toHaveLength(1)
  })
})
