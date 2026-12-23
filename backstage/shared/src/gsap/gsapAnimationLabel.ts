import type {GsapTimelineChildClip} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {GsapAnimationRegistryEntry} from './gsapAnimationRegistry'

/** Reads GSAP tween/timeline `vars.id` when present. */
export function readGsapAnimationVarsId(
  animation: unknown,
): string | undefined {
  const id = (animation as {vars?: {id?: string}}).vars?.id
  if (typeof id === 'string' && id.trim().length > 0) {
    return id.trim()
  }
  return undefined
}

/**
 * Outline / sequencer label for a registered GSAP animation:
 * explicit `options.label`, then `vars.id`, then fallback.
 */
export function resolveGsapAnimationRegistrationLabel(
  animation: unknown,
  optionsLabel: string | undefined,
  fallback = 'GSAP animation',
): string {
  if (typeof optionsLabel === 'string' && optionsLabel.length > 0) {
    return optionsLabel
  }
  return readGsapAnimationVarsId(animation) ?? fallback
}

/**
 * Sequencer label for a timeline child: the one it was registered with, since the
 * saved one may be from before the code changed. Not read from the timeline as it is
 * now, because GSAP reorders children that are moved past each other.
 */
export function resolveGsapTimelineChildSequencerLabel(
  entry: Pick<GsapAnimationRegistryEntry, 'originalTiming'> | undefined,
  childData: Pick<GsapTimelineChildClip, 'childId' | 'label'>,
): string {
  const registered = entry?.originalTiming?.timelineChildren?.find(
    ({childId}) => childId === childData.childId,
  )
  return registered?.label ?? childData.label
}
