/** The timing API of a live GSAP tween or timeline. */
export type GsapTimed = {
  duration?: () => number
  totalDuration?: () => number
  startTime?: () => number
  timeScale?: () => number
  repeat?: () => number
  repeatDelay?: () => number
  yoyo?: () => boolean
  /** Holds the tweens GSAP makes for staggers and keyframes. `0` on other tweens. */
  timeline?: GsapTimed | 0
  getChildren?: (
    nested: boolean,
    tweens: boolean,
    timelines: boolean,
  ) => unknown[]
}

/** GSAP reports 1e10 seconds for anything that repeats forever, itself or via a child. */
const INFINITE_TOTAL = 1e9

export function isInfinite(animation: GsapTimed): boolean {
  return animation.repeat?.() === -1
}

/** True when a seek to the end would wrap an infinite repeat back to its start. */
export function hasInfiniteContent(animation: GsapTimed): boolean {
  return (
    isInfinite(animation) ||
    (animation.totalDuration?.() ?? 0) >= INFINITE_TOTAL
  )
}

/**
 * True when something inside the animation repeats forever, so that not even one
 * cycle of the animation itself has a usable `duration()`.
 */
export function hasEndlessCycle(animation: GsapTimed): boolean {
  return (animation.duration?.() ?? 0) >= INFINITE_TOTAL
}

/** What holds an animation's parts: a timeline itself, or a tween's inner timeline. */
function containerOf(animation: GsapTimed): GsapTimed | undefined {
  if (typeof animation.getChildren === 'function') return animation
  return animation.timeline || undefined
}

/** Seconds from the start of the parent to the end of a child; an infinite child counts as one cycle. */
function childEnd(child: GsapTimed): number {
  const length = isInfinite(child)
    ? readGsapCycle(child)
    : hasInfiniteContent(child)
      ? readGsapDuration(child)
      : (child.totalDuration?.() ?? 0)
  return (
    (child.startTime?.() ?? 0) + length / Math.abs(child.timeScale?.() || 1)
  )
}

/** Length of one cycle, without the animation's own repeats. Always finite. */
export function readGsapCycle(animation: GsapTimed): number {
  const duration = animation.duration?.() ?? 0
  if (duration < INFINITE_TOTAL) return duration
  const children = containerOf(animation)?.getChildren?.(false, true, true)
  return Array.isArray(children)
    ? Math.max(0, ...(children as GsapTimed[]).map(childEnd))
    : duration
}

/** See `AnimationLibraryAdapter.readDuration`. */
export function readGsapDuration(target: unknown): number {
  const animation = target as GsapTimed
  const total = animation.totalDuration?.()
  if (isInfinite(animation) || (total ?? 0) >= INFINITE_TOTAL) {
    // An infinitely repeating animation reports one cycle; a finite one holding an
    // infinite child plays its own repeats around the content.
    const length = readGsapCycle(animation)
    const gap = animation.repeatDelay?.() ?? 0
    if (isInfinite(animation)) {
      const cycle = (length + gap) * (animation.yoyo?.() ? 2 : 1)
      return cycle > 0 ? cycle : 1
    }
    const repeats = animation.repeat?.() ?? 0
    const all = length * (repeats + 1) + gap * repeats
    return all > 0 ? all : 1
  }
  if (typeof total === 'number' && total > 0) return total
  const d = animation.duration?.() ?? 0
  return d > 0 ? d : 1
}
