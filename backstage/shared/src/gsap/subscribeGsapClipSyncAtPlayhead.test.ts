import {gsap} from 'gsap'
import {Atom, val} from '@unseenco/backstage/dataverse'
import {subscribeGsapClipSyncAtPlayhead} from './subscribeGsapClipSyncAtPlayhead'
import type {GsapClipTimingSource} from './syncGsapClipsAtSequencePosition'

describe('subscribeGsapClipSyncAtPlayhead', () => {
  const SHEET_KEY = 'p|s|si|gsap'

  const g = globalThis as typeof globalThis & {
    __unseenco_backstage_gsap_animationRegistry_v1__?: {
      bySheetAddress: Map<
        string,
        Map<string, {id: string; label: string; animation: unknown}>
      >
    }
  }

  function setRegistry(
    entries: Record<string, {animation: unknown; targets?: unknown[]}>,
  ) {
    const byAnim = new Map(
      Object.entries(entries).map(([id, {animation}]) => [
        id,
        {id, label: id, animation},
      ]),
    )
    g.__unseenco_backstage_gsap_animationRegistry_v1__ = {
      bySheetAddress: new Map([[SHEET_KEY, byAnim]]),
    }
    for (const [, {animation, targets}] of Object.entries(entries)) {
      if (targets) {
        ;(animation as {targets: () => unknown[]}).targets = () => targets
      }
    }
  }

  test('click-equivalent playhead jump past hide end syncs on same turn', () => {
    const show = {progress: jest.fn()}
    const hide = {progress: jest.fn()}
    const panel = {}

    setRegistry({
      show: {animation: show, targets: [panel]},
      hide: {animation: hide, targets: [panel]},
    })

    const showDuration = 0.45
    const hideStart = showDuration
    const hideDuration = 0.35
    const hideEnd = hideStart + hideDuration
    const jumpPosition = hideEnd + 0.05

    const positionAtom = new Atom({position: hideStart})
    const clips = [
      {
        sheetObjectAddressKey: SHEET_KEY,
        gsapAnimationId: 'show',
        start: 0,
        duration: showDuration,
      },
      {
        sheetObjectAddressKey: SHEET_KEY,
        gsapAnimationId: 'hide',
        start: hideStart,
        duration: hideDuration,
      },
    ]

    const untap = subscribeGsapClipSyncAtPlayhead({
      pointer: positionAtom.pointer,
      getGsapClipTimings: () => clips,
    })

    show.progress.mockClear()
    hide.progress.mockClear()

    positionAtom.setByPointer((p) => p.position, jumpPosition)

    // show was already at its end and starts before hide, so hide writes last
    // without show being rendered again.
    expect(show.progress).not.toHaveBeenCalled()
    expect(hide.progress).toHaveBeenCalledWith(1, true)

    untap()
  })

  test('easing a clip renders at the current playhead while paused', () => {
    const tween = {progress: jest.fn()}
    setRegistry({move: {animation: tween}})
    const clip = {
      sheetObjectAddressKey: SHEET_KEY,
      gsapAnimationId: 'move',
      start: 0,
      duration: 2,
    }
    const atom = new Atom<{position: number; clips: GsapClipTimingSource[]}>({
      position: 1,
      clips: [clip],
    })
    const untap = subscribeGsapClipSyncAtPlayhead({
      pointer: atom.pointer,
      getGsapClipTimings: () => val(atom.pointer.clips),
    })
    expect(tween.progress).toHaveBeenLastCalledWith(0.5, true)

    atom.setByPointer((p) => p.clips, [{...clip, ease: [0.42, 0, 1, 1]}])
    expect(tween.progress.mock.calls.at(-1)[0]).toBeCloseTo(0.3154, 3)

    atom.setByPointer((p) => p.clips, [clip])
    expect(tween.progress).toHaveBeenLastCalledWith(0.5, true)
    untap()
  })

  test('subscribing again puts an animation the app moved back in place', () => {
    const o = {x: 0}
    const tween = gsap.to(o, {x: 100, duration: 1, ease: 'none', paused: true})
    setRegistry({move: {animation: tween}})
    const atom = new Atom({position: 0.5})
    const clips: GsapClipTimingSource[] = [
      {
        sheetObjectAddressKey: SHEET_KEY,
        gsapAnimationId: 'move',
        start: 0,
        duration: 1,
      },
    ]
    const source = {
      pointer: atom.pointer,
      getGsapClipTimings: () => clips,
    }
    subscribeGsapClipSyncAtPlayhead(source)()
    expect(o.x).toBe(50)
    tween.progress(1)
    subscribeGsapClipSyncAtPlayhead(source)()
    expect(o.x).toBe(50)
  })
})
