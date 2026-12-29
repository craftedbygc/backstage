import {val} from '@unseenco/backstage/dataverse'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import {openInEditorMenuItems} from '@unseenco/backstage/studio/devServer/openInEditor'
import {getGsapStudioOutlineMenuItems} from '@unseenco/backstage/studio/gsap/gsapOutlineMenuItems'
import {getCopyPasteMenuItems} from '@unseenco/backstage/studio/propEditors/copyPasteValues'
import {getObjectResetMenuItems} from '@unseenco/backstage/studio/propEditors/objectResetMenuItems'
import {getAddClipMenuItems} from '@unseenco/backstage/studio/sequenceClips/addClipRequest'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {getCreatedObjectMenuItems, getVariantMenuItems} from './objectMenuItems'
import type {ObjectRow} from './outlineMultiSelect'

/** The menu of one object's row, in the outline and the single pane. Reactive. */
export function getObjectRowMenuItems(row: ObjectRow): ContextMenuItem[] {
  const {object, variant} = row
  const {projectId, sheetId, objectKey} = object.address
  if (!isBackstageLiteStudio() && isGsapSheetObjectKey(objectKey)) {
    val(gsapStudioRegistryRevisionPointer)
    val(object.template.project.pointers.historic.sheetsById[sheetId])
  }

  return [
    ...(isBackstageLiteStudio()
      ? []
      : [
          ...getGsapStudioOutlineMenuItems(object),
          ...getAddClipMenuItems(object, variant),
        ]),
    ...getObjectResetMenuItems(object, variant),
    ...getCopyPasteMenuItems(object),
    ...openInEditorMenuItems(projectId, {sheetId, objectKey}),
    ...getVariantMenuItems([row]),
    ...getCreatedObjectMenuItems([object]),
  ]
}
