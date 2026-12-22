/**
 * A sliding-window rate limit kept in memory. In a Durable Object it lasts
 * until the object is evicted (about a minute after its last use), which only
 * ever resets a count, so it errs towards letting a call through.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>()

  constructor(private readonly windowMs: number) {}

  /**
   * Counts one call against every `{key, limit}` and says whether all of them
   * had room. Nothing is counted when any is full, so a person who is over
   * their limit doesn't use up their site's.
   */
  tryHit(
    limits: Array<{key: string; limit: number}>,
    now: number = Date.now(),
  ): boolean {
    const since = now - this.windowMs
    const recent = limits.map(({key}) =>
      (this.hits.get(key) ?? []).filter((t) => t > since),
    )
    const full = limits.some(({limit}, i) => recent[i].length >= limit)
    limits.forEach(({key}, i) => {
      if (!full) recent[i].push(now)
      if (recent[i].length) this.hits.set(key, recent[i])
      else this.hits.delete(key)
    })
    // Forget keys that went quiet.
    if (this.hits.size > 1000)
      for (const [key, times] of this.hits)
        if (times[times.length - 1] <= since) this.hits.delete(key)
    return !full
  }
}
