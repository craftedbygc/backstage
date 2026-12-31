export type DebouncedCallback = {
  schedule: () => void
  flush: () => void
  cancel: () => void
}

/**
 * Coalesces rapid calls into a single `fn()` after `delayMs` of quiet time.
 * `flush()` runs immediately when a call is still pending; otherwise it is a no-op.
 *
 * `schedule()` only notes the time, so it's cheap enough to call every frame:
 * the one timer checks, when it fires, how much longer it has to wait.
 */
export function createDebouncedCallback(
  fn: () => void,
  delayMs: number,
): DebouncedCallback {
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  let scheduledAt = 0

  const onTimeout = () => {
    const waited = Date.now() - scheduledAt
    // Negative if the clock was set back
    if (waited >= 0 && waited < delayMs) {
      timeoutId = setTimeout(onTimeout, delayMs - waited)
    } else {
      timeoutId = undefined
      fn()
    }
  }

  const clearPending = () => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId)
      timeoutId = undefined
    }
  }

  return {
    schedule() {
      scheduledAt = Date.now()
      timeoutId ??= setTimeout(onTimeout, delayMs)
    },
    flush() {
      if (timeoutId === undefined) return
      clearPending()
      fn()
    },
    cancel() {
      clearPending()
    },
  }
}
