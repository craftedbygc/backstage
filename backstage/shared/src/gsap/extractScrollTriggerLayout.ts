import type {GsapTimelineChildClip} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {gsapAdapter} from '@unseenco/backstage-shared/animationLibraries/gsapAdapter'
import {introspectTimelineChildren} from '@unseenco/backstage-shared/animationLibraries/timelineChildren'
import type {AnimationLibraryAdapter} from '@unseenco/backstage-shared/animationLibraries/types'
import type {GsapScrollTriggerSurface} from './scrollTriggerGuards'
import {
  defaultScrollTriggerLabel,
  readAnimationSpanSeconds,
  resolveScrollTriggerAnimation,
} from './scrollTriggerGuards'
import {
  defaultPageScrollContext,
  isPageScrollTrigger,
  resolvePageScrollAxis,
} from '@unseenco/backstage-shared/sheets/pageScrollContext'
import type {PageScrollContext} from '@unseenco/backstage-shared/sheets/pageScrollContext'
import {
  getMaxScrollForPageScrollContext,
  scrollPixelsToPageUnits,
} from './scrollTriggerLayout'
import {resolveMaxScrollPxForPageLayout} from '@unseenco/backstage-shared/sheets/remotePageScrollMetrics'

export type {
  PageScrollContext,
  PageScrollScroller,
} from '@unseenco/backstage-shared/sheets/pageScrollContext'
export {
  defaultPageScrollContext,
  isPageScrollTrigger,
  isVerticalPageScrollTrigger,
  pageScrollScrollersMatch,
  resolvePageScrollScroller,
} from '@unseenco/backstage-shared/sheets/pageScrollContext'

const MIN_SPAN_WITHOUT_ANIMATION = 0.01

type ExtractedScrollTriggerLayout = {
  id: string
  label: string
  layout: {start: number; duration: number}
  kind: 'tween' | 'timeline'
  animationSpanSeconds: number
  timelineChildren: GsapTimelineChildClip[]
}

type ExtractScrollTriggerLayoutOptions = {
  sequenceLength: number
  /** Stable id override from registration. */
  id?: string
  label?: string
  fallbackIndex?: number
  pageScrollContext?: PageScrollContext
  /** Library of the linked animation. Defaults to GSAP. */
  adapter?: AnimationLibraryAdapter
  /**
   * For scroll observers: a missing animation is fine (a plain bar), and a
   * start/end that is not measured yet gives `not_ready` instead of a layout.
   */
  scrollObserver?: boolean
}

type ExtractScrollTriggerLayoutResult =
  | {ok: true; value: ExtractedScrollTriggerLayout}
  | {
      ok: false
      reason: 'unsupported_scroller' | 'missing_animation' | 'not_ready'
    }

/**
 * Reads resolved ST start/end and maps to sequence units for page-mode visualization.
 */
export function extractScrollTriggerLayout(
  st: unknown,
  options: ExtractScrollTriggerLayoutOptions,
): ExtractScrollTriggerLayoutResult {
  const pageScrollContext =
    options.pageScrollContext ?? defaultPageScrollContext
  const surface = st as GsapScrollTriggerSurface
  if (
    options.scrollObserver &&
    !(Number.isFinite(surface.start) && Number.isFinite(surface.end))
  ) {
    return {ok: false, reason: 'not_ready'}
  }
  if (!isPageScrollTrigger(st, pageScrollContext)) {
    return {ok: false, reason: 'unsupported_scroller'}
  }

  const animation = resolveScrollTriggerAnimation(st)
  if (!animation && !options.scrollObserver) {
    return {ok: false, reason: 'missing_animation'}
  }

  const axis = resolvePageScrollAxis(pageScrollContext)
  const localMaxScroll = getMaxScrollForPageScrollContext(
    pageScrollContext.scroller,
    axis,
  )
  const maxScroll = resolveMaxScrollPxForPageLayout(localMaxScroll, axis)
  const layout = scrollPixelsToPageUnits(
    surface.start,
    surface.end,
    maxScroll,
    options.sequenceLength,
  )

  const fallbackIndex = options.fallbackIndex ?? 0
  const label = options.label ?? defaultScrollTriggerLabel(st, fallbackIndex)
  const id =
    options.id ??
    (typeof surface.vars?.id === 'string' && surface.vars.id.length > 0
      ? surface.vars.id
      : `st_${label.replace(/\s+/g, '_')}_${fallbackIndex}`)

  const adapter = options.adapter ?? gsapAdapter
  const kind = animation ? adapter.kindOf(animation) : 'tween'
  const animationSpanSeconds = animation
    ? readAnimationSpanSeconds(adapter, animation)
    : MIN_SPAN_WITHOUT_ANIMATION
  const timelineChildren =
    animation && kind === 'timeline'
      ? introspectTimelineChildren(adapter, animation)
      : []

  return {
    ok: true,
    value: {
      id,
      label,
      layout,
      kind,
      animationSpanSeconds,
      timelineChildren,
    },
  }
}

/** Maps timeline child local times into sequence space inside a scroll-trigger span. */
export function scrollTriggerChildInSequenceSpace(
  parentStart: number,
  parentDuration: number,
  animationSpanSeconds: number,
  child: Pick<GsapTimelineChildClip, 'localStart' | 'localDuration'>,
): {start: number; duration: number} {
  const span = Math.max(animationSpanSeconds, 0.01)
  const start = parentStart + (child.localStart / span) * parentDuration
  const duration = Math.max((child.localDuration / span) * parentDuration, 0.01)
  return {start, duration}
}
