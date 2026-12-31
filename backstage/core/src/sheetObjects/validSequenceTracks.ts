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
  getSequenceStateFromSheet,
  mergeSequenceTrackMaps,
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
  const {objectKey} = template.address
  const variant = isSheetPropsObjectKey(objectKey)
    ? DEFAULT_SEQUENCE_VARIANT
    : sequenceVariant

  let lastInputs: unknown[] = []
  let lastTracks: ValidSequenceTracks = emptyArray as $IntentionalAny

  return prism((): ValidSequenceTracks => {
    // Any edit of the sheet ends up here, but only these parts of it matter
    const sheetState = val(template.pointerToSheetState)
    const tracksOf = (v: SequenceVariantId) =>
      getSequenceStateFromSheet(sheetState, v)?.tracksByObject?.[objectKey]
    const defaultTracks = tracksOf(DEFAULT_SEQUENCE_VARIANT)?.trackIdByPropPath
    const own =
      variant === DEFAULT_SEQUENCE_VARIANT ? undefined : tracksOf(variant)
    const inputs = [
      defaultTracks,
      own?.trackIdByPropPath,
      own?.unsequencedPropPaths,
      val(template.configPointer),
      template.getTransientPropPaths(),
      template.getStaticPropPaths(),
    ]
    if (
      inputs.length === lastInputs.length &&
      inputs.every((input, i) => input === lastInputs[i])
    ) {
      return lastTracks
    }
    lastInputs = inputs
    return (lastTracks = listValidSequenceTracks(
      template,
      mergeSequenceTrackMaps(defaultTracks, own?.trackIdByPropPath, variant),
      own?.unsequencedPropPaths,
    ))
  })
}

function listValidSequenceTracks(
  template: SheetObjectTemplate,
  trackMap: ReturnType<typeof mergeSequenceTrackMaps>,
  unsequencedPropPaths: PathToProp_Encoded[] | undefined,
): ValidSequenceTracks {
  const objectConfig = template.staticConfig
  const tracks: ValidSequenceTracks = []

  for (const [encodedPath, track] of Object.entries(trackMap)) {
    if (
      !track ||
      unsequencedPropPaths?.includes(encodedPath as PathToProp_Encoded)
    ) {
      continue
    }
    const pathToProp = parsePathToProp(encodedPath)
    if (!pathToProp || template.isNonSequencablePropPath(pathToProp)) continue

    const propConfig = getPropConfigByPath(objectConfig, pathToProp)
    if (!propConfig || !isPropConfSequencable(propConfig)) continue

    tracks.push({pathToProp, ...track})
  }
  if (tracks.length === 0) return emptyArray as $IntentionalAny
  if (tracks.length === 1) return tracks

  const mapping = getOrderingOfPropTypeConfig(objectConfig)
  const orderOf = new Map(
    tracks.map((t) => [t, mapping.get(JSON.stringify(t.pathToProp))!]),
  )
  return tracks.sort((a, b) => orderOf.get(a)! - orderOf.get(b)!)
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
