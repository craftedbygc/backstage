import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {val} from '@unseenco/backstage/dataverse'
import {
  isBackstageLiteStudio,
  isBackstageLiteStudioLocked,
} from './backstageLiteMode'

/** Why a prop is read-only in the `studio-lite` package, for its editor. */
export const LITE_READ_ONLY_REASON =
  'Animated with keyframes. Edit it in full Studio.'

/**
 * Whether Studio is in Lite mode and the page still plays keyframes on this
 * prop. That takes full core: core-lite has no tracks. Reactive.
 */
export const isAnimatedInLite = (
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
): boolean =>
  isBackstageLiteStudio() &&
  typeof getDeep(
    val(obj.template.getMapOfValidSequenceTracks_forStudio(variant)),
    path,
  ) === 'string'

/**
 * Whether a prop can't be edited because the `studio-lite` package has no
 * keyframe editing: a static value would be saved, but never show. Full Studio
 * with `mode: 'lite'` can still edit the keyframe at the playhead. Reactive.
 */
export const isReadOnlyInLite = (
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
): boolean =>
  isBackstageLiteStudioLocked() && isAnimatedInLite(obj, path, variant)
