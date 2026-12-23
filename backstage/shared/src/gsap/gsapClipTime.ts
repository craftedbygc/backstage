import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import UnitBezier from 'timing-function/lib/UnitBezier'

/** A CSS cubic bezier, `[x1, y1, x2, y2]`, with every value between 0 and 1. */
export type GsapClipEase = NonNullable<GsapClipTrack['ease']>

/** The parts of a clip that decide where its local times sit on the sequence. */
export type GsapClipTimeMapping = Pick<
  GsapClipTrack,
  'start' | 'duration' | 'ease' | 'cycleDuration'
>

const SOLVER_EPSILON = 1e-9

/**
 * The curve to save and play for an `ease`: limited to 0..1, so it can't leave the
 * clip and always has an inverse, and to three decimals (what the curve editor
 * shows). `undefined` when it is linear or not a curve at all.
 */
export function normalizeGsapClipEase(
  ease: ReadonlyArray<number> | undefined,
): GsapClipEase | undefined {
  if (!ease || ease.length !== 4 || !ease.every(Number.isFinite)) {
    return undefined
  }
  const [x1, y1, x2, y2] = ease.map(
    (v) => Math.round(Math.min(Math.max(v, 0), 1) * 1000) / 1000,
  )
  if (x1 === y1 && x2 === y2) return undefined
  return [x1, y1, x2, y2]
}

type Curve = (progress: number) => number

/** Solves only inside the clip: its ends stay exact, and time outside it is linear. */
function curveInsideClip(x1: number, y1: number, x2: number, y2: number) {
  const solver = new UnitBezier(x1, y1, x2, y2)
  const curve: Curve = (progress) =>
    progress > 0 && progress < 1
      ? solver.solve(progress, SOLVER_EPSILON)
      : progress
  return curve
}

/** From how much of a clip's time has passed to how far its animation is. `undefined` when linear. */
export function createGsapClipEasing(
  ease: ReadonlyArray<number> | undefined,
): Curve | undefined {
  const curve = normalizeGsapClipEase(ease)
  return curve && curveInsideClip(...curve)
}

/** The inverse of {@link createGsapClipEasing}. */
function createInverseGsapClipEasing(
  ease: ReadonlyArray<number> | undefined,
): Curve | undefined {
  const curve = normalizeGsapClipEase(ease)
  if (!curve) return undefined
  const [x1, y1, x2, y2] = curve
  return curveInsideClip(y1, x1, y2, x2)
}

/** How many times a clip plays its animation: 1 unless it loops. */
export function gsapClipCycles(
  clip: Pick<GsapClipTrack, 'duration' | 'cycleDuration'>,
): number {
  return clip.cycleDuration && clip.cycleDuration > 0
    ? clip.duration / clip.cycleDuration
    : 1
}

/** Cycle counts this close to a whole number are one (float noise). */
const WHOLE_CYCLE_TOLERANCE = 1e-6

/**
 * How far into its animation a clip is, 0..1, from its eased progress. In a looping
 * clip a whole number of cycles is the start of the next one, but the end state at
 * the end of the clip.
 */
export function gsapClipRenderedProgress(
  easedProgress: number,
  cycles: number,
  isAtClipEnd: boolean,
): number {
  if (cycles === 1) return easedProgress
  const played = easedProgress * cycles
  const nearest = Math.round(played)
  if (nearest > 0 && Math.abs(played - nearest) < WHOLE_CYCLE_TOLERANCE) {
    return isAtClipEnd ? 1 : 0
  }
  return played - Math.floor(played)
}

/**
 * The sequence position at which a clip's animation reaches `localSeconds`. In a
 * looping clip that is in its first cycle, or in a later one when `localSeconds` is
 * past `spanSeconds`.
 *
 * @param spanSeconds - Length of the animation in its own seconds: a timeline clip's `timelineSpan`, or the tween's duration. One cycle when it loops.
 */
export function gsapClipLocalToSequence(
  clip: GsapClipTimeMapping,
  localSeconds: number,
  spanSeconds: number,
): number {
  const reached =
    localSeconds / Math.max(spanSeconds, 0.01) / gsapClipCycles(clip)
  const invert = createInverseGsapClipEasing(clip.ease)
  return clip.start + (invert ? invert(reached) : reached) * clip.duration
}

/**
 * The time a clip's animation has played for when the playhead is at
 * `sequencePosition`, in the animation's own seconds. The inverse of
 * {@link gsapClipLocalToSequence}, so it isn't limited to the clip or to one cycle:
 * before the clip it is negative, after the first cycle it is past `spanSeconds`.
 */
export function gsapClipSequenceToLocal(
  clip: GsapClipTimeMapping,
  sequencePosition: number,
  spanSeconds: number,
): number {
  if (clip.duration <= 0) return 0
  const passed = (sequencePosition - clip.start) / clip.duration
  const easing = createGsapClipEasing(clip.ease)
  return (
    (easing ? easing(passed) : passed) *
    gsapClipCycles(clip) *
    Math.max(spanSeconds, 0.01)
  )
}

/** Where a looping clip starts over, on the sequence. Empty for one that doesn't repeat. */
export function gsapClipRepeatPositions(clip: GsapClipTimeMapping): number[] {
  const cycles = gsapClipCycles(clip)
  const positions: number[] = []
  for (let i = 1; i < cycles - WHOLE_CYCLE_TOLERANCE; i++) {
    positions.push(gsapClipLocalToSequence(clip, i, 1))
  }
  return positions
}

/**
 * The clip's new lengths after its timeline changed length (a child was retimed).
 * A clip or cycle grows to fit a longer timeline, so an unstretched one keeps its
 * speed. A looping clip keeps its own length, unless that no longer holds the full
 * cycle it did.
 */
export function gsapClipDurationsForSpan(
  clip: Pick<GsapClipTrack, 'duration' | 'cycleDuration'>,
  spanSeconds: number,
): Pick<GsapClipTrack, 'duration' | 'cycleDuration'> {
  const {duration, cycleDuration} = clip
  if (!cycleDuration) return {duration: Math.max(spanSeconds, duration)}
  const newCycle = Math.max(spanSeconds, cycleDuration)
  return {
    duration:
      duration >= cycleDuration ? Math.max(newCycle, duration) : duration,
    cycleDuration: newCycle,
  }
}

/**
 * The clip's new lengths after a child's timing was reset, which undoes what
 * {@link gsapClipDurationsForSpan} did. When that makes the timeline shorter, the
 * clip or cycle shrinks with it, so it keeps its speed. A looping clip keeps its own
 * length, unless it is exactly one cycle long.
 */
export function gsapClipDurationsForResetSpan(
  clip: Pick<GsapClipTrack, 'duration' | 'cycleDuration'>,
  spanBefore: number,
  spanSeconds: number,
): Pick<GsapClipTrack, 'duration' | 'cycleDuration'> {
  if (spanSeconds >= spanBefore) {
    return gsapClipDurationsForSpan(clip, spanSeconds)
  }
  const {duration, cycleDuration} = clip
  // In this order an unstretched clip gets exactly the length of its timeline.
  const shrink = (seconds: number) => spanSeconds * (seconds / spanBefore)
  if (!cycleDuration) return {duration: shrink(duration)}
  const newCycle = shrink(cycleDuration)
  const isOneCycle =
    Math.abs(duration / cycleDuration - 1) < WHOLE_CYCLE_TOLERANCE
  return {
    duration: isOneCycle ? newCycle : duration,
    cycleDuration: newCycle,
  }
}
