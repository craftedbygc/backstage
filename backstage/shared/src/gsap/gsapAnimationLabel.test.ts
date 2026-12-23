import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {gsap} from 'gsap'
import {
  clearAnimationRegistryForTests,
  getAnimationEntry,
  registerAnimationInRegistry,
} from './gsapAnimationRegistry'
import {
  readGsapAnimationVarsId,
  resolveGsapAnimationRegistrationLabel,
  resolveGsapTimelineChildSequencerLabel,
} from './gsapAnimationLabel'

describe('gsapAnimationLabel', () => {
  test('readGsapAnimationVarsId reads tween vars.id', () => {
    expect(readGsapAnimationVarsId({vars: {id: 'hero-move'}})).toBe('hero-move')
    expect(readGsapAnimationVarsId({vars: {}})).toBeUndefined()
  })

  test('resolveGsapAnimationRegistrationLabel prefers explicit label', () => {
    expect(
      resolveGsapAnimationRegistrationLabel(
        {vars: {id: 'from-vars'}},
        'Explicit',
      ),
    ).toBe('Explicit')
  })

  test('resolveGsapAnimationRegistrationLabel falls back to vars.id', () => {
    expect(
      resolveGsapAnimationRegistrationLabel(
        {vars: {id: 'from-vars'}},
        undefined,
      ),
    ).toBe('from-vars')
  })

  test('resolveGsapTimelineChildSequencerLabel keeps the names of children that swap places', () => {
    const o = {a: 0, b: 0}
    const timeline = gsap
      .timeline({paused: true})
      .to(o, {a: 1, id: 'move-x'}, 0)
      .to(o, {b: 1, id: 'spin'}, 1)
    const sheetObject = {
      address: {projectId: 'P', sheetId: 'S', objectKey: 'GSAP / T'},
    } as $IntentionalAny
    registerAnimationInRegistry({
      id: 'GSAP / T',
      label: 'T',
      animation: timeline,
      sheetObject,
    })
    const entry = getAnimationEntry(sheetObject)
    const label = (childId: string) =>
      resolveGsapTimelineChildSequencerLabel(entry, {childId, label: 'saved'})
    timeline.getChildren()[0].startTime(4)
    expect(label('child_0')).toBe('move-x')
    expect(label('child_1')).toBe('spin')
    expect(label('child_2')).toBe('saved')
    clearAnimationRegistryForTests()
  })
})
