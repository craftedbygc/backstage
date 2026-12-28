// Imports nothing: values that core exports use it, and the bundled declarations
// can't have those in an import cycle.

/** How a tween moves when a single bezier can't describe it. */
export type KeyframeEase =
  /**
   * Swings past the target and settles by the next keyframe. `bounce` goes from
   * 0 (no overshoot) to 0.95, and means the same as in an Anime.js spring.
   */
  | {type: 'spring'; bounce: number}
  /**
   * Hits the target and rebounds `count` times (1 to 8). `height` is how far the
   * first rebound goes back (0 to 1), and each later one relative to the one before.
   */
  | {type: 'bounce'; count: number; height: number}
