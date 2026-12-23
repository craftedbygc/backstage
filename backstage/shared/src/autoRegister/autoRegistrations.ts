/**
 * Bookkeeping for animations registered automatically, so a later hand
 * registration of the same animation can replace the automatic one.
 */
const releases = new WeakMap<object, () => void>()
let automaticRegistrationRunning = false

/** Runs `fn`, the automatic registration itself, which must not release its own record. */
export function runAsAutomaticRegistration<T>(fn: () => T): T {
  const previous = automaticRegistrationRunning
  automaticRegistrationRunning = true
  try {
    return fn()
  } finally {
    automaticRegistrationRunning = previous
  }
}

/** Remembers how to undo the automatic registration of `animation`. */
export function trackAutomaticRegistration(
  animation: object,
  release: () => void,
): void {
  releases.set(animation, release)
}

export function isAutomaticallyRegistered(animation: object): boolean {
  return releases.has(animation)
}

/**
 * Undoes the automatic registration of `animation`, if it has one. Called by the
 * hand registration functions before they register: the manual one wins.
 */
export function releaseAutomaticRegistration(animation: object): void {
  if (automaticRegistrationRunning) return
  const release = releases.get(animation)
  if (!release) return
  releases.delete(animation)
  release()
}

/** Forgets the record without undoing anything (the registration is gone already). */
export function forgetAutomaticRegistration(animation: object): void {
  releases.delete(animation)
}
