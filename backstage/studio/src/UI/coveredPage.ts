import type {VoidFn} from '@unseenco/backstage-shared/utils/types'

/*
 * While the device preview is up, the page runs twice: in the frame, and here
 * underneath it. Studio pauses what plays here, and tells the page, which knows
 * how to stop drawing.
 */

let covered = false
let reported = false
let stopPausing: VoidFn | undefined
const listeners = new Set<(covered: boolean) => void>()

export const isPageCovered = (): boolean => reported

export function onPageCoveredToggle(
  listener: (covered: boolean) => void,
): VoidFn {
  listeners.add(listener)
  listener(reported)
  return () => {
    listeners.delete(listener)
  }
}

export function setPageCovered(next: boolean): void {
  if (covered === next) return
  covered = next
  if (covered) {
    stopPausing = pauseMedia()
  } else {
    stopPausing?.()
    stopPausing = undefined
  }
  report(covered)
}

/** Has the page draw while `fn` runs, for a picture of it. */
export async function withPageDrawing<T>(fn: () => Promise<T>): Promise<T> {
  report(false)
  try {
    return await fn()
  } finally {
    report(covered)
  }
}

function report(next: boolean) {
  if (reported === next) return
  reported = next
  for (const listener of [...listeners]) listener(next)
}

/** Pauses the page's video and audio, and what starts meanwhile. */
function pauseMedia(): VoidFn {
  const paused = new Set<HTMLMediaElement>()
  const pause = (media: HTMLMediaElement) => {
    paused.add(media)
    media.pause()
  }
  document
    .querySelectorAll<HTMLMediaElement>('video, audio')
    .forEach((media) => {
      if (!media.paused) pause(media)
    })
  const onPlay = (event: Event) => {
    if (event.target instanceof HTMLMediaElement) pause(event.target)
  }
  // Media events don't bubble, but they can be caught on the way down.
  document.addEventListener('play', onPlay, true)

  return () => {
    document.removeEventListener('play', onPlay, true)
    for (const media of paused) {
      if (media.isConnected) media.play().catch(() => {})
    }
  }
}
