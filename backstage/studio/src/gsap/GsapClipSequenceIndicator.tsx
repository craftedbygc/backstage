import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import React from 'react'
import {PropStateMark} from '@unseenco/backstage/studio/propEditors/PropStateMark'
import {ANIMATION_LIBRARY_DISPLAY_NAMES} from '@unseenco/backstage-shared/animationLibraries/libraryNames'
import {addGsapClipAtPlayhead} from './addGsapClipAtPlayhead'
import {libraryOfSheetObject} from './GsapKindBadge'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import {isGsapScrollTriggerSheetObjectKey} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'
import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {
  readGsapClipIsOnSequence,
  removeGsapClipFromSequence,
} from './removeGsapClipFromSequence'

const GsapClipSequenceIndicator: React.FC<{sheetObject: SheetObject}> = ({
  sheetObject,
}) => {
  const onSequence = usePrism(() => {
    if (!isGsapSheetObjectKey(sheetObject.address.objectKey)) return false
    val(gsapStudioRegistryRevisionPointer)
    val(
      sheetObject.template.project.pointers.historic.sheetsById[
        sheetObject.address.sheetId
      ],
    )
    return readGsapClipIsOnSequence(sheetObject)
  }, [sheetObject])

  if (!isGsapSheetObjectKey(sheetObject.address.objectKey)) return null

  if (isGsapScrollTriggerSheetObjectKey(sheetObject.address.objectKey)) {
    return null
  }

  const name =
    ANIMATION_LIBRARY_DISPLAY_NAMES[libraryOfSheetObject(sheetObject)]
  const title = onSequence
    ? `Remove this ${name} animation from the sequence`
    : `Add this ${name} animation to the sequence at the playhead`

  return (
    <PropStateMark
      sequenced={onSequence}
      onKeyframe={onSequence}
      action={onSequence ? 'toggle' : 'sequence'}
      label={title}
      tooltip={title}
      onClick={() => {
        if (onSequence) {
          removeGsapClipFromSequence(sheetObject)
        } else {
          addGsapClipAtPlayhead(sheetObject)
        }
      }}
    />
  )
}

export default GsapClipSequenceIndicator
