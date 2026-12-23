import type SheetObjectTemplate from '@unseenco/backstage/sheetObjects/SheetObjectTemplate'
import type {Prism} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import {listSequenceClips} from './sequenceClips'
import type {SequenceClip} from './sequenceClips'
import type {SequenceVariantId} from './sequenceVariants'

/**
 * The clips that play on an object in a variant, by start. The array stays the
 * same until one of them changes, whatever else is edited on the sheet.
 */
export function getSequenceClipsOfObject(
  template: SheetObjectTemplate,
  variant: SequenceVariantId,
): Prism<SequenceClip[]> {
  return template._cache.get(`getSequenceClips:${variant}`, () =>
    prism(() => {
      const last = prism.ref<SequenceClip[]>('last', [])
      const next = listSequenceClips(
        val(template.pointerToSheetState),
        variant,
        template.address.objectKey,
      )
      const isSame =
        next.length === last.current.length &&
        next.every(
          ({clip, trackId}, i) =>
            clip === last.current[i].clip &&
            trackId === last.current[i].trackId,
        )
      return isSame ? last.current : (last.current = next)
    }),
  )
}
