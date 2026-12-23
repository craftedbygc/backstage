import type {
  BasicKeyframedTrack,
  Keyframe,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {ISingleKeyframeEditorProps} from './singleKeyframeEditorTypes'

/** Fields that affect dope-sheet dot/connector chrome; excludes animated {@link Keyframe.value}. */
export function keyframesEqualForDopeSheetChrome(
  a: Keyframe,
  b: Keyframe,
): boolean {
  return (
    a.id === b.id &&
    a.position === b.position &&
    a.type === b.type &&
    // The easing popover reads it from the row
    a.ease === b.ease &&
    a.connectedRight === b.connectedRight &&
    a.tweenLabel === b.tweenLabel
  )
}

export function basicKeyframedTracksEqualForDopeSheetChrome(
  a: BasicKeyframedTrack,
  b: BasicKeyframedTrack,
): boolean {
  if (a.keyframes.length !== b.keyframes.length) {
    return false
  }
  for (let i = 0; i < a.keyframes.length; i++) {
    if (!keyframesEqualForDopeSheetChrome(a.keyframes[i], b.keyframes[i])) {
      return false
    }
  }
  return true
}

export function singleKeyframeEditorPropsAreEqual(
  prev: ISingleKeyframeEditorProps,
  next: ISingleKeyframeEditorProps,
): boolean {
  if (
    prev.index !== next.index ||
    prev.layoutP !== next.layoutP ||
    prev.itemKey !== next.itemKey ||
    prev.isSelected !== next.isSelected ||
    prev.nextIsSelected !== next.nextIsSelected ||
    prev.isActive !== next.isActive ||
    prev.isConnectorOpen !== next.isConnectorOpen
  ) {
    return false
  }

  if (!keyframesEqualForDopeSheetChrome(prev.keyframe, next.keyframe)) {
    return false
  }

  if (prev.next !== next.next) {
    if (!prev.next || !next.next) return false
    if (!keyframesEqualForDopeSheetChrome(prev.next, next.next)) return false
  }

  return true
}
