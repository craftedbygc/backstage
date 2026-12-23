import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {normalizeGsapClipEase} from '@unseenco/backstage-shared/gsap/gsapClipTime'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import EasingEditor from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/EasingEditor'
import type {CubicBezierHandles} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/shared'
import {
  EASING_PRESETS,
  handlesFromCssCubicBezierArgs,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/shared'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import type {AbsolutePlacementBoxConstraints} from '@unseenco/backstage/studio/uiComponents/Popover/PopoverPositioner'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import React, {useState} from 'react'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {previewGsapClipsAtCurrentPlayhead} from './previewGsapClipsAtPlayhead'

type EasedClip = {
  sheetObject: SheetObject
  trackId: SequenceTrackId
  trackData: GsapClipTrack
  sequenceVariant: string
}

/** As the "linear" preset. */
const LINEAR: CubicBezierHandles = [0.5, 0.5, 0.5, 0.5]

/** The presets that stay between 0 and 1: no hold, and none that overshoot. */
const CLIP_EASING_PRESETS = EASING_PRESETS.filter(({value}) =>
  handlesFromCssCubicBezierArgs(value)?.every((v) => v >= 0 && v <= 1),
)

/** The popover that eases a whole GSAP or Anime.js clip. */
export function useGsapClipEasingPopover(
  /** `undefined` when there is no clip to ease (any more). */
  clip: EasedClip | undefined,
  getConstraints?: () => AbsolutePlacementBoxConstraints,
): ReturnType<typeof usePopover> {
  const popover = usePopover(
    () => ({
      debugName: 'GsapClipEasing',
      constraints: getConstraints?.(),
    }),
    () =>
      clip ? (
        <GsapClipEasingPopover {...clip} onRequestClose={popover.close} />
      ) : (
        <></>
      ),
  )
  return popover
}

const GsapClipEasingPopover: React.FC<
  EasedClip & {
    onRequestClose: (reason: string) => void
    /** Set by `PopoverPositioner`, which places the popover. */
    ref?: React.Ref<HTMLDivElement>
    style?: React.CSSProperties
  }
> = ({
  sheetObject,
  trackId,
  trackData,
  sequenceVariant,
  onRequestClose,
  ref,
  style,
}) => {
  // A linear clip saves no easing. Remember which linear handles are set, so they
  // don't jump when a drag crosses the diagonal.
  const [linearHandles, setLinearHandles] = useState(LINEAR)

  const applyEasing = (handles: CubicBezierHandles | null): CommitOrDiscard => {
    const ease = handles ?? LINEAR
    if (!normalizeGsapClipEase(ease)) setLinearHandles(ease)
    const transaction = getStudio().tempTransaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById.sequence.setGsapClipTrackEase(
        {...sheetObject.address, trackId, ease, sequenceVariant},
      )
    })
    previewGsapClipsAtCurrentPlayhead(sheetObject)
    return transaction
  }

  return (
    <BasicPopover ref={ref} style={style}>
      <EasingEditor
        title="Clip easing"
        range={[trackData.start, trackData.start + trackData.duration]}
        unit={isSheetInPageMode(sheetObject.sheet) ? '%' : 's'}
        easing={trackData.ease ?? linearHandles}
        presets={CLIP_EASING_PRESETS}
        clampValues
        applyEasing={applyEasing}
        onRequestClose={onRequestClose}
      />
    </BasicPopover>
  )
}
