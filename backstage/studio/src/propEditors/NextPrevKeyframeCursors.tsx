import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {StudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import React from 'react'
import {PresenceFlag} from '@unseenco/backstage/studio/uiComponents/usePresence'
import usePresence from '@unseenco/backstage/studio/uiComponents/usePresence'
import {
  DIVERGED_FROM_SAVED_STATE_TITLE,
  KeyframeNav,
  KeyframeNavButton,
  KeyframeNavInline,
  PropStateMark,
} from './PropStateMark'

export type NearbyKeyframesControls = {
  prev?: Pick<Keyframe, 'position'> & {
    jump: VoidFn
    itemKey: StudioSheetItemKey
  }
  cur:
    | {type: 'on'; toggle: VoidFn; itemKey: StudioSheetItemKey}
    | {type: 'off'; toggle: VoidFn}
  next?: Pick<Keyframe, 'position'> & {
    jump: VoidFn
    itemKey: StudioSheetItemKey
  }
}

/** Legacy keyframe colours, still used by the sequencer's left column (phase 5). */
export const nextPrevCursorsTheme = {
  offColor: '#555',
  offDiamondColor: '#8a8a8a',
  offDiamondHoverColor: '#b0b0b0',
  onColor: '#e0c917',
}

/**
 * A sequenced prop's mark: the diamond (toggles a keyframe at the playhead),
 * with previous/next keyframe arrows. In Details they show while the mark is
 * hovered; `inline` keeps them beside it.
 */
const NextPrevKeyframeCursors: React.FC<
  NearbyKeyframesControls & {
    hasDivergedFromSavedState?: boolean
    /** A clip drives the prop, so its own keyframes can't be set here. */
    isLocked?: boolean
    inline?: boolean
  }
> = (props) => {
  const prevPresence = usePresence(props.prev?.itemKey)
  const curPresence = usePresence(
    props.cur?.type === 'on' ? props.cur.itemKey : undefined,
  )
  const nextPresence = usePresence(props.next?.itemKey)
  const isOn = props.cur.type === 'on'

  const Nav = props.inline ? KeyframeNavInline : KeyframeNav

  return (
    <Nav
      prev={
        <KeyframeNavButton
          dir="prev"
          onClick={props.prev?.jump}
          presencePrimary={prevPresence.flag === PresenceFlag.Primary}
          attrs={prevPresence.attrs}
        />
      }
      mark={
        <PropStateMark
          sequenced
          onKeyframe={isOn}
          changed={props.hasDivergedFromSavedState}
          action={props.isLocked ? undefined : 'toggle'}
          onClick={props.cur.toggle}
          label={
            props.isLocked
              ? undefined
              : isOn
                ? 'Remove keyframe'
                : 'Add keyframe at playhead'
          }
          tooltip={
            props.hasDivergedFromSavedState
              ? DIVERGED_FROM_SAVED_STATE_TITLE
              : undefined
          }
          presencePrimary={curPresence.flag === PresenceFlag.Primary}
          attrs={curPresence.attrs}
        />
      }
      next={
        <KeyframeNavButton
          dir="next"
          onClick={props.next?.jump}
          presencePrimary={nextPresence.flag === PresenceFlag.Primary}
          attrs={nextPresence.attrs}
        />
      }
    />
  )
}

export default NextPrevKeyframeCursors
