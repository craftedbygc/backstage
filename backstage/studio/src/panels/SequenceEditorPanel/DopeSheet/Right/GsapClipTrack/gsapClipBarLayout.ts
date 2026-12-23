import {sequencerBarLayoutInScaledSpace} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/keyframeRowUI/sequencerBarLayout'

/** Left edge and width of a GSAP clip bar in dope-sheet scaled space (matches keyframe rows). */
export function gsapClipBarLayoutInScaledSpace(
  clip: {start: number; duration: number},
  scaledSpace: {
    fromUnitSpace: (u: number) => number
    leftPadding: number
  },
): {leftPx: number; widthPx: number} {
  return sequencerBarLayoutInScaledSpace(clip, scaledSpace)
}
