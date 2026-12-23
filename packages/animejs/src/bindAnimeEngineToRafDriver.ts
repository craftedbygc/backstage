import type {IRafDriver} from '@unseenco/backstage'
import {engine} from 'animejs'

/** The part of the Anime.js `engine` that {@link bindAnimeEngineToRafDriver} uses. */
type EngineLike = {
  useDefaultMainLoop: boolean
  reqId: unknown
  pause(): unknown
  resume(): unknown
  update(time?: number): unknown
  wake(): unknown
}

/**
 * Binds an engine to a driver. Exported separately so tests can pass either Anime.js major.
 *
 * @internal
 */
export function bindEngineToRafDriver(
  animeEngine: EngineLike,
  rafDriver: IRafDriver,
): () => void {
  const originalTick = rafDriver.tick
  let bound = true

  const tick = (time: number) => {
    originalTick(time)
    // v5 wants a `performance.now()` timestamp, the driver's time may come from another clock.
    if (bound) {
      animeEngine.update(
        typeof performance !== 'undefined' ? performance.now() : time,
      )
    }
  }
  rafDriver.tick = tick
  // A loop that is already running would keep running next to ours. Pausing
  // cancels its pending frame; with the flag off, resuming does not restart it.
  // An engine the app paused has no pending frame and stays paused.
  const loopWasRunning = !!animeEngine.reqId
  if (loopWasRunning) animeEngine.pause()
  animeEngine.useDefaultMainLoop = false
  if (loopWasRunning) animeEngine.resume()

  return () => {
    if (!bound) return
    bound = false
    if (rafDriver.tick === tick) rafDriver.tick = originalTick
    animeEngine.useDefaultMainLoop = true
    // Animations that were running have no loop to move them now.
    animeEngine.wake()
  }
}

let unbindCurrent: (() => void) | undefined

/**
 * Makes Anime.js run on Backstage's clock. It turns off Anime.js's own
 * `requestAnimationFrame` loop and calls `engine.update()` on every tick of
 * `rafDriver`, so animations that Backstage does not own (hover effects, a looping
 * timer) share one frame with it.
 *
 * Call it after `setCoreRafDriver(rafDriver)`. The driver has to be ticked every
 * frame by your own loop (as in the `setCoreRafDriver` example, or from
 * `bindGsapTickerToRafDriver`): a driver Backstage starts and stops by itself is
 * idle whenever nothing in Backstage needs a frame, and Anime.js would stand still
 * with it.
 *
 * @param rafDriver - The driver passed to `setCoreRafDriver`.
 * @returns A function that restores Anime.js's own loop and wakes any running animations.
 *
 * @example
 * ```ts
 * import {createRafDriver, setCoreRafDriver} from '@unseenco/backstage'
 * import {bindAnimeEngineToRafDriver} from '@unseenco/backstage/animejs'
 *
 * const rafDriver = createRafDriver({name: 'master-clock'})
 * setCoreRafDriver(rafDriver)
 * const unbind = bindAnimeEngineToRafDriver(rafDriver)
 *
 * const loop = (time: number) => {
 *   rafDriver.tick(time)
 *   requestAnimationFrame(loop)
 * }
 * requestAnimationFrame(loop)
 * ```
 */
export function bindAnimeEngineToRafDriver(rafDriver: IRafDriver): () => void {
  unbindCurrent?.()
  const unbind = bindEngineToRafDriver(engine, rafDriver)
  unbindCurrent = () => {
    unbind()
    unbindCurrent = undefined
  }
  return unbindCurrent
}
