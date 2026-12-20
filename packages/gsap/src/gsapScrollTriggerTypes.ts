/**
 * Minimal GSAP ScrollTrigger instance surface for Backstage (avoids tight GSAP coupling).
 * A `ScrollTrigger.create(...)` result, or an entry from `ScrollTrigger.getAll()`, satisfies it.
 */
export type GsapScrollTriggerLike = {
  start: number
  end: number
  horizontal?: boolean
  scroller?: unknown
  trigger?: unknown
  animation?: unknown
  vars?: {
    id?: string
    animation?: unknown
    horizontal?: boolean
    scroller?: unknown
  }
}

/** Minimal static `ScrollTrigger` plugin surface Backstage needs (`refresh`, `getAll`, `defaults`). */
export type GsapScrollTriggerStaticLike = {
  refresh(): void
  getAll(): GsapScrollTriggerLike[]
  defaults?(vars: {scroller?: unknown}): void
}
