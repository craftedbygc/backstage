/*
 * @jest-environment jsdom
 */
import {gsap} from 'gsap'
import {gsapAdapter} from '@unseenco/backstage-shared/animationLibraries/gsapAdapter'
import {
  describeTargets,
  introspectGsapAnimationDetails,
  readGsapTweenVars,
  readGsapObjectPreviewEntries,
} from './introspectGsapTweenDetails'

describe('introspectGsapTweenDetails', () => {
  test('describeTargets maps elements and objects', () => {
    const el = document.createElement('div')
    el.id = 'box'
    const targets = describeTargets([el, {x: 1, vars: {id: 'proxy'}}])
    expect(targets).toHaveLength(2)
    expect(targets[0]).toMatchObject({
      kind: 'element',
      label: '#box',
    })
    expect(targets[1]).toMatchObject({
      kind: 'object',
      label: 'proxy',
    })
  })

  test('readGsapTweenVars skips callbacks and scrollTrigger', () => {
    const tween = {
      vars: {
        duration: 1,
        ease: 'power2.out',
        scrollTrigger: {},
        onComplete: () => {},
      },
    }
    expect(readGsapTweenVars(tween)).toEqual([
      {key: 'duration', displayValue: '1'},
      {key: 'ease', displayValue: 'power2.out'},
    ])
  })

  test('introspectGsapAnimationDetails expands timeline children', () => {
    const child = {
      vars: {id: 'child-a', duration: 0.5},
      targets: () => [],
      startTime: () => 0,
      duration: () => 0.5,
    }
    const timeline = {
      getChildren: () => [child],
      duration: () => 1,
    }
    const details = introspectGsapAnimationDetails(gsapAdapter, timeline)
    expect(details.kind).toBe('timeline')
    expect(details.blocks).toHaveLength(1)
    expect(details.blocks[0]?.name).toBe('child-a')
    expect(details.blocks[0]?.vars).toEqual([
      {key: 'duration', displayValue: '0.5'},
      {key: 'id', displayValue: 'child-a'},
    ])
  })

  test('children of nested timelines follow their timeline', () => {
    const o = {x: 0, y: 0}
    const inner = gsap.timeline({id: 'Inner'}).to(o, {x: 1, duration: 2})
    const intro = gsap.timeline({id: 'Intro'}).to(o, {y: 1}).add(inner)
    const timeline = gsap.timeline({paused: true}).add(intro).to(o, {x: 5})
    const {blocks} = introspectGsapAnimationDetails(gsapAdapter, timeline)
    expect(blocks.map((b) => b.name)).toEqual([
      'Intro',
      'Intro / Tween 1',
      'Intro / Inner',
      'Intro / Inner / Tween 1',
      'Tween 1',
    ])
    expect(blocks[3]!.targets).toHaveLength(1)
    expect(blocks[3]!.vars).toContainEqual({key: 'duration', displayValue: '2'})
  })

  test('says how many children of a nested timeline are left out', () => {
    const many = gsap.timeline({id: 'Many'})
    for (let i = 0; i < 100; i++) many.to({x: 0}, {x: 1})
    const {blocks} = introspectGsapAnimationDetails(
      gsapAdapter,
      gsap.timeline({paused: true}).add(many),
    )
    expect(blocks).toHaveLength(61)
    expect(blocks[0]!.vars).toContainEqual({
      key: 'children',
      displayValue: '100 (first 60 shown)',
    })

    let deep = gsap.timeline({id: 'L6'}).to({x: 0}, {x: 1})
    for (let i = 5; i > 0; i--) deep = gsap.timeline({id: `L${i}`}).add(deep)
    const levels = introspectGsapAnimationDetails(
      gsapAdapter,
      gsap.timeline({paused: true}).add(deep),
    ).blocks
    expect(levels.map((b) => b.name.split(' / ').pop())).toEqual([
      'L1',
      'L2',
      'L3',
      'L4',
    ])
    expect(levels[3]!.vars).toContainEqual({key: 'children', displayValue: '1'})
  })

  test('readGsapObjectPreviewEntries lists top-level keys', () => {
    expect(readGsapObjectPreviewEntries({a: 1, b: 'two'})).toEqual([
      {key: 'a', displayValue: '1'},
      {key: 'b', displayValue: 'two'},
    ])
  })

  test('readGsapObjectPreviewEntries skips _gsap', () => {
    expect(readGsapObjectPreviewEntries({_gsap: {x: 1}, value: 0})).toEqual([
      {key: 'value', displayValue: '0'},
    ])
  })
})
