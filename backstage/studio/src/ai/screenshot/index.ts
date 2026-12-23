import type {Studio} from '@unseenco/backstage/studio/Studio'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  resolveProject,
  resolveSheet,
} from '@unseenco/backstage/studio/ai/addresses'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {AiToolError} from '@unseenco/backstage/studio/ai/errors'
import type {Json} from '@unseenco/backstage/studio/ai/props'
import {atEndOfFrame, capture, CaptureError} from './capture'
import {viewportSize} from './clonePage'
import type {Region} from './clonePage'

type ScreenshotArgs = {
  projectId?: string
  sheetId?: string
  time?: number
  area?: 'page' | 'canvas'
  maxSize?: number
}

const DEFAULT_MAX_SIZE = 1200
/** Pages often ease towards their values, so a jump in time takes a moment. */
const MIN_SETTLE_MS = 400
const MAX_SETTLE_MS = 1500
const SETTLE_STEP_MS = 100
const MAX_WATCHED_ELEMENTS = 1000
/** So a long list can't push the picture over the relay's limit. */
const MAX_REPORTED = 30
const NUDGE_S = 0.001

const PAGE_NOTE =
  "The HTML is redrawn from the page's styles, not photographed: trust it for layout, position, colour and opacity, but small differences in text or effects may come from the redrawing. Studio's own panels are left out."

const atMost = (list: string[], max: number) =>
  list.length > max
    ? [...list.slice(0, max), `and ${list.length - max} more`]
    : list

/** The page's part of the window: all of it, or what docked panels leave. */
function pageRegion(): Region {
  const {style} = document.documentElement
  const read = (name: string) =>
    parseFloat(style.getPropertyValue(`--backstage-dock-${name}`)) || 0
  const [width, height] = [read('width'), read('height')]
  return width > 0 && height > 0
    ? {x: read('left'), y: read('top'), width, height}
    : {x: 0, y: 0, ...viewportSize()}
}

const isStudioElement = (el: Element) =>
  el.id === 'backstagejs-studio-root' ||
  el.id === 'backstagejs-faux-shadow-root'

/** Where the page's elements are, to tell whether they still move. */
function layoutSignature(): string {
  return Array.from(document.body.querySelectorAll('*'))
    .slice(0, MAX_WATCHED_ELEMENTS)
    .filter((el) => !isStudioElement(el))
    .map((el) => {
      const r = el.getBoundingClientRect()
      return [r.x, r.y, r.width, r.height]
        .map(Math.round)
        .concat(Math.round(Number(getComputedStyle(el).opacity) * 50))
        .join()
    })
    .join(';')
}

/** Waits for the page to follow the playhead. False if it still moves. */
async function settle(): Promise<boolean> {
  const startedAt = performance.now()
  let before = ''
  for (;;) {
    const now = await atEndOfFrame(layoutSignature)
    const waited = performance.now() - startedAt
    if (waited >= MIN_SETTLE_MS && now === before) return true
    if (waited >= MAX_SETTLE_MS) return false
    before = now
    await new Promise((resolve) => setTimeout(resolve, SETTLE_STEP_MS))
  }
}

/**
 * Takes a picture of the page, at a time of a sheet's sequence if one is given,
 * and puts the playhead back.
 */
export async function screenshot(
  studio: Studio,
  args: ScreenshotArgs,
): Promise<Json> {
  const {time, area = 'page', maxSize = DEFAULT_MAX_SIZE} = args
  if (args.projectId === undefined && (time !== undefined || args.sheetId)) {
    throw new AiToolError('INVALID_ARGS', 'time and sheetId need a projectId', {
      path: 'projectId',
    })
  }
  const sheet =
    args.projectId === undefined
      ? undefined
      : resolveSheet(resolveProject(studio, args.projectId), args.sheetId)
  if (isBackstageLiteStudio() && time !== undefined) {
    throw new AiToolError(
      'NOT_AVAILABLE',
      'This page uses Backstage Lite, which has no animation, so there are no times to show',
      {path: 'time', hint: 'Leave time out to see the page as it is.'},
    )
  }
  const sequence =
    !isBackstageLiteStudio() && sheet ? getStudioSequence(sheet) : undefined
  if (sequence && time !== undefined && time > sequence.length + 1e-9) {
    throw new AiToolError(
      'OUT_OF_RANGE',
      `${time}s is past the end of the sequence (${sequence.length}s)`,
      {path: 'time'},
    )
  }
  if (document.visibilityState === 'hidden') {
    throw new AiToolError(
      'PAGE_NOT_VISIBLE',
      "The Studio tab is in the background, where browsers don't draw pages",
      {hint: 'Ask the person to bring it into view, then try again.'},
    )
  }

  const before = sequence?.position
  // Where this function last put the playhead, as the sequence took it.
  let putAt: number | undefined
  const moveTo = (position: number) => {
    sequence!.position = position
    putAt = sequence!.position
  }
  let nudgeBack = 0
  const warnings: string[] = []
  try {
    if (sequence && time !== undefined) {
      if (sequence.playing) {
        // It can't be resumed: how it was started (range, rate, repeats) isn't
        // kept, and the page has been told that it stopped.
        sequence.pause()
        warnings.push('The sequence was playing; it is paused now')
      }
      moveTo(time)
      if (!(await settle())) {
        warnings.push(
          `The page was still moving ${
            MAX_SETTLE_MS / 1000
          }s after the jump to this time. It either never rests or hadn't caught up yet`,
        )
      }
    }
    const nudge = () => {
      if (!sequence || sequence.playing) return
      const at = sequence.position
      moveTo(at > NUDGE_S ? at - NUDGE_S : at + NUDGE_S)
      nudgeBack = requestAnimationFrame(() => moveTo(at))
    }
    const shownAt = sequence?.position
    if (time !== undefined && Math.abs(shownAt! - time) > NUDGE_S) {
      warnings.push(
        `This shows ${shownAt!.toFixed(
          2,
        )}s, not ${time}s: the page or the person moved the playhead`,
      )
    }
    const shot = await capture({
      area,
      maxSize,
      region: pageRegion(),
      isExcluded: isStudioElement,
      nudge,
    })
    return {
      image: shot.image,
      width: shot.width,
      height: shot.height,
      area,
      ...(sheet && {
        sheetId: sheet.address.sheetId as string,
        ...(shownAt !== undefined && {
          time: Math.round(shownAt * 1000) / 1000,
        }),
      }),
      notCaptured: atMost(shot.notCaptured, MAX_REPORTED),
      warnings: [...warnings, ...shot.warnings],
      ...(area === 'page' && {note: PAGE_NOTE}),
    }
  } catch (err) {
    if (err instanceof CaptureError) {
      throw new AiToolError(err.code, err.message, {hint: err.hint})
    }
    throw err
  } finally {
    cancelAnimationFrame(nudgeBack)
    // Unless the person has moved it themselves meanwhile.
    if (putAt !== undefined && sequence!.position === putAt) {
      sequence!.position = before!
    }
  }
}
