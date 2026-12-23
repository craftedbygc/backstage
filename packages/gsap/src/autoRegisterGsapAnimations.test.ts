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
import {gsap} from 'gsap'
import {autoRegisterGsapAnimations} from './autoRegisterGsapAnimations'
import type {GsapAutoRegisterLike} from './autoRegisterGsapAnimations'
import {registerGsapAnimation} from './registerGsapAnimation'

let projectCount = 0
async function newSheet() {
  const project = getProject(`gsap-auto-${projectCount++}`, {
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
/** One ticker tick, as gsap.ticker fires it each frame. */
const tick = async () => {
  await flush()
  gsap.ticker.tick()
}
const ids = () => listAnimationEntries().map((e) => e.id)
const objectKeys = (sheet: Awaited<ReturnType<typeof newSheet>>) =>
  privateAPI(sheet)
    .getObjects()
    .map((o) => o.address.objectKey)

function box(className: string): HTMLElement {
  const el = document.createElement('div')
  el.className = className
  document.body.appendChild(el)
  return el
}

describe('autoRegisterGsapAnimations', () => {
  let stops: Array<() => void> = []
  const start = (
    sheet: Awaited<ReturnType<typeof newSheet>>,
    options?: Parameters<typeof autoRegisterGsapAnimations>[2],
  ) => {
    const stop = autoRegisterGsapAnimations(
      gsap as unknown as GsapAutoRegisterLike,
      sheet,
      options,
    )
    stops.push(stop)
    return stop
  }

  beforeEach(() => {
    clearAnimationRegistryForTests()
    clearGsapObjectBindingsForTests()
    resetAutoNamesForTests()
    document.body.innerHTML = ''
    gsap.globalTimeline.clear()
  })
  afterEach(() => {
    stops.forEach((stop) => stop())
    stops = []
    gsap.globalTimeline.clear()
  })

  test('registers a paused tween on a later tick, named after target and props', async () => {
    const sheet = await newSheet()
    start(sheet)
    const tween = gsap.to(box('box'), {x: 100, rotation: 90, paused: true})
    expect(ids()).toEqual([])
    await tick()
    expect(ids()).toEqual(['GSAP / .box x, rotation'])
    expect(tween.paused()).toBe(true)
  })

  test('registers animations created before the call', async () => {
    const sheet = await newSheet()
    gsap.to(box('early'), {x: 1, paused: true})
    start(sheet)
    await flush()
    expect(ids()).toEqual(['GSAP / .early x'])
  })

  test('uses the author id, and numbers repeats in creation order', async () => {
    const sheet = await newSheet()
    start(sheet)
    gsap.to({a: 0}, {a: 1, paused: true, id: 'intro'})
    gsap.to({a: 0}, {a: 1, paused: true, id: 'intro'})
    gsap.to(box('b'), {opacity: 0, paused: true})
    gsap.to(box('b'), {opacity: 0, paused: true})
    await tick()
    expect(ids()).toEqual([
      'GSAP / intro',
      'GSAP / intro 2',
      'GSAP / .b opacity',
      'GSAP / .b opacity 2',
    ])
  })

  test('takes a timeline once its children are in, not the children', async () => {
    const sheet = await newSheet()
    start(sheet)
    const tl = gsap.timeline({paused: true})
    tl.to(box('a'), {x: 10}).to(box('b'), {y: 10})
    await tick()
    expect(ids()).toEqual(['GSAP / .a +1 timeline'])
    expect(listAnimationEntries()[0]!.kind).toBe('timeline')
  })

  test('leaves alone what was not created paused, delayed calls, sets and scroll-driven tweens', async () => {
    const sheet = await newSheet()
    start(sheet)
    const o = {x: 0}
    gsap.to(o, {x: 1, duration: 1})
    const played = gsap.to(o, {x: 1, paused: true})
    played.play()
    gsap.delayedCall(1, () => {})
    gsap.set(o, {x: 5})
    gsap.to(o, {x: 1, paused: true, duration: 0})
    // No ScrollTrigger plugin here, so GSAP warns about the unknown var.
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    gsap.to(o, {x: 1, paused: true, scrollTrigger: {trigger: 'body'}} as never)
    warn.mockRestore()
    await tick()
    expect(ids()).toEqual([])
  })

  test('leaves alone an animation that a timeline took over', async () => {
    const sheet = await newSheet()
    start(sheet)
    const child = gsap.to({x: 0}, {x: 1, paused: true})
    gsap.timeline({paused: true, id: 'tl'}).add(child).to({y: 0}, {y: 1})
    await tick()
    expect(ids()).toEqual(['GSAP / tl'])
  })

  test('skips an animation registered by hand', async () => {
    const sheet = await newSheet()
    start(sheet)
    const tween = gsap.to({x: 0}, {x: 1, paused: true})
    registerGsapAnimation(tween, sheet, {label: 'Mine'})
    await tick()
    expect(ids()).toEqual(['GSAP / Mine'])
  })

  test('a later hand registration replaces the automatic one and leaves no object behind', async () => {
    const sheet = await newSheet()
    start(sheet)
    const tween = gsap.to({x: 0}, {x: 1, paused: true, id: 'auto'})
    await tick()
    expect(ids()).toEqual(['GSAP / auto'])
    expect(objectKeys(sheet)).toEqual(['GSAP / auto'])

    registerGsapAnimation(tween, sheet, {label: 'Manual'})
    expect(ids()).toEqual(['GSAP / Manual'])
    expect(objectKeys(sheet)).toEqual(['GSAP / Manual'])
  })

  test('filter narrows the default rule', async () => {
    const sheet = await newSheet()
    start(sheet, {
      filter: (a) => (a as {vars?: {id?: string}}).vars?.id === 'yes',
    })
    gsap.to({x: 0}, {x: 1, paused: true, id: 'no'})
    gsap.to({x: 0}, {x: 1, paused: true, id: 'yes'})
    await tick()
    expect(ids()).toEqual(['GSAP / yes'])
  })

  test('takes a namespace', async () => {
    const sheet = await newSheet()
    start(sheet, {namespace: 'Motion'})
    gsap.to({x: 0}, {x: 1, paused: true, id: 'a'})
    await tick()
    expect(ids()).toEqual(['Motion / a'])
  })

  test('stop() ends pickup and keeps what was registered', async () => {
    const sheet = await newSheet()
    const stop = start(sheet)
    gsap.to({x: 0}, {x: 1, paused: true, id: 'before'})
    await tick()
    stop()
    gsap.to({x: 0}, {x: 1, paused: true, id: 'after'})
    await tick()
    expect(ids()).toEqual(['GSAP / before'])
  })

  test('stop() before the first scan registers nothing', async () => {
    const sheet = await newSheet()
    gsap.to({x: 0}, {x: 1, paused: true, id: 'early'})
    start(sheet)()
    await tick()
    expect(ids()).toEqual([])
  })

  test('removes the registration when gsap.context().revert() kills the animation', async () => {
    const sheet = await newSheet()
    start(sheet)
    const ctx = gsap.context(() => {
      gsap.to({x: 0}, {x: 1, paused: true, id: 'ctx'})
    })
    await tick()
    expect(ids()).toEqual(['GSAP / ctx'])
    ctx.revert()
    await tick()
    expect(ids()).toEqual([])
    expect(objectKeys(sheet)).toEqual([])

    // The same code running again gets the same name back.
    gsap.context(() => {
      gsap.to({x: 0}, {x: 1, paused: true, id: 'ctx'})
    })
    await tick()
    expect(ids()).toEqual(['GSAP / ctx'])
  })

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

  test('an animation the app plays to its end stays registered', async () => {
    const sheet = await newSheet()
    start(sheet)
    const tween = gsap.to(
      {x: 0},
      {x: 1, duration: 0.02, paused: true, id: 'done'},
    )
    await tick()
    tween.play()
    await sleep(120)
    expect(tween.progress()).toBe(1)
    await tick()
    expect(ids()).toEqual(['GSAP / done'])
    tween.reverse()
    await sleep(120)
    await tick()
    expect(ids()).toEqual(['GSAP / done'])
    tween.restart()
    tween.pause(0)
    await tick()
    expect(ids()).toEqual(['GSAP / done'])
    expect(objectKeys(sheet)).toEqual(['GSAP / done'])
  })

  test('a timeline that finished playing stays registered', async () => {
    const sheet = await newSheet()
    start(sheet)
    const tl = gsap.timeline({paused: true, id: 'tl'})
    tl.to({x: 0}, {x: 1, duration: 0.02})
    await tick()
    tl.play()
    await sleep(120)
    await tick()
    expect(ids()).toEqual(['GSAP / tl'])
  })

  test.each([
    ['kill()', (t: gsap.core.Animation) => t.kill()],
    ['revert()', (t: gsap.core.Animation) => t.revert()],
  ])('%s releases the registration', async (_name, end) => {
    const sheet = await newSheet()
    start(sheet)
    const tween = gsap.to({x: 0}, {x: 1, paused: true, id: 'k'})
    await tick()
    expect(ids()).toEqual(['GSAP / k'])
    end(tween)
    expect(ids()).toEqual([])
    expect(objectKeys(sheet)).toEqual([])
  })

  test('killTweensOf and overwrite release the registration', async () => {
    const sheet = await newSheet()
    start(sheet)
    const target = {x: 0}
    gsap.to(target, {x: 1, paused: true, id: 'a'})
    await tick()
    gsap.killTweensOf(target)
    expect(ids()).toEqual([])
    const other = {x: 0}
    gsap.to(other, {x: 1, paused: true, id: 'b'})
    await tick()
    gsap.to(other, {x: 2, duration: 1, overwrite: true})
    expect(ids()).toEqual([])
  })

  test('a finished animation that the context reverts later is released', async () => {
    const sheet = await newSheet()
    start(sheet)
    let tween!: gsap.core.Tween
    const ctx = gsap.context(() => {
      tween = gsap.to({x: 0}, {x: 1, duration: 0.02, paused: true, id: 'c'})
    })
    await tick()
    tween.play()
    await sleep(120)
    ctx.revert()
    expect(ids()).toEqual([])
  })

  test('skips gsap.quickTo() tweens, also inside a context', async () => {
    const sheet = await newSheet()
    start(sheet)
    gsap.quickTo({x: 0}, 'x', {duration: 0.1})
    gsap.context(() => {
      gsap.quickTo({y: 0}, 'y', {duration: 0.1})
    })
    await tick()
    expect(ids()).toEqual([])
  })

  test('a registered animation survives being seeked to its end', async () => {
    const sheet = await newSheet()
    start(sheet)
    const tween = gsap.to({x: 0}, {x: 1, paused: true, id: 'seek'})
    await tick()
    tween.progress(1, true)
    await tick()
    expect(ids()).toEqual(['GSAP / seek'])
  })

  test('does nothing per tick when nothing was added', async () => {
    const sheet = await newSheet()
    const getChildren = jest.spyOn(gsap.globalTimeline, 'getChildren')
    start(sheet)
    gsap.to({x: 0}, {x: 1, paused: true, id: 'a'})
    await tick()
    getChildren.mockClear()
    await tick()
    await tick()
    expect(getChildren).not.toHaveBeenCalled()
    getChildren.mockRestore()
  })

  test('finds a new animation when an older one restarts after it', async () => {
    const sheet = await newSheet()
    const running = gsap.to({x: 0}, {x: 1, duration: 5, id: 'running'})
    start(sheet)
    await tick()
    gsap.to({x: 0}, {x: 1, paused: true, id: 'new'})
    running.kill()
    running.restart()
    await tick()
    expect(ids()).toEqual(['GSAP / new'])
    running.kill()
  })

  test('picks up animations on the real ticker too', async () => {
    const sheet = await newSheet()
    start(sheet)
    gsap.to({x: 0}, {x: 1, paused: true, id: 'real'})
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(ids()).toEqual(['GSAP / real'])
  })
})
