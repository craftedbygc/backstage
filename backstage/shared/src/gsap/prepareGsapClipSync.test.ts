import {
  prepareGsapClipSyncGroups,
  syncPreparedGsapClipGroupsAtPosition,
} from './prepareGsapClipSync'
import type {GsapClipTiming} from './syncGsapClipProgress'

describe('prepareGsapClipSync / syncPreparedGsapClipGroupsAtPosition', () => {
  const SHEET_KEY = 'p|s|si|gsap'

  const g = globalThis as typeof globalThis & {
    __unseenco_backstage_gsap_animationRegistry_v1__?: {
      bySheetAddress: Map<
        string,
        Map<
          string,
          {
            id: string
            label: string
            animation: unknown
            kind?: string
            timelineChildById?: Map<string, unknown>
          }
        >
      >
    }
  }

  function setRegistry(
    entries: Record<
      string,
      {
        animation: unknown
        targets?: unknown[]
        kind?: string
        timelineChildById?: Map<string, unknown>
      }
    >,
  ) {
    const byAnim = new Map(
      Object.entries(entries).map(
        ([id, {animation, kind, timelineChildById}]) => [
          id,
          {id, label: id, animation, kind, timelineChildById},
        ],
      ),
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

  function clip(timing: {
    gsapAnimationId: string
    start: number
    duration: number
    timelineChildren?: Array<{
      childId: string
      localStart: number
      localDuration: number
    }>
    timelineSpan?: number
    ease?: [number, number, number, number]
    cycleDuration?: number
  }) {
    return {sheetObjectAddressKey: SHEET_KEY, ...timing}
  }

  test('unchanged same-target group skips progress on second frame', () => {
    const show = {progress: jest.fn()}
    const hide = {progress: jest.fn()}
    const panel = {}

    setRegistry({
      show: {animation: show, targets: [panel]},
      hide: {animation: hide, targets: [panel]},
    })

    const clips = [
      clip({gsapAnimationId: 'show', start: 0, duration: 2}),
      clip({gsapAnimationId: 'hide', start: 8, duration: 2}),
    ]
    const groups = prepareGsapClipSyncGroups(clips as GsapClipTiming[])

    syncPreparedGsapClipGroupsAtPosition(1, groups)
    show.progress.mockClear()
    hide.progress.mockClear()

    syncPreparedGsapClipGroupsAtPosition(1, groups)

    expect(show.progress).not.toHaveBeenCalled()
    expect(hide.progress).not.toHaveBeenCalled()
  })

  test('seeking to a different position still updates progress', () => {
    const tween = {progress: jest.fn()}
    setRegistry({move: {animation: tween}})

    const clips = [clip({gsapAnimationId: 'move', start: 0, duration: 2})]
    const groups = prepareGsapClipSyncGroups(clips as GsapClipTiming[])

    syncPreparedGsapClipGroupsAtPosition(0.5, groups)
    tween.progress.mockClear()
    syncPreparedGsapClipGroupsAtPosition(1.5, groups)

    expect(tween.progress).toHaveBeenCalledWith(0.75, true)
  })

  test('timeline child timing is not re-applied when unchanged', () => {
    const timeline = {
      time: jest.fn(),
      totalDuration: () => 2,
      duration: () => 2,
    }
    const childTween = {
      startTime: jest.fn(),
      duration: jest.fn(),
    }
    const childById = new Map([['c1', childTween]])

    setRegistry({
      tl: {
        animation: timeline,
        kind: 'timeline',
        timelineChildById: childById,
      },
    })

    const clips = [
      clip({
        gsapAnimationId: 'tl',
        start: 0,
        duration: 2,
        timelineChildren: [{childId: 'c1', localStart: 0, localDuration: 1}],
        timelineSpan: 2,
      }),
    ]
    const groups = prepareGsapClipSyncGroups(clips as GsapClipTiming[])

    syncPreparedGsapClipGroupsAtPosition(0.25, groups)
    childTween.startTime.mockClear()
    childTween.duration.mockClear()
    syncPreparedGsapClipGroupsAtPosition(0.5, groups)

    expect(childTween.startTime).not.toHaveBeenCalled()
    expect(childTween.duration).not.toHaveBeenCalled()
  })

  test('micro-benchmark: cached sync avoids progress calls between identical positions', () => {
    const tweens = Object.fromEntries(
      Array.from({length: 100}, (_, i) => {
        const animation = {progress: jest.fn()}
        return [`t${i}`, {animation, targets: [`target-${i}`]}]
      }),
    )
    setRegistry(tweens)

    const clips = Array.from({length: 100}, (_, i) =>
      clip({gsapAnimationId: `t${i}`, start: i * 0.01, duration: 0.5}),
    )
    const groups = prepareGsapClipSyncGroups(clips as GsapClipTiming[])

    syncPreparedGsapClipGroupsAtPosition(2, groups)

    let progressCalls = 0
    for (const entry of Object.values(tweens)) {
      const animation = entry.animation as {progress: jest.Mock}
      progressCalls += animation.progress.mock.calls.length
      animation.progress.mockClear()
    }

    const iterations = 1000
    const start = performance.now()
    for (let i = 0; i < iterations; i++) {
      syncPreparedGsapClipGroupsAtPosition(2, groups)
    }
    const elapsedMs = performance.now() - start

    for (const entry of Object.values(tweens)) {
      const animation = entry.animation as {progress: jest.Mock}
      expect(animation.progress).not.toHaveBeenCalled()
    }

    expect(progressCalls).toBeGreaterThan(0)
    expect(elapsedMs).toBeLessThan(500)
  })

  describe('with an ease', () => {
    const ease: [number, number, number, number] = [0.42, 0, 1, 1]

    const lastProgress = (animation: {progress: jest.Mock}) =>
      animation.progress.mock.calls.at(-1)?.[0]

    test('bends the progress between exact ends', () => {
      const tween = {progress: jest.fn()}
      setRegistry({move: {animation: tween}})
      const groups = prepareGsapClipSyncGroups([
        clip({gsapAnimationId: 'move', start: 1, duration: 2, ease}),
      ] as GsapClipTiming[])

      syncPreparedGsapClipGroupsAtPosition(2, groups)
      expect(lastProgress(tween)).toBeCloseTo(0.3154, 3)
      syncPreparedGsapClipGroupsAtPosition(3, groups)
      expect(lastProgress(tween)).toBe(1)
      syncPreparedGsapClipGroupsAtPosition(0, groups)
      expect(lastProgress(tween)).toBe(0)
    })

    test('changing only the ease renders again at the same position', () => {
      const tween = {progress: jest.fn()}
      setRegistry({move: {animation: tween}})
      const timing = {gsapAnimationId: 'move', start: 0, duration: 2}
      const sync = (clips: unknown[]) =>
        syncPreparedGsapClipGroupsAtPosition(
          1,
          prepareGsapClipSyncGroups(clips as GsapClipTiming[]),
        )

      sync([clip(timing)])
      expect(lastProgress(tween)).toBe(0.5)
      sync([clip({...timing, ease})])
      expect(lastProgress(tween)).toBeCloseTo(0.3154, 3)
      tween.progress.mockClear()
      sync([clip({...timing, ease})])
      expect(tween.progress).not.toHaveBeenCalled()
    })

    test('a clip that has started writes last, however flat its curve begins', () => {
      const show = {progress: jest.fn()}
      const hide = {progress: jest.fn()}
      const panel = {}
      setRegistry({
        show: {animation: show, targets: [panel]},
        hide: {animation: hide, targets: [panel]},
      })
      const groups = prepareGsapClipSyncGroups([
        clip({gsapAnimationId: 'show', start: 0, duration: 1}),
        clip({
          gsapAnimationId: 'hide',
          start: 1,
          duration: 1,
          ease: [1, 0, 1, 0],
        }),
      ] as GsapClipTiming[])
      syncPreparedGsapClipGroupsAtPosition(0.5, groups)
      show.progress.mockClear()
      hide.progress.mockClear()

      syncPreparedGsapClipGroupsAtPosition(1.001, groups)
      expect(lastProgress(hide)).toBeLessThan(0.001)
      expect(hide.progress.mock.invocationCallOrder.at(-1)).toBeGreaterThan(
        show.progress.mock.invocationCallOrder.at(-1)!,
      )
    })
  })

  test('a looping clip repeats, and stays where it got to after its end', () => {
    const pulse = {progress: jest.fn()}
    const partial = {progress: jest.fn()}
    setRegistry({pulse: {animation: pulse}, partial: {animation: partial}})
    const groups = prepareGsapClipSyncGroups([
      clip({gsapAnimationId: 'pulse', start: 1, duration: 6, cycleDuration: 2}),
      clip({
        gsapAnimationId: 'partial',
        start: 1,
        duration: 3,
        cycleDuration: 2,
      }),
    ] as GsapClipTiming[])
    const at = (position: number) => {
      syncPreparedGsapClipGroupsAtPosition(position, groups)
      return [pulse, partial].map((a) => a.progress.mock.calls.at(-1)?.[0])
    }

    expect(at(2)).toEqual([0.5, 0.5])
    expect(at(3)).toEqual([0, 0])
    expect(at(3.5)).toEqual([0.25, 0.25])
    expect(at(10)).toEqual([1, 0.5])
    expect(at(0)).toEqual([0, 0])
  })
})
