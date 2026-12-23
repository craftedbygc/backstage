/*
 * @jest-environment jsdom
 */
import {getProject} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import globals from '@unseenco/backstage-shared/globals'
import {
  clearScrollTriggerRegistryForTests,
  listScrollTriggerEntriesForSheet,
  sheetAddressKey,
} from '@unseenco/backstage-shared/gsap/scrollTriggerRegistry'
import {refreshScrollTriggerLayoutsForSheet} from '@unseenco/backstage-shared/gsap/refreshScrollTriggerLayoutsForSheet'
import {introspectScrollTriggerDetails} from '@unseenco/backstage-shared/gsap/introspectScrollTriggerDetails'
import * as animeV5 from 'animejs'
import * as animeV4 from 'animejs-v4'
import {configureBackstageAnime} from './config'
import {registerAnimeScrollObserver} from './registerAnimeScrollObserver'
import {unregisterAnimeScrollObserver} from './unregisterAnimeScrollObserver'

type Anime = typeof animeV5

const versions: Array<[string, Anime]> = [
  ['v5', animeV5],
  ['v4', animeV4 as unknown as Anime],
]

async function newPageSheet(name: string) {
  const project = getProject(name, {
    state: {
      sheetsById: {},
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      revisionHistory: [],
    },
  })
  await project.ready
  return project.sheet('Scene', {sequenceMode: 'page'})
}

// Lite core has no page mode.
const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

describeFull.each(versions)(
  'registerAnimeScrollObserver (%s)',
  (_name, anime) => {
    const {animate, createTimeline, engine, onScroll} = anime

    beforeAll(() => {
      ;(globalThis as {ResizeObserver?: unknown}).ResizeObserver = class {
        observe() {}
        disconnect() {}
        unobserve() {}
      }
      // A 2000px scrollable document (viewport 768px).
      Object.defineProperty(document.documentElement, 'scrollHeight', {
        configurable: true,
        value: 2768,
      })
    })
    beforeEach(() => {
      engine.useDefaultMainLoop = false
      clearScrollTriggerRegistryForTests()
    })
    afterEach(() => {
      engine.useDefaultMainLoop = true
    })

    const makeObserver = (linked?: boolean) => {
      const el = document.createElement('section')
      el.id = 'hero'
      document.body.appendChild(el)
      const observer = onScroll({
        target: el,
        enter: 'top top',
        leave: 'bottom top',
      })
      // Anime.js resolves the target a frame later.
      observer.target = el
      if (linked) {
        observer.link(
          animate({x: 0}, {x: 100, duration: 1000, autoplay: false}),
        )
      }
      return observer
    }
    /** What Anime.js does a frame after creation, with positions a test can choose. */
    const measure = (
      observer: ReturnType<typeof makeObserver>,
      start: number,
      end: number,
    ) => {
      observer.target ??= document.body
      observer.refresh()
      // jsdom has no layout: put the measurement where the test wants it, also when re-measured.
      observer.updateBounds = () => {
        observer.offsetStart = start
        observer.offsetEnd = end
        observer.distance = end - start
      }
      observer.updateBounds()
    }

    test('registers before the observer is measured, and fills the layout once it is', async () => {
      const sheet = await newPageSheet(`so-pending-${_name}`)
      const observer = makeObserver()
      const {id} = registerAnimeScrollObserver(observer, sheet, {label: 'Hero'})
      const sheetKey = sheetAddressKey(privateAPI(sheet).address)

      expect(id).toBe('so_Hero')
      expect(listScrollTriggerEntriesForSheet(sheetKey)).toHaveLength(1)
      // Not measured yet: a thin placeholder.
      expect(listScrollTriggerEntriesForSheet(sheetKey)[0]!.layout).toEqual({
        start: 0,
        duration: 0.01,
      })

      measure(observer, 500, 1500)
      refreshScrollTriggerLayoutsForSheet(sheetKey, 100)
      const [entry] = listScrollTriggerEntriesForSheet(sheetKey)
      expect(entry!.layout.start).toBeCloseTo(25, 5)
      expect(entry!.layout.duration).toBeCloseTo(50, 5)
      expect(entry!.kind).toBe('tween')
    })

    test('follows a resize reported by Anime.js through onResize', async () => {
      const sheet = await newPageSheet(`so-resize-${_name}`)
      const observer = makeObserver()
      measure(observer, 0, 1000)
      registerAnimeScrollObserver(observer, sheet, {label: 'Hero'})
      const sheetKey = sheetAddressKey(privateAPI(sheet).address)
      expect(
        listScrollTriggerEntriesForSheet(sheetKey)[0]!.layout.duration,
      ).toBeCloseTo(50, 5)

      observer.offsetEnd = 2000
      observer.distance = 2000
      ;(observer.onResize as (o: unknown) => void)(observer)
      expect(
        listScrollTriggerEntriesForSheet(sheetKey)[0]!.layout.duration,
      ).toBeCloseTo(100, 5)
    })

    test('an observer with a linked timeline shows its children', async () => {
      const sheet = await newPageSheet(`so-linked-${_name}`)
      const el = document.createElement('div')
      document.body.appendChild(el)
      const observer = onScroll({
        target: el,
        enter: 'top top',
        leave: 'bottom top',
      })
      const tl = createTimeline({autoplay: false})
        .add({x: 0}, {x: 1, duration: 500, id: 'a'}, 0)
        .add({y: 0}, {y: 1, duration: 500, id: 'b'}, 500)
      observer.link(tl)
      measure(observer, 0, 1000)
      registerAnimeScrollObserver(observer, sheet, {label: 'Linked'})
      const sheetKey = sheetAddressKey(privateAPI(sheet).address)
      const [entry] = listScrollTriggerEntriesForSheet(sheetKey)
      expect(entry!.kind).toBe('timeline')
      expect(entry!.timelineChildren.map((c) => c.label)).toEqual(['a', 'b'])
    })

    test('the details panel data shows enter, leave, sync, axis, container and the linked animation', async () => {
      const sheet = await newPageSheet(`so-details-${_name}`)
      const observer = makeObserver(true)
      measure(observer, 0, 1000)
      registerAnimeScrollObserver(observer, sheet, {label: 'Hero'})
      const sheetKey = sheetAddressKey(privateAPI(sheet).address)
      const details = introspectScrollTriggerDetails(
        listScrollTriggerEntriesForSheet(sheetKey)[0]!,
      )
      const vars = Object.fromEntries(
        details.vars.map((r) => [r.key, r.displayValue]),
      )
      expect(vars).toMatchObject({
        enter: 'top top',
        leave: 'bottom top',
        sync: 'true',
        axis: 'y',
        container: 'window',
      })
      expect(details.triggerTargets[0]).toMatchObject({
        kind: 'element',
        label: '#hero',
      })
      expect(details.linkedAnimationBlocks).toHaveLength(1)
    })

    test('registering the same observer twice keeps one entry', async () => {
      const sheet = await newPageSheet(`so-dupe-${_name}`)
      const observer = makeObserver()
      measure(observer, 0, 1000)
      const first = registerAnimeScrollObserver(observer, sheet, {
        label: 'Hero',
      })
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      const second = registerAnimeScrollObserver(observer, sheet, {
        label: 'Hero',
      })
      warn.mockRestore()
      expect(second.id).toBe(first.id)
      expect(
        listScrollTriggerEntriesForSheet(
          sheetAddressKey(privateAPI(sheet).address),
        ),
      ).toHaveLength(1)
    })

    test('refuses an observer on another axis, and a sheet that is not in page mode', async () => {
      const sheet = await newPageSheet(`so-axis-${_name}`)
      const horizontal = onScroll({target: document.body, axis: 'x'})
      measure(horizontal as never, 0, 100)
      expect(() =>
        registerAnimeScrollObserver(horizontal, sheet, {label: 'X'}),
      ).toThrow(/page scroll/)

      const project = getProject(`so-time-${_name}`, {
        state: {
          sheetsById: {},
          definitionVersion: globals.currentProjectStateDefinitionVersion,
          revisionHistory: [],
        },
      })
      await project.ready
      expect(() =>
        registerAnimeScrollObserver(makeObserver(), project.sheet('Time'), {
          label: 'T',
        }),
      ).toThrow(/page/)

      const config = configureBackstageAnime({pageScroll: {axis: 'horizontal'}})
      expect(() =>
        registerAnimeScrollObserver(horizontal, sheet, {label: 'X'}),
      ).not.toThrow()
      config.reset()
    })

    test('unregister removes the bar and stops following resizes', async () => {
      const sheet = await newPageSheet(`so-unreg-${_name}`)
      const observer = makeObserver()
      measure(observer, 0, 1000)
      const before = observer.onResize
      const {id} = registerAnimeScrollObserver(observer, sheet, {label: 'Hero'})
      expect(observer.onResize).not.toBe(before)
      unregisterAnimeScrollObserver(sheet, {id})
      expect(observer.onResize).toBe(before)
      expect(
        listScrollTriggerEntriesForSheet(
          sheetAddressKey(privateAPI(sheet).address),
        ),
      ).toHaveLength(0)
    })
  },
)
