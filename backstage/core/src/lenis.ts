import type {ScrollDriver} from './sheets/attachSheetScrollDriver'

/**
 * Minimal Lenis surface for {@link createLenisScrollDriver}.
 * Matches [Lenis](https://github.com/darkroomengineering/lenis) without importing the package.
 */
export type LenisScrollDriverSource = {
  readonly scroll: number
  readonly limit: number
  scrollTo(target: number, options?: {immediate?: boolean}): void
  on(event: 'scroll', handler: () => void): void
  off(event: 'scroll', handler: () => void): void
}

/**
 * Maps Lenis scroll position to a Backstage {@link ScrollDriver} (0–1 progress).
 * Pass the result to `attachBackstagePageScroll(sheet, {driver})` or the sheet's `scrollDriver` option.
 *
 * @param lenis - A Lenis instance (anything matching {@link LenisScrollDriverSource}).
 *
 * @example
 * ```ts
 * import Lenis from 'lenis'
 * import {getProject} from '@unseenco/backstage'
 * import {createLenisScrollDriver} from '@unseenco/backstage/lenis'
 *
 * const lenis = new Lenis()
 * const sheet = getProject('My project').sheet('Main', {
 *   sequenceMode: 'page',
 *   scrollDriver: createLenisScrollDriver(lenis),
 * })
 * ```
 *
 * See https://backstage.unseen.co/docs/guide/manual/sheet-modes#lenis-recommended-helper
 */
export function createLenisScrollDriver(
  lenis: LenisScrollDriverSource,
): ScrollDriver {
  let suppressScrollEvents = false
  let suppressGeneration = 0

  const readProgress = (): number => {
    const limit = lenis.limit
    if (limit <= 0) return 0
    const progress = lenis.scroll / limit
    return Math.max(0, Math.min(1, progress))
  }

  return {
    getProgress: readProgress,
    setProgress(progress: number) {
      const limit = lenis.limit
      const clamped = Math.max(0, Math.min(1, progress))
      const gen = ++suppressGeneration
      suppressScrollEvents = true
      lenis.scrollTo(clamped * limit, {immediate: true})
      const release = () => {
        if (gen === suppressGeneration) {
          suppressScrollEvents = false
        }
      }
      requestAnimationFrame(() => requestAnimationFrame(release))
    },
    subscribe(onChange) {
      const handler = () => {
        if (suppressScrollEvents) return
        onChange(readProgress())
      }
      lenis.on('scroll', handler)
      return () => {
        lenis.off('scroll', handler)
      }
    },
  }
}
