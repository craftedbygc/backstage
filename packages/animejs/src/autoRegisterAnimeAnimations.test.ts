/*
 * @jest-environment jsdom
 */
import {getProject} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import globals from '@unseenco/backstage-shared/globals'
import {resetAutoNamesForTests} from '@unseenco/backstage-shared/autoRegister/autoRegisterNaming'
import {
  clearAnimationRegistryForTests,
  listAnimationEntries,
} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {clearGsapObjectBindingsForTests} from '@unseenco/backstage-shared/gsap/gsapObjectBinding'
import * as animeV5 from 'animejs'
import * as animeV4 from 'animejs-v4'
import {createAnimeAutoRegistrar} from './autoRegisterAnimeAnimations'
import type {AnimeModuleLike} from './autoRegisterAnimeAnimations'
import {registerAnimeAnimation} from './registerAnimeAnimation'

type Anime = typeof animeV5

const versions: Array<[string, Anime]> = [
  ['v5', animeV5],
  ['v4', animeV4 as unknown as Anime],
]

let projectCount = 0
async function newSheet() {
  const project = getProject(`animejs-auto-${projectCount++}`, {
    state: {
      sheetsById: {},
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      revisionHistory: [],
    },
  })
  await project.ready
  return project.sheet('Scene')
}

const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve))
const ids = () => listAnimationEntries().map((e) => e.id)

function box(className: string): HTMLElement {
  const el = document.createElement('div')
  el.className = className
  document.body.appendChild(el)
  return el
}

describe.each(versions)('autoRegisterAnimeAnimations (%s)', (_name, anime) => {
  const {animate, createTimeline, engine, globals: animeGlobals} = anime
  const autoRegister = createAnimeAutoRegistrar(
    anime as unknown as AnimeModuleLike,
  )
  let stops: Array<() => void> = []
  const start = (...args: Parameters<typeof autoRegister>) => {
    const stop = autoRegister(...args)
    stops.push(stop)
    return stop
  }

  beforeEach(() => {
    engine.useDefaultMainLoop = false
    clearAnimationRegistryForTests()
    clearGsapObjectBindingsForTests()
    resetAutoNamesForTests()
    document.body.innerHTML = ''
  })
  afterEach(() => {
    stops.forEach((stop) => stop())
    stops = []
    animeGlobals.editor = null
    engine.useDefaultMainLoop = true
  })

  test('registers a paused animation once it is created, named after target and props', async () => {
    const sheet = await newSheet()
    start(sheet)
    const el = box('box')
    const animation = animate(el, {x: 100, rotate: 90, autoplay: false})
    expect(animation.targets).toBeDefined()
    expect(ids()).toEqual([])
    await flush()
    expect(ids()).toEqual(['Anime.js / .box x, rotate'])
    expect(animation.paused).toBe(true)
  })

  test('uses the author id, and numbers repeats in creation order', async () => {
    const sheet = await newSheet()
    start(sheet)
    animate(box('a'), {x: 1, autoplay: false, id: 'intro'})
    animate(box('a'), {x: 1, autoplay: false, id: 'intro'})
    animate(box('b'), {opacity: 0, autoplay: false})
    animate(box('b'), {opacity: 0, autoplay: false})
    animate(box('b'), {opacity: 0, autoplay: false})
    await flush()
    expect(ids()).toEqual([
      'Anime.js / intro',
      'Anime.js / intro 2',
      'Anime.js / .b opacity',
      'Anime.js / .b opacity 2',
      'Anime.js / .b opacity 3',
    ])
  })

  test('gives the same names on every run', async () => {
    const run = async () => {
      clearAnimationRegistryForTests()
      resetAutoNamesForTests()
      const sheet = await newSheet()
      const stop = start(sheet)
      animate(box('x'), {x: 1, autoplay: false})
      animate({a: 0}, {a: 1, autoplay: false})
      await flush()
      stop()
      return ids()
    }
    expect(await run()).toEqual(await run())
  })

  test('takes timelines after their children were added, not the children', async () => {
    const sheet = await newSheet()
    start(sheet)
    const a = box('a')
    const b = box('b')
    const tl = createTimeline({autoplay: false})
    tl.add(a, {x: 10}).add(b, {y: 10})
    await flush()
    expect(ids()).toEqual(['Anime.js / .a +1 timeline'])
    expect(listAnimationEntries()[0]!.kind).toBe('timeline')
    expect(tl.paused).toBe(true)
  })

  test('leaves alone what was not created paused', async () => {
    const sheet = await newSheet()
    start(sheet)
    animate({x: 0}, {x: 1})
    animate({x: 0}, {x: 1, autoplay: true})
    createTimeline().add({x: 0}, {x: 1})
    await flush()
    expect(ids()).toEqual([])
  })

  test('leaves alone animations driven by scroll', async () => {
    const sheet = await newSheet()
    start(sheet)
    ;(globalThis as {ResizeObserver?: unknown}).ResizeObserver ??= class {
      observe() {}
      disconnect() {}
      unobserve() {}
    }
    const observer = anime.onScroll({container: document.body})
    const animation = animate({x: 0}, {x: 1, autoplay: observer})
    await flush()
    expect(ids()).toEqual([])
    animation.revert()
  })

  test('skips an animation reverted in the same block', async () => {
    const sheet = await newSheet()
    start(sheet)
    animate({x: 0}, {x: 1, autoplay: false}).revert()
    await flush()
    expect(ids()).toEqual([])
  })

  test('skips an animation that was registered by hand', async () => {
    const sheet = await newSheet()
    start(sheet)
    const animation = animate({x: 0}, {x: 1, autoplay: false})
    registerAnimeAnimation(animation, sheet, {label: 'Mine'})
    await flush()
    expect(ids()).toEqual(['Anime.js / Mine'])
  })

  test('a later hand registration replaces the automatic one and leaves no object behind', async () => {
    const sheet = await newSheet()
    start(sheet)
    const animation = animate({x: 0}, {x: 1, autoplay: false, id: 'auto'})
    await flush()
    expect(ids()).toEqual(['Anime.js / auto'])
    expect(
      privateAPI(sheet)
        .getObjects()
        .map((o) => o.address.objectKey),
    ).toEqual(['Anime.js / auto'])

    registerAnimeAnimation(animation, sheet, {label: 'Manual'})
    expect(ids()).toEqual(['Anime.js / Manual'])
    expect(
      privateAPI(sheet)
        .getObjects()
        .map((o) => o.address.objectKey),
    ).toEqual(['Anime.js / Manual'])

    // The freed name is available again.
    animate({x: 0}, {x: 1, autoplay: false, id: 'auto'})
    await flush()
    expect(ids()).toContain('Anime.js / auto')
  })

  test('filter narrows the default rule', async () => {
    const sheet = await newSheet()
    start(sheet, {filter: (a) => (a as {id?: string}).id === 'yes'})
    animate({x: 0}, {x: 1, autoplay: false, id: 'no'})
    animate({x: 0}, {x: 1, autoplay: false, id: 'yes'})
    animate({x: 0}, {x: 1, id: 'yes'})
    await flush()
    expect(ids()).toEqual(['Anime.js / yes'])
  })

  test('takes a namespace', async () => {
    const sheet = await newSheet()
    start(sheet, {namespace: 'Motion'})
    animate({x: 0}, {x: 1, autoplay: false, id: 'a'})
    await flush()
    expect(ids()).toEqual(['Motion / a'])
  })

  test('stop() ends pickup, keeps what was registered, and frees the slot', async () => {
    const sheet = await newSheet()
    const stop = start(sheet)
    expect(animeGlobals.editor).toBeTruthy()
    animate({x: 0}, {x: 1, autoplay: false, id: 'before'})
    await flush()
    stop()
    expect(animeGlobals.editor).toBeNull()
    animate({x: 0}, {x: 1, autoplay: false, id: 'after'})
    await flush()
    expect(ids()).toEqual(['Anime.js / before'])
  })

  test('an animation created before stop() but not yet considered is dropped', async () => {
    const sheet = await newSheet()
    const stop = start(sheet)
    animate({x: 0}, {x: 1, autoplay: false, id: 'late'})
    stop()
    await flush()
    expect(ids()).toEqual([])
  })

  test('several sheets share one hook; the last stop removes it', async () => {
    const one = await newSheet()
    const two = await newSheet()
    const stopOne = start(one)
    const hook = animeGlobals.editor
    const stopTwo = start(two)
    expect(animeGlobals.editor).toBe(hook)
    stopOne()
    expect(animeGlobals.editor).toBe(hook)
    animate({x: 0}, {x: 1, autoplay: false, id: 'second'})
    await flush()
    expect(ids()).toEqual(['Anime.js / second'])
    stopTwo()
    expect(animeGlobals.editor).toBeNull()
  })

  test('a filter that rejects hands the animation to the next sheet', async () => {
    const one = await newSheet()
    const two = await newSheet()
    start(one, {filter: () => false})
    start(two)
    animate({x: 0}, {x: 1, autoplay: false, id: 'a'})
    await flush()
    expect(privateAPI(one).getObjects()).toHaveLength(0)
    expect(privateAPI(two).getObjects()).toHaveLength(1)
  })

  test('steps aside with one warning when the slot is taken', async () => {
    const sheet = await newSheet()
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const foreign = {
      addAnimation: () => 'x',
      addTimeline: () => 'y',
    }
    animeGlobals.editor = foreign as never
    const fresh = createAnimeAutoRegistrar(anime as unknown as AnimeModuleLike)
    const stop = fresh(sheet)
    fresh(sheet)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(animeGlobals.editor).toBe(foreign)
    stop()
    expect(animeGlobals.editor).toBe(foreign)
    warn.mockRestore()
  })

  test('does not remove a hook that something else replaced', async () => {
    const sheet = await newSheet()
    const stop = start(sheet)
    const foreign = {addAnimation: () => 'x', addTimeline: () => 'y'}
    animeGlobals.editor = foreign as never
    stop()
    expect(animeGlobals.editor).toBe(foreign)
  })

  test('warns and does nothing when there is no globals', async () => {
    const sheet = await newSheet()
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const fresh = createAnimeAutoRegistrar({
      animate: anime.animate,
      createTimeline: anime.createTimeline,
    } as AnimeModuleLike)
    expect(() => fresh(sheet)()).not.toThrow()
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  test('eases, stagger and other Anime.js calls behave as without an editor', async () => {
    const sheet = await newSheet()
    start(sheet)
    const els = [box('s'), box('s'), box('s')]
    const animation = animate(els, {
      x: 100,
      ease: 'inOutQuad',
      delay: anime.stagger(10),
      autoplay: false,
    })
    const tl = createTimeline({autoplay: false})
    tl.add(els, {y: 5, ease: anime.eases.outQuad}, anime.stagger(10)).label('x')
    expect(typeof anime.eases.outQuad).toBe('function')
    expect(animation).toBeDefined()
    await flush()
    expect(ids()).toHaveLength(2)
    expect(animeGlobals.editor).toBeTruthy()
  })

  test('two animations on one property in one block both register', async () => {
    const sheet = await newSheet()
    start(sheet)
    const el = box('inout')
    animate(el, {x: 100, autoplay: false, id: 'in'})
    animate(el, {x: 0, autoplay: false, id: 'out'})
    await flush()
    expect(ids()).toEqual(['Anime.js / in', 'Anime.js / out'])
  })

  test('revert() releases the registration, so a remount gets the same name', async () => {
    const sheet = await newSheet()
    start(sheet)
    const first = animate({x: 0}, {x: 1, autoplay: false, id: 'move'})
    await flush()
    expect(ids()).toEqual(['Anime.js / move'])
    first.revert()
    expect(ids()).toEqual([])
    expect(
      privateAPI(sheet)
        .getObjects()
        .map((o) => o.address.objectKey),
    ).toEqual([])
    animate({x: 0}, {x: 1, autoplay: false, id: 'move'})
    await flush()
    expect(ids()).toEqual(['Anime.js / move'])
  })

  test('cancel() releases the registration', async () => {
    const sheet = await newSheet()
    start(sheet)
    const first = animate({x: 0}, {x: 1, autoplay: false, id: 'move'})
    await flush()
    first.cancel()
    expect(ids()).toEqual([])
  })

  test('scope.revert() releases the registrations made inside it', async () => {
    const sheet = await newSheet()
    start(sheet)
    const scope = anime.createScope()
    scope.add(() => {
      animate({x: 0}, {x: 1, autoplay: false, id: 'scoped'})
    })
    await flush()
    expect(ids()).toEqual(['Anime.js / scoped'])
    scope.revert()
    expect(ids()).toEqual([])
    animate({x: 0}, {x: 1, autoplay: false, id: 'scoped'})
    await flush()
    expect(ids()).toEqual(['Anime.js / scoped'])
  })

  test('being taken over by a newer animation is not a release', async () => {
    const sheet = await newSheet()
    start(sheet)
    const el = box('takeover')
    animate(el, {x: 100, autoplay: false, id: 'in'})
    await flush()
    animate(el, {x: 0, autoplay: false, id: 'out'})
    await flush()
    expect(ids()).toEqual(['Anime.js / in', 'Anime.js / out'])
  })

  test('an animation reverted before it was considered is skipped', async () => {
    const sheet = await newSheet()
    start(sheet)
    const el = box('early-revert')
    animate(el, {x: 100, autoplay: false, id: 'a'}).cancel()
    await flush()
    expect(ids()).toEqual([])
  })

  test('puts the hook back after a call that throws', async () => {
    const sheet = await newSheet()
    const fresh = createAnimeAutoRegistrar({
      globals: animeGlobals,
      animate: () => {
        throw new Error('boom')
      },
      createTimeline: anime.createTimeline,
    } as AnimeModuleLike)
    stops.push(fresh(sheet))
    const hook = animeGlobals.editor
    expect(() => anime.animate({x: 0}, {x: 1})).toThrow('boom')
    expect(animeGlobals.editor).toBe(hook)
  })

  test('an animation synced into a timeline is not a clip of its own', async () => {
    const sheet = await newSheet()
    start(sheet)
    const child = animate({x: 0}, {x: 1, autoplay: false})
    createTimeline({autoplay: false, id: 'tl'}).sync(child)
    await flush()
    expect(ids()).toEqual(['Anime.js / tl'])
  })

  test('syncing an animation that was registered already releases it', async () => {
    const sheet = await newSheet()
    start(sheet)
    const child = animate({x: 0}, {x: 1, autoplay: false, id: 'child'})
    await flush()
    expect(ids()).toEqual(['Anime.js / child'])
    createTimeline({autoplay: false, id: 'tl'}).sync(child)
    expect(ids()).toEqual([])
    await flush()
    expect(ids()).toEqual(['Anime.js / tl'])
  })

  test('createLayout still works while the hook is set', async () => {
    const sheet = await newSheet()
    start(sheet)
    const hook = animeGlobals.editor
    const root = box('layout-root')
    const layout = anime.createLayout(root)
    expect(layout).toBeDefined()
    expect(animeGlobals.editor).toBe(hook)
    layout.revert()
  })
})
