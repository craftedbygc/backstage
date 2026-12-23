import {buildGsapSheetObjectKey} from './buildGsapSheetObjectKey'
import {
  isGsapScrollTriggerSheetObjectKey,
  isGsapSheetObjectKey,
  libraryForSheetObjectKey,
  setConfiguredAnimationNamespace,
  setConfiguredGsapSheetObjectNamespace,
} from './gsapSheetObjectKey'
import {
  formatOutlineNamespacePathKey,
  parseOutlineNamespacePath,
} from '@unseenco/backstage-shared/utils/outlineNamespaces'

describe('buildGsapSheetObjectKey', () => {
  test('matches sheet.object sanitisation', () => {
    expect(buildGsapSheetObjectKey('GSAP', 'Panel show')).toBe(
      'GSAP / Panel show',
    )
    expect(buildGsapSheetObjectKey('GSAP', 'Panel / nested')).toBe(
      'GSAP / Panel / nested',
    )
  })
})

describe('isGsapSheetObjectKey', () => {
  afterEach(() => {
    setConfiguredGsapSheetObjectNamespace('GSAP')
  })

  test('matches Backstage-sanitised slashed keys', () => {
    expect(isGsapSheetObjectKey('GSAP / Panel show')).toBe(true)
    expect(isGsapSheetObjectKey('GSAP/Panel show')).toBe(true)
  })

  test('rejects unrelated keys', () => {
    expect(isGsapSheetObjectKey('Main / hero')).toBe(false)
  })

  test('respects configured namespace', () => {
    setConfiguredGsapSheetObjectNamespace('Tween')
    expect(isGsapSheetObjectKey('Tween / intro')).toBe(true)
    expect(isGsapSheetObjectKey('GSAP / intro')).toBe(false)
  })
})

describe('namespaces per library', () => {
  afterEach(() => {
    setConfiguredAnimationNamespace('gsap', 'GSAP')
    setConfiguredAnimationNamespace('animejs', 'Anime.js')
  })

  test('the dot in Anime.js survives object key and outline namespace sanitising', () => {
    const key = buildGsapSheetObjectKey('Anime.js', 'Panel show')
    expect(key).toBe('Anime.js / Panel show')
    expect(parseOutlineNamespacePath('Anime.js', 'test')).toEqual(['Anime.js'])
    expect(formatOutlineNamespacePathKey(['Anime.js'])).toBe('Anime.js')
    expect(libraryForSheetObjectKey(key)).toBe('animejs')
  })

  test('maps keys to their library', () => {
    expect(libraryForSheetObjectKey('GSAP / a')).toBe('gsap')
    expect(libraryForSheetObjectKey('Anime.js/a')).toBe('animejs')
    expect(libraryForSheetObjectKey('Main / a')).toBeUndefined()
    expect(isGsapSheetObjectKey('Anime.js / a')).toBe(true)
  })

  test('each library keeps its own configured namespace', () => {
    setConfiguredAnimationNamespace('animejs', 'Anime')
    setConfiguredGsapSheetObjectNamespace('Tween')
    expect(libraryForSheetObjectKey('Anime / a')).toBe('animejs')
    expect(libraryForSheetObjectKey('Tween / a')).toBe('gsap')
    expect(libraryForSheetObjectKey('Anime.js / a')).toBeUndefined()
    expect(libraryForSheetObjectKey('GSAP / a')).toBeUndefined()
  })

  test('scroll sub-namespace is per library', () => {
    expect(
      isGsapScrollTriggerSheetObjectKey('GSAP / ScrollTriggers / hero'),
    ).toBe(true)
    expect(
      isGsapScrollTriggerSheetObjectKey('Anime.js / ScrollObservers / hero'),
    ).toBe(true)
    expect(
      isGsapScrollTriggerSheetObjectKey('Anime.js / ScrollTriggers / hero'),
    ).toBe(false)
    expect(isGsapScrollTriggerSheetObjectKey('Anime.js / hero')).toBe(false)
  })

  test('a store created by an older bundle (GSAP namespace only) still works', () => {
    const storeKey = '__unseenco_backstage_gsap_configuredNamespace_v1__'
    const g = globalThis as Record<string, unknown>
    const current = g[storeKey]
    g[storeKey] = {namespace: 'Tween'}
    try {
      expect(libraryForSheetObjectKey('Tween / a')).toBe('gsap')
      expect(libraryForSheetObjectKey('Anime.js / a')).toBe('animejs')
      setConfiguredAnimationNamespace('animejs', 'Anime')
      expect(libraryForSheetObjectKey('Anime / a')).toBe('animejs')
    } finally {
      g[storeKey] = current
    }
  })
})
