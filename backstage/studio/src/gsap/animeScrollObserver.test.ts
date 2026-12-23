/*
 * @jest-environment jsdom
 */
import {
  clearScrollTriggerRegistryForTests,
  isRegisteredScrollTriggerSheetObject,
  registerScrollTriggerInRegistry,
  sheetAddressKey,
} from '@unseenco/backstage-shared/gsap/scrollTriggerRegistry'
import {libraryForSheetObjectKey} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'
import {gsapKindBadgeForSheetObject} from './GsapKindBadge'

const address = {
  projectId: 'p' as const,
  sheetId: 's' as const,
  sheetInstanceId: 'default' as const,
  objectKey: 'Anime.js / ScrollObservers / Hero',
}

describe('Anime.js scroll observers in the page-mode sequencer', () => {
  afterEach(() => clearScrollTriggerRegistryForTests())

  test('a registered observer counts as sequencer content and gets the scroll badge', () => {
    const sheetObject = {address} as never
    expect(isRegisteredScrollTriggerSheetObject(sheetObject)).toBe(false)

    registerScrollTriggerInRegistry(sheetAddressKey(address as never), {
      id: 'hero',
      label: 'Hero',
      // An observer with no linked animation is a plain bar.
      scrollTrigger: {start: 100, end: 400, vars: {}},
      scrollObserver: true,
      sheetObject,
      layout: {start: 10, duration: 20},
      kind: 'tween',
      animationSpanSeconds: 0.01,
      timelineChildren: [],
    })

    expect(isRegisteredScrollTriggerSheetObject(sheetObject)).toBe(true)
    expect(libraryForSheetObjectKey(address.objectKey)).toBe('animejs')
    expect(gsapKindBadgeForSheetObject(sheetObject)).toBe('ST')
  })
})
