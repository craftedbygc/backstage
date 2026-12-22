import type {InterpolationTriple} from '@unseenco/backstage/sequences/interpolationTripleAtPosition'
import interpolationTripleAtPosition from '@unseenco/backstage/sequences/interpolationTripleAtPosition'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import type {Pointer, Prism} from '@unseenco/backstage/dataverse'
import type {Interpolator, PropTypeConfig} from '@unseenco/backstage/propTypes'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import {pointerToSequenceTrackData} from '@unseenco/backstage/sequences/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage/sequences/sequenceVariants'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage/sequences/sequenceVariants'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import deepMergeWithCache from '@unseenco/backstage-shared/utils/deepMergeWithCache'
import type {
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import type SheetObject from './SheetObject'

type SheetObjectPropsValue = SerializableMap

/**
 * Remembers the result of the last call. The value of a keyframe only changes when the playhead moves to another
 * keyframe, so there is no need to sanitize it on every frame.
 */
function memoizeLast(
  fn: (value: SerializableValue) => $IntentionalAny,
): (value: SerializableValue) => $IntentionalAny {
  let hasRun = false
  let lastValue: SerializableValue
  let lastResult: $IntentionalAny
  return (value) => {
    if (!hasRun || value !== lastValue) {
      lastResult = fn(value)
      lastValue = value
      hasRun = true
    }
    return lastResult
  }
}

function trackIdToPrism(
  obj: SheetObject,
  trackId: SequenceTrackId,
  trackVariant: SequenceVariantId,
): Prism<InterpolationTriple | undefined> {
  const activeVariant = val(obj.sheet.effectiveActiveSequenceVariantD)
  const trackP = pointerToSequenceTrackData(
    obj.template.project.pointers.historic.sheetsById[obj.address.sheetId],
    trackVariant,
    obj.address.objectKey,
    trackId,
  )

  const timeD = obj.sheet.getSequence(activeVariant).positionPrism

  return interpolationTripleAtPosition(obj._internalUtilCtx, trackP, timeD)
}

function getSequencedValues(
  obj: SheetObject,
): Prism<Pointer<SheetObjectPropsValue>> {
  return prism(() => {
    const activeVariant = val(obj.sheet.effectiveActiveSequenceVariantD)
    const sequenceVariant = isSheetPropsObjectKey(obj.address.objectKey)
      ? DEFAULT_SEQUENCE_VARIANT
      : activeVariant

    const tracksToProcessD = prism.memo(
      'tracksToProcess',
      () => obj.template.getArrayOfValidSequenceTracks(sequenceVariant),
      [sequenceVariant],
    )

    const tracksToProcess = val(tracksToProcessD)
    const config = val(obj.template.configPointer)

    // `activeVariant` has to be here even if the tracks are the same, because it determines which sequence's
    // position we follow.
    const deps = [config, activeVariant, ...tracksToProcess]

    // The atom is filled by the effect below, so it must only be replaced when the effect re-runs.
    const valsAtom = prism.memo(
      'valsAtom',
      () => new Atom<SheetObjectPropsValue>({}),
      deps,
    )

    prism.effect(
      'processTracks',
      () => {
        const untaps: Array<() => void> = []

        for (const {trackId, pathToProp, trackVariant} of tracksToProcess) {
          if (obj.template.isNonSequencablePropPath(pathToProp)) continue

          const pr = trackIdToPrism(obj, trackId, trackVariant)
          const propConfig = getPropConfigByPath(
            config,
            pathToProp,
          )! as Extract<PropTypeConfig, {interpolate: $IntentionalAny}>

          const deserializeAndSanitize = propConfig.deserializeAndSanitize
          const interpolate =
            propConfig.interpolate! as Interpolator<$IntentionalAny>

          const valueP = pointerDeep(valsAtom.pointer, pathToProp)
          const sanitize = (value: SerializableValue) => {
            const sanitized = deserializeAndSanitize(value)
            return sanitized === undefined ? propConfig.default : sanitized
          }
          const sanitizeLeft = memoizeLast(sanitize)
          const sanitizeRight = memoizeLast(sanitize)

          // This runs on every frame for every sequenced prop, so avoid adding work to it.
          const updateSequenceValueFromItsPrism = () => {
            const triple = pr.getValue()

            if (!triple) {
              valsAtom.setByPointer(valueP, undefined)
            } else if (triple.right === undefined) {
              valsAtom.setByPointer(valueP, sanitizeLeft(triple.left))
            } else {
              valsAtom.setByPointer(
                valueP,
                interpolate(
                  sanitizeLeft(triple.left),
                  sanitizeRight(triple.right),
                  triple.progression,
                ),
              )
            }
          }
          const untap = pr.onStale(updateSequenceValueFromItsPrism)

          updateSequenceValueFromItsPrism()
          untaps.push(untap)
        }
        return () => {
          for (const untap of untaps) {
            untap()
          }
        }
      },
      deps,
    )

    return valsAtom.pointer
  })
}

export function mergeSequencedValuesIntoFinal(
  obj: SheetObject,
  base: SheetObjectPropsValue,
  withSeqsCache: WeakMap<object, WeakMap<object, object>>,
): SheetObjectPropsValue {
  const pointerToSequencedValuesD = prism.memo(
    'seq',
    () => getSequencedValues(obj),
    [],
  )
  const sequenced = val(val(pointerToSequencedValuesD))
  return deepMergeWithCache(base, sequenced, withSeqsCache)
}
