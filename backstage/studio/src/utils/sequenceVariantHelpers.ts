// Studio UI reads core sequence-variant state via these helpers.
// Mutations belong in stateEditors.ts instead.
import {
  DEFAULT_SEQUENCE_VARIANT,
  getSequenceStateFromSheet,
  getSequenceVariantOwningTrackInSheetState,
  isObjectAssignedToSequenceVariant,
  valTracksByObjectForSheetVariant,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'

export {
  DEFAULT_SEQUENCE_VARIANT,
  getSequenceStateFromSheet,
  getSequenceVariantOwningTrackInSheetState,
  isObjectAssignedToSequenceVariant,
  valTracksByObjectForSheetVariant,
}
