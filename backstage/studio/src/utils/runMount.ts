type Cleanup = void | (() => void)

/**
 * Runs an extension's `mount()`. Nothing it throws may reach React: Studio is
 * one tree, and an uncaught error in an effect unmounts all of it.
 *
 * @returns Aborts `signal` and runs the cleanup that `mount` gave.
 */
export function runMount(
  mount: (signal: AbortSignal) => Cleanup | Promise<Cleanup>,
  onError: (error: unknown) => void,
): () => void {
  const abort = new AbortController()
  const {signal} = abort
  let cleanup: unknown

  const runCleanup = () => {
    try {
      if (typeof cleanup === 'function') cleanup()
    } catch (e) {
      console.error(e)
    }
    cleanup = undefined
  }

  const fail = (e: unknown) => {
    // Unmounting it is what stopped it, say an aborted fetch.
    if (signal.aborted && signal.reason === e) return
    if (signal.aborted) {
      console.error(e)
      return
    }
    abort.abort()
    onError(e)
  }

  try {
    const result = mount(signal)
    if (result instanceof Promise) {
      result.then((asyncCleanup) => {
        cleanup = asyncCleanup
        // It closed before `mount` was done.
        if (signal.aborted) runCleanup()
      }, fail)
    } else {
      cleanup = result
    }
  } catch (e) {
    fail(e)
  }

  return () => {
    abort.abort()
    runCleanup()
  }
}
