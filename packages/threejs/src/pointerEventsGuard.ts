/**
 * Pages sometimes set `pointer-events: none` on the canvas (HTML sits on top).
 * Orbit and picking need events, so turn them on while orbit mode is active
 * and put the inline style back afterwards.
 */
export function createPointerEventsGuard(element: HTMLElement) {
  let saved: string | null = null

  return {
    sync(active: boolean): void {
      if (active) {
        if (saved !== null) return
        if (getComputedStyle(element).pointerEvents !== 'none') return
        saved = element.style.pointerEvents
        element.style.pointerEvents = 'auto'
      } else {
        this.restore()
      }
    },
    restore(): void {
      if (saved === null) return
      element.style.pointerEvents = saved
      saved = null
    },
  }
}
