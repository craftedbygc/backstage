import {hasEndlessCycle, readGsapCycle} from './gsapDuration'
import type {GsapTimed} from './gsapDuration'
import {
  createPartsCache,
  groupPartSteps,
  timeOfEasedProgress,
} from './partSteps'
import type {PartStep} from './partSteps'
import type {AnimationLibraryPart} from './types'

type GsapTween = GsapTimed & {
  targets?: () => unknown[]
  vars?: Record<string, unknown>
  timeline?: (GsapTimed & {_ease?: (time: number) => number}) | 0
}

/** Tween options, so everything else in `vars` is a property. */
const TWEEN_OPTIONS = new Set(
  (
    'parent,duration,ease,delay,overwrite,runBackwards,startAt,yoyo,' +
    'immediateRender,repeat,repeatDelay,data,paused,reversed,lazy,' +
    'callbackScope,stringFilter,id,yoyoEase,easeReverse,stagger,inherit,' +
    'repeatRefresh,keyframes,autoRevert,scrollTrigger,defaults,isStart,isFromStart'
  ).split(','),
)
const CALLBACK =
  /^on(Start|Update|Complete|Repeat|ReverseComplete|Interrupt)(Params)?$/

const propertiesOf = (tween: GsapTween) =>
  Object.keys(tween.vars ?? {}).filter(
    (key) => !TWEEN_OPTIONS.has(key) && !CALLBACK.test(key),
  )

const innerTweens = (container: GsapTimed) =>
  (container.getChildren?.(false, true, false) ?? []) as GsapTween[]

const isLinear = (ease: (time: number) => number) =>
  [0.2, 0.5, 0.7].every((t) => Math.abs(ease(t) - t) < 1e-6)

/**
 * What a tween does in one of its cycles, in its own seconds. For staggers and
 * keyframes GSAP makes a tween per target or keyframe when the tween is created;
 * this only asks those for their place, which renders nothing.
 */
function readSteps(tween: GsapTween): PartStep[] {
  const inner = tween.timeline
  if (!inner) {
    const duration = tween.duration?.() ?? 0
    const properties = propertiesOf(tween)
    return (tween.targets?.() ?? []).flatMap((target) =>
      properties.map((property) => ({target, property, start: 0, duration})),
    )
  }

  // GSAP stretches the inner tweens to the length of the tween and plays them with
  // the tween's own ease (`keyframes` with an `ease`).
  const endless = hasEndlessCycle(tween)
  const innerDuration = inner.duration?.() || 1
  const scale = endless ? 1 : (tween.duration?.() ?? 0) / innerDuration
  const ease = inner._ease
  const isEased = !endless && typeof ease === 'function' && !isLinear(ease)
  const toOwnTime = (time: number) =>
    isEased
      ? timeOfEasedProgress(ease!, time / innerDuration) * innerDuration * scale
      : time * scale

  return innerTweens(inner).flatMap((child) => {
    const childStart = child.startTime?.() ?? 0
    const speed = Math.abs(child.timeScale?.() || 1)
    const place = (step: PartStep): PartStep => {
      const start = toOwnTime(childStart + step.start / speed)
      const end = toOwnTime(childStart + (step.start + step.duration) / speed)
      return {...step, start, duration: end - start}
    }
    // One step over all repeats of a finite `stagger: {repeat}`; the first cycle of
    // an infinite one.
    if ((child.repeat?.() ?? 0) > 0) {
      const duration = child.totalDuration?.() ?? 0
      const done = new Map<unknown, Set<string>>()
      return readSteps(child).flatMap((step) => {
        const properties = done.get(step.target) ?? new Set()
        if (properties.has(step.property)) return []
        done.set(step.target, properties.add(step.property))
        return [place({...step, start: 0, duration})]
      })
    }
    return readSteps(child).map(place)
  })
}

const cached = createPartsCache()

/** See `AnimationLibraryAdapter.readParts`. */
export function readGsapParts(animation: unknown): AnimationLibraryPart[] {
  const tween = animation as GsapTween
  const inner = tween.timeline
  if (!inner || typeof tween.targets !== 'function') return []
  const key = [
    inner,
    tween.duration?.(),
    inner.duration?.(),
    innerTweens(inner).length,
  ]
  return cached(tween, key, () =>
    groupPartSteps(tween.targets!(), readSteps(tween), {
      start: 0,
      end: readGsapCycle(tween),
    }),
  )
}
