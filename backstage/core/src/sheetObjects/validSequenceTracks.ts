import type {
  PathToProp,
  PathToProp_Encoded,
} from '@unseenco/backstage-shared/utils/addresses'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import {emptyArray} from '@unseenco/backstage-shared/utils'
import type {
  $IntentionalAny,
  SerializableMap,
} from '@unseenco/backstage-shared/utils/types'
import {prism, val} from '@unseenco/backstage/dataverse'
import type {Prism} from '@unseenco/backstage/dataverse'
import logger from '@unseenco/backstage-shared/logger'
import {
  getPropConfigByPath,
  isPropConfSequencable,
} from '@unseenco/backstage-shared/propTypes/utils'
import {
  DEFAULT_SEQUENCE_VARIANT,
  mergeSequenceTrackMaps,
  valUnsequencedPropPathsForObject,
  valTrackIdByPropPathForObject,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import getOrderingOfPropTypeConfig from './getOrderingOfPropTypeConfig'
import isObjectEmpty from './isObjectEmpty'
import type SheetObjectTemplate from './SheetObjectTemplate'
import type {IPropPathToTrackIdTree} from './SheetObjectTemplate'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import {set, unset} from 'lodash-es'

export type ValidSequenceTracks = Array<{
  pathToProp: PathToProp
  trackId: SequenceTrackId
  trackVariant: SequenceVariantId
}>

/** See {@link SheetObjectTemplate.getArrayOfValidSequenceTracks}. */
export function createValidSequenceTracksPrism(
  template: SheetObjectTemplate,
  sequenceVariant: SequenceVariantId,
): Prism<ValidSequenceTracks> {
  return prism((): ValidSequenceTracks => {
    const effectiveSequenceVariant = isSheetPropsObjectKey(
      template.address.objectKey,
    )
      ? DEFAULT_SEQUENCE_VARIANT
      : sequenceVariant

    const pointerToSheetState =
      template.project.pointers.historic.sheetsById[template.address.sheetId]

    // Re-subscribe when variant overrides change (copies/clears per-variant tracks).
    val(pointerToSheetState.variantObjectOverrides)

    const defaultTrackIdByPropPath = valTrackIdByPropPathForObject(
      pointerToSheetState,
      DEFAULT_SEQUENCE_VARIANT,
      template.address.objectKey,
    )

    const variantTrackIdByPropPath =
      effectiveSequenceVariant === DEFAULT_SEQUENCE_VARIANT
        ? undefined
        : valTrackIdByPropPathForObject(
            pointerToSheetState,
            effectiveSequenceVariant,
            template.address.objectKey,
          )

    const mergedTrackMap = mergeSequenceTrackMaps(
      defaultTrackIdByPropPath,
      variantTrackIdByPropPath,
      effectiveSequenceVariant,
    )

    const unsequencedPropPaths =
      effectiveSequenceVariant === DEFAULT_SEQUENCE_VARIANT
        ? undefined
        : valUnsequencedPropPathsForObject(
            pointerToSheetState,
            effectiveSequenceVariant,
            template.address.objectKey,
          )
    const unsequencedPropPathSet = unsequencedPropPaths
      ? new Set(unsequencedPropPaths)
      : undefined

    if (Object.keys(mergedTrackMap).length === 0) {
      return emptyArray as $IntentionalAny
    }

    const arrayOfIds: Array<{
      pathToProp: PathToProp
      trackId: SequenceTrackId
      trackVariant: SequenceVariantId
    }> = []

    const objectConfig = val(template.configPointer)

    for (const [pathToPropInString, effectiveTrack] of Object.entries(
      mergedTrackMap,
    )) {
      if (!effectiveTrack) continue
      if (
        unsequencedPropPathSet?.has(pathToPropInString as PathToProp_Encoded)
      ) {
        continue
      }
      const {trackId, trackVariant} = effectiveTrack
      const pathToProp = parsePathToProp(pathToPropInString)
      if (!pathToProp) continue

      if (template.isNonSequencablePropPath(pathToProp)) continue

      const propConfig = getPropConfigByPath(objectConfig, pathToProp)

      const isSequencable = propConfig && isPropConfSequencable(propConfig)

      if (!isSequencable) continue

      arrayOfIds.push({pathToProp, trackId, trackVariant})
    }

    const mapping = getOrderingOfPropTypeConfig(objectConfig)

    arrayOfIds.sort((a, b) => {
      const pathToPropA = a.pathToProp
      const pathToPropB = b.pathToProp

      const indexA = mapping.get(JSON.stringify(pathToPropA))!
      const indexB = mapping.get(JSON.stringify(pathToPropB))!

      if (indexA > indexB) {
        return 1
      }

      return -1
    })

    if (arrayOfIds.length === 0) {
      return emptyArray as $IntentionalAny
    } else {
      return arrayOfIds
    }
  })
}

/** Turns the tracks into a tree of track ids that follows the props. */
export function createSequenceTracksMapPrism(
  tracksPrism: Prism<ValidSequenceTracks>,
): Prism<IPropPathToTrackIdTree> {
  return prism(() => {
    const map = {}
    for (const {pathToProp, trackId} of val(tracksPrism)) {
      set(map, pathToProp, trackId)
    }
    return map
  })
}

/** Removes the values of sequenced props, and any parent that empties. */
export function unsetSequencedProps(
  overrides: SerializableMap,
  tracks: ValidSequenceTracks,
): void {
  for (const {pathToProp} of tracks) {
    unset(overrides, pathToProp)
    // also unset the parent if it's empty, and so on
    let parentPath = pathToProp.slice(0, -1)
    while (parentPath.length > 0) {
      const parentValue = getDeep(overrides, parentPath)
      if (!isObjectEmpty(parentValue)) break
      unset(overrides, parentPath)
      parentPath = parentPath.slice(0, -1)
    }
  }
}

function parsePathToProp(
  pathToPropInString: string,
): undefined | Array<string | number> {
  try {
    const pathToProp = JSON.parse(pathToPropInString)
    return pathToProp
  } catch (e) {
    logger.warn(
      `property ${JSON.stringify(
        pathToPropInString,
      )} cannot be parsed. Skipping.`,
    )
    return undefined
  }
}
