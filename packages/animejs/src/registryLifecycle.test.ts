/*
 * @jest-environment jsdom
 */
import {getProject} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import globals from '@unseenco/backstage-shared/globals'
import {
  clearAnimationRegistryForTests,
  getAnimationEntry,
  listAnimationEntries,
} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {clearGsapObjectBindingsForTests} from '@unseenco/backstage-shared/gsap/gsapObjectBinding'
import {animate, createTimeline, engine} from 'animejs'
import {animeAdapter} from './animeAdapter'
import {configureBackstageAnime} from './config'
import {registerAnimeAnimation} from './registerAnimeAnimation'
import {unregisterAnimeAnimation} from './unregisterAnimeAnimation'

async function newSheet(name: string) {
  const project = getProject(name, {
    state: {
      sheetsById: {},
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      revisionHistory: [],
    },
  })
  await project.ready
  return project.sheet('Scene')
}

// Lite can't play Anime.js animations, so it doesn't track them either.
const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

describe('Anime.js registry lifecycle', () => {
  beforeEach(() => {
    engine.useDefaultMainLoop = false
    clearAnimationRegistryForTests()
    clearGsapObjectBindingsForTests()
  })
  afterEach(() => {
    engine.useDefaultMainLoop = true
  })

  test('registers a paused animation under the Anime.js namespace', async () => {
    const sheet = await newSheet('animejs-register')
    const animation = animate({x: 0}, {x: 100, duration: 2000})
    expect(animation.paused).toBe(false)

    const {id} = registerAnimeAnimation(animation, sheet, {label: 'Box'})

    expect(animation.paused).toBe(true)
    expect(id).toBe('Anime.js / Box')
    const [entry] = listAnimationEntries()
    expect(entry).toMatchObject({id, label: 'Box'})
    expect(entry!.defaultDuration).toBeCloseTo(2, 6)
    expect((entry as {adapter?: unknown}).adapter).toBe(animeAdapter)
  })

  test('labels from the id of the animation, and takes a custom namespace', async () => {
    const sheet = await newSheet('animejs-label')
    const config = configureBackstageAnime({namespace: 'Motion'})
    const animation = animate({x: 0}, {x: 1, autoplay: false, id: 'intro'})
    const {id} = registerAnimeAnimation(animation, sheet)
    expect(id).toBe('Motion / intro')
    config.reset()
    const second = registerAnimeAnimation(
      createTimeline({autoplay: false}),
      sheet,
      {label: 'Tl'},
    )
    expect(second.id).toBe('Anime.js / Tl')
  })

  test('a native animation is made to persist', async () => {
    const sheet = await newSheet('animejs-persist')
    const waapiLike = {
      persist: false,
      duration: 1000,
      pause: jest.fn(),
      seek: jest.fn(),
    }
    registerAnimeAnimation(waapiLike, sheet, {label: 'Native'})
    expect(waapiLike.persist).toBe(true)
    expect(waapiLike.pause).toHaveBeenCalled()
  })

  testFull(
    'sheet.unload clears registry entries and re-register works',
    async () => {
      const sheet = await newSheet('animejs-unload')
      const animation = animate({x: 0}, {x: 1, autoplay: false})
      registerAnimeAnimation(animation, sheet, {label: 'Box'})
      expect(listAnimationEntries()).toHaveLength(1)

      privateAPI(sheet).unload()
      expect(listAnimationEntries()).toHaveLength(0)

      registerAnimeAnimation(animation, sheet, {label: 'Box'})
      const obj = privateAPI(sheet).getObjects()[0]
      expect(getAnimationEntry(obj!)).toBeDefined()
    },
  )

  test('unregisterAnimeAnimation removes a single entry', async () => {
    const sheet = await newSheet('animejs-unregister')
    const animation = animate({x: 0}, {x: 1, autoplay: false})
    const {id} = registerAnimeAnimation(animation, sheet, {label: 'Box'})
    expect(listAnimationEntries()).toHaveLength(1)

    unregisterAnimeAnimation(sheet, {id})
    expect(listAnimationEntries()).toHaveLength(0)
  })
})
