import {
  DEFAULT_SEQUENCE_VARIANT,
  isObjectAssignedToSequenceVariant,
} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {
  WithoutSheetInstance,
  SheetAddress,
} from '@unseenco/backstage-shared/utils/addresses'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import {val} from '@unseenco/backstage/dataverse'

export function isObjectOverriddenInVariant(
  p: WithoutSheetInstance<SheetAddress>,
  variant: SequenceVariantId,
  objectKey: ObjectAddressKey,
): boolean {
  const studio = getStudio()
  if (!studio) {
    return variant === DEFAULT_SEQUENCE_VARIANT
  }

  const sheetState = val(
    studio.atomP.historic.coreByProject[p.projectId].sheetsById[p.sheetId],
  )

  return isObjectAssignedToSequenceVariant(sheetState, variant, objectKey)
}
