/**
 * The contract between Backstage's clip pipeline (registry, playhead sync, Studio
 * clip rows and details panel) and an animation library.
 *
 * Everything that touches a live animation instance goes through an adapter, so the
 * pipeline itself knows nothing about GSAP, Anime.js, etc. A library package passes
 * its adapter on the registry entry, which keeps library code out of the core and
 * Studio bundles. Entries without an adapter are GSAP (see `resolveAdapter.ts`).
 *
 * All times are in **seconds**, whatever unit the library uses.
 */

/** Library id, stored on clip tracks as `library` (omitted for GSAP). */
export type AnimationLibraryId = 'gsap' | 'animejs'

export type AnimationKind = 'tween' | 'timeline'

/** One direct child of a timeline. */
export type AnimationLibraryChild = {
  /** Stable within its timeline: the same timeline code must give the same ids. */
  childId: string
  label: string
  /** Seconds from the start of the parent to where the child visibly begins (after its delay). */
  localStart: number
  /** Seconds on the parent timeline. */
  localDuration: number
  /** The live child instance. */
  animation: unknown
}

export type AnimationLibraryChildTiming = {
  childId: string
  localStart: number
  localDuration: number
}

/** A named time on a timeline. */
export type AnimationLibraryLabel = {
  name: string
  /** Seconds from the start of the timeline's first cycle. */
  time: number
}

/**
 * One line of a tween's inner timing: a target or a property (or both) that starts
 * or ends at its own time, or that runs through keyframes.
 */
export type AnimationLibraryPart = {
  /** Unique within the tween, and the same each time the same code runs. */
  partId: string
  /** What sets this part apart from its siblings, e.g. `div.box 3` or `opacity`. */
  label: string
  /** The target it writes to, when it is only one. Studio highlights it on hover. */
  target?: unknown
  /**
   * Seconds from the start of the tween's first cycle, in order. One per keyframe
   * step, so usually just one.
   */
  segments: Array<{start: number; duration: number}>
}

export type AnimationLibraryVarRow = {
  key: string
  displayValue: string
}

export type AnimationLibraryAdapter = {
  readonly library: AnimationLibraryId
  /** Shown in Studio, e.g. `Anime.js`. */
  readonly displayName: string

  kindOf(animation: unknown): AnimationKind

  /** The id the author gave the animation in code. Never an auto-generated one. */
  readId(animation: unknown): string | undefined

  pause(animation: unknown): void

  /**
   * Total length in seconds including repeats. Always finite and above 0: an
   * infinitely repeating animation reports one full cycle (there and back when it
   * alternates).
   */
  readDuration(animation: unknown): number

  /**
   * True when the animation itself repeats forever (`repeat: -1`, `loop: true`), so
   * `readDuration()` is one cycle. False for a finite timeline with such a child.
   */
  isInfinite(animation: unknown): boolean

  /**
   * Renders the animation at `seconds` of its total length and leaves it paused.
   * `readDuration()` must show the end state, also for an infinite animation, where
   * the library itself would wrap to the start of the next cycle.
   *
   * Seeking to the time it is already at must write the values again without
   * running callbacks, because another clip may have written to the same target.
   * Seeking to 0 must not make the animation read start values it would otherwise
   * read when it first plays.
   */
  seek(
    animation: unknown,
    seconds: number,
    options: {
      /** Let the animation's own callbacks run (`onUpdate`, `onComplete`, …). */
      callbacks: boolean
    },
  ): void

  /** Flat list of targets; for a timeline, those of all its descendants. */
  readTargets(animation: unknown): unknown[]

  /** Direct children, nested timelines included. Empty for a tween. */
  readChildren(animation: unknown): AnimationLibraryChild[]

  /**
   * Moves and resizes children of a live timeline, and updates the length of the
   * timeline to match. Returns false when it could not be applied in place, so the
   * caller can fall back to `onRebuildTimeline`.
   */
  writeChildTimings(
    animation: unknown,
    timings: ReadonlyArray<AnimationLibraryChildTiming>,
    childById: ReadonlyMap<string, unknown>,
  ): boolean

  /**
   * A timeline's labels, by time. They keep their place next to the children they
   * were written beside, so they follow `writeChildTimings()`. Empty for a tween.
   */
  readLabels(animation: unknown): AnimationLibraryLabel[]

  /**
   * The inner timing of a tween: staggered targets, properties with their own timing
   * and keyframes. Empty when everything runs from start to end together (there is
   * nothing to show), and for a timeline.
   */
  readParts(animation: unknown): AnimationLibraryPart[]

  /** Read-only rows for the Studio details panel. */
  describe(animation: unknown): AnimationLibraryVarRow[]
}
