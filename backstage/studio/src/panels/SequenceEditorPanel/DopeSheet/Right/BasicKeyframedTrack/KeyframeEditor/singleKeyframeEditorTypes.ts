import type {Pointer} from '@unseenco/backstage/dataverse'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {TrackWithId} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/collectAggregateKeyframes'
import type {SequenceEditorTree_PrimitiveProp} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import type {
  DopeSheetSelection,
  SequenceEditorPanelLayout,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {StudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'

/**
 * One keyframe of a track, as the track's gestures, menus and popovers see
 * it (see `useKeyframeTrackGestures`).
 */
export type KeyframeInTrack = {
  index: number
  keyframe: Keyframe
  track: TrackWithId
  layoutP: Pointer<SequenceEditorPanelLayout>
  leaf: SequenceEditorTree_PrimitiveProp
  /** The selection, when this keyframe is part of it. */
  selection: undefined | DopeSheetSelection
}

/** What a keyframe's dot and the connector to its right draw. */
export type ISingleKeyframeEditorProps = {
  index: number
  keyframe: Keyframe
  /** The keyframe to the right, which the connector runs to. */
  next: Keyframe | undefined
  itemKey: StudioSheetItemKey
  layoutP: Pointer<SequenceEditorPanelLayout>
  isSelected: boolean
  /** The next keyframe is selected too, so the connector between them is. */
  nextIsSelected: boolean
  /** The keyframe's value popover is open. */
  isActive: boolean
  /** The connector's easing popover is open. */
  isConnectorOpen: boolean
}
