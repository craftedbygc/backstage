import type {VoidFn} from '@unseenco/backstage-shared/utils/types'

/**
 * The listeners that belong to an object or a sequence, so they can end with it. The page may not have kept the
 * functions that stop them, and each one left keeps what it listens to in memory.
 */
export default class OwnedListeners {
  private _stops: Set<VoidFn> | undefined

  /**
   * Adds the listener that `subscribe` makes, until `end()`.
   *
   * @param subscribe - Makes the listener, and returns a function that stops it.
   * @returns A function that stops it. Does nothing if it has stopped.
   */
  add(subscribe: () => VoidFn): VoidFn {
    const stops = (this._stops ??= new Set())
    const stop = subscribe()
    // Listeners are called when they are made, and this one ended them all.
    if (this._stops !== stops) {
      stop()
      return stop
    }
    stops.add(stop)
    return () => {
      stops.delete(stop)
      stop()
    }
  }

  /** Stops the listeners there are. The ones that are added later aren't affected. */
  end(): void {
    const stops = this._stops
    this._stops = undefined
    if (stops) for (const stop of stops) stop()
  }
}
