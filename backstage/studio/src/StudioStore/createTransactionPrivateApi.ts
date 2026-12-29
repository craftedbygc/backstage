import type {Pointer} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {isSheetObject} from '@unseenco/backstage-shared/instanceTypes'
import type {
  $FixMe,
  $IntentionalAny,
} from '@unseenco/backstage-shared/utils/types'
import {original} from 'immer'
import get from 'lodash-es/get'
import type {ITransactionPrivateApi} from './StudioStore'
import forEachPropDeep from '@unseenco/backstage-shared/utils/forEachDeep'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import {getPointerParts} from '@unseenco/backstage/dataverse'
import type {
  PropTypeConfig,
  PropTypeConfig_AllSimples,
  PropTypeConfig_Compound,
} from '@unseenco/backstage/propTypes'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import deepEqual from 'fast-deep-equal'
import {
  getPropConfigByPath,
  propTypeConfigPersists,
} from '@unseenco/backstage-shared/propTypes/utils'
import {cloneDeepSerializableAndPrune} from '@unseenco/backstage/studio/utils/cloneDeepSerializableAndPrune'
import userReadableTypeOfValue from '@unseenco/backstage-shared/utils/userReadableTypeOfValue'
import {
  DEFAULT_SEQUENCE_VARIANT,
  getStaticOverridesUnderVariant,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  getStaticEditAddress,
  sharedAddressOf,
  storedStaticValue,
} from '@unseenco/backstage/studio/utils/sharedProps'
import {isBackstageLiteStudioLocked} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {isReadOnlyInLite} from '@unseenco/backstage/studio/utils/liteAnimatedProps'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {
  isDrivenByClip,
  withoutAddedByClips,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'

/**
 * TODO replace with {@link iteratePropType}
 */
function forEachDeepSimplePropOfCompoundProp(
  propType: PropTypeConfig_Compound<$IntentionalAny>,
  path: Array<string | number>,
  callback: (
    propType: PropTypeConfig_AllSimples,
    path: Array<string | number>,
  ) => void,
) {
  for (const [key, subType] of Object.entries(propType.props)) {
    if (subType.type === 'compound') {
      forEachDeepSimplePropOfCompoundProp(subType, [...path, key], callback)
    } else if (subType.type === 'enum') {
      throw new Error(`Not yet implemented`)
    } else {
      callback(subType, [...path, key])
    }
  }
}

/**
 * A prop that can't be edited keeps what is saved for it: see `isDrivenByClip`
 * and `isReadOnlyInLite`.
 */
const isLocked = (obj: SheetObject, path: PathToProp) => {
  if (obj.template.isNonSequencablePropPath(path)) return false
  const variant = getStudioActiveSequenceVariant(obj.sheet.address)
  return isBackstageLiteStudioLocked()
    ? isReadOnlyInLite(obj, path, variant)
    : isDrivenByClip(obj, path, variant, getStudioSequence(obj.sheet).position)
}

export default function createTransactionPrivateApi(
  ensureRunning: () => void,
  stateEditors: ITransactionPrivateApi['stateEditors'],
  drafts: ITransactionPrivateApi['drafts'],
  opts?: {undoable?: boolean},
): ITransactionPrivateApi {
  const isUndoable = opts?.undoable !== false
  return {
    set: (pointer, value) => {
      ensureRunning()
      const _value = cloneDeepSerializableAndPrune(value)
      if (typeof _value === 'undefined') return

      const {root, path} = getPointerParts(pointer as Pointer<$FixMe>)
      if (isSheetObject(root)) {
        const propConfig = getPropConfigByPath(root.template.staticConfig, path)

        if (!propConfig) {
          throw new Error(
            `Object ${
              root.address.objectKey
            } does not have a prop at ${JSON.stringify(path)}`,
          )
        }

        // if (isPropConfigComposite(propConfig)) {
        //   propConfig.validate(_value)
        // } else {

        //   propConfig.validate(_value)
        // }

        const setStaticOrKeyframeProp = <T>(
          valueToShow: T,
          propConfig: PropTypeConfig_AllSimples,
          path: PathToProp,
        ) => {
          if (valueToShow === undefined || valueToShow === null) {
            return
          }
          if (isUndoable && isLocked(root, path)) return
          root.unsetVisitorValue(path)
          const isTransient = root.template.isTransientPropPath(path)
          const isStatic = root.template.isStaticPropPath(path)

          let value: T = valueToShow
          if (!isBackstageLiteStudioLocked()) {
            // An `add` clip goes on top of what is saved here.
            if (!isTransient && !isStatic && isUndoable) {
              value = withoutAddedByClips(
                root,
                path,
                getStudioActiveSequenceVariant(root.sheet.address),
                getStudioSequence(root.sheet).position,
                valueToShow,
              ) as T
            }
          }

          const deserialized = cloneDeepSerializableAndPrune(
            propConfig.deserializeAndSanitize(value),
          )
          if (deserialized === undefined) {
            throw new Error(
              `Invalid value ${userReadableTypeOfValue(
                value,
              )} for object.props${path
                .map((key) => `[${JSON.stringify(key)}]`)
                .join('')} is invalid`,
            )
          }

          const defaultValue = getDeep(
            root.template.getDefaultValues().getValue(),
            path,
          )

          const propAddress = {...root.address, pathToProp: path}

          if (!propTypeConfigPersists(propConfig)) {
            root.setSessionOverride(path, deserialized)
            return
          }

          const setStaticOverride = (
            setFn: typeof stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.setValueOfPrimitiveProp,
            unsetFn: typeof stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.unsetValueOfPrimitiveProp,
            args: Parameters<
              typeof stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.unsetValueOfPrimitiveProp
            >[0],
          ) => {
            // Unsetting a value only makes it fall back to what's underneath:
            // the default variant's value on a non-default variant, else the
            // prop default.
            const underneath = getStaticOverridesUnderVariant(
              drafts.historic.coreByProject[root.address.projectId]?.sheetsById[
                root.address.sheetId
              ],
              args.sequenceVariant ?? DEFAULT_SEQUENCE_VARIANT,
              root.address.objectKey,
            )
            const underneathValue = getDeep(underneath ?? {}, path)
            const valueBelow =
              underneathValue === undefined
                ? defaultValue
                : (propConfig.deserializeAndSanitize(underneathValue) ??
                  defaultValue)
            const equalsValueBelow =
              valueBelow !== undefined && deepEqual(deserialized, valueBelow)

            if (equalsValueBelow) {
              unsetFn(args)
            } else {
              setFn({...args, value: value as $FixMe})
            }
          }

          const setHistoricStaticOverride = (
            activeVariant: SequenceVariantId,
          ) => {
            const {byObject} =
              stateEditors.coreByProject.historic.sheetsById.staticOverrides

            const sheetsById =
              drafts.historic.coreByProject[root.address.projectId]?.sheetsById
            const target = getStaticEditAddress(
              root,
              path,
              sheetsById,
              activeVariant,
            )

            if (!root.template.isSharedPropPath(path)) {
              setStaticOverride(
                byObject.setValueOfPrimitiveProp,
                byObject.unsetValueOfPrimitiveProp,
                {...propAddress, sequenceVariant: target.sequenceVariant},
              )
              return
            }

            // Once there's a value here, it stays, whatever it's set to: on a
            // sheet it's what keeps the sheet from following the shared value,
            // and a shared one can sit on top of different defaults.
            if (storedStaticValue(sheetsById, target, path) === undefined) {
              const layersBelow = [
                {...target, sequenceVariant: DEFAULT_SEQUENCE_VARIANT},
                sharedAddressOf(root.template)!,
              ]
              const stored = layersBelow
                .map((a) => storedStaticValue(sheetsById, a, path))
                .find((v) => v !== undefined)
              const below =
                stored === undefined
                  ? defaultValue
                  : (propConfig.deserializeAndSanitize(stored) ?? defaultValue)
              if (deepEqual(deserialized, below)) return
            }
            byObject.setValueOfPrimitiveProp({
              ...target,
              pathToProp: path,
              value: value as $FixMe,
            })
          }

          if (isTransient) {
            setStaticOverride(
              stateEditors.coreByProject.ahistoric.sheetsById.staticOverrides
                .byObject.setValueOfPrimitiveProp,
              stateEditors.coreByProject.ahistoric.sheetsById.staticOverrides
                .byObject.unsetValueOfPrimitiveProp,
              propAddress,
            )
          } else if (isStatic) {
            const activeVariant = getStudioActiveSequenceVariant(
              root.sheet.address,
            )
            setHistoricStaticOverride(activeVariant)
          } else if (isUndoable) {
            const activeVariant = getStudioActiveSequenceVariant(
              root.sheet.address,
            )
            if (isBackstageLiteStudioLocked()) {
              setHistoricStaticOverride(activeVariant)
            } else {
              const sequenceTracksTree = root.template
                .getMapOfValidSequenceTracks_forStudio(activeVariant)
                .getValue()

              const trackId = get(sequenceTracksTree, path) as $FixMe as
                SequenceTrackId | undefined

              if (typeof trackId === 'string') {
                const trackVariant =
                  root.template.getSequenceVariantOwningTrack(
                    trackId,
                    activeVariant,
                  ) ?? activeVariant
                const seq = getStudioSequence(root.sheet)
                seq.position = seq.closestGridPosition(seq.position)
                stateEditors.coreByProject.historic.sheetsById.sequence.setKeyframeAtPosition(
                  {
                    ...propAddress,
                    trackId,
                    position: seq.position,
                    value: value as $FixMe,
                    snappingFunction: seq.closestGridPosition,
                    type: 'bezier',
                    sequenceVariant: trackVariant,
                  },
                )
              } else {
                setHistoricStaticOverride(activeVariant)
              }
            }
          } else {
            setStaticOverride(
              stateEditors.coreByProject.ahistoric.sheetsById.staticOverrides
                .byObject.setValueOfPrimitiveProp,
              stateEditors.coreByProject.ahistoric.sheetsById.staticOverrides
                .byObject.unsetValueOfPrimitiveProp,
              propAddress,
            )
          }
        }

        if (propConfig.type === 'compound') {
          const pathToTopPointer = getPointerParts(
            pointer as $IntentionalAny,
          ).path

          const lengthOfTopPointer = pathToTopPointer.length
          // If we are dealing with a compound prop, we recurse through its
          // nested properties.
          forEachDeepSimplePropOfCompoundProp(
            propConfig,
            pathToTopPointer,
            (primitivePropConfig, pathToProp) => {
              const pathToPropInProvidedValue =
                pathToProp.slice(lengthOfTopPointer)

              const v = getDeep(_value as {}, pathToPropInProvidedValue)
              if (typeof v !== 'undefined') {
                setStaticOrKeyframeProp(v, primitivePropConfig, pathToProp)
              } else {
                throw new Error(
                  `Property object.props${pathToProp
                    .map((key) => `[${JSON.stringify(key)}]`)
                    .join('')} is required but not provided`,
                )
              }
            },
          )
        } else if (propConfig.type === 'enum') {
          throw new Error(`Enums aren't implemented yet`)
        } else {
          setStaticOrKeyframeProp(_value, propConfig, path)
        }
      } else {
        throw new Error(
          'Only setting props of SheetObject-s is supported in a transaction so far',
        )
      }
    },
    unset: (pointer) => {
      ensureRunning()
      const {root, path} = getPointerParts(pointer as Pointer<$FixMe>)
      if (isSheetObject(root)) {
        const defaultValue = getDeep(
          root.template.getDefaultValues().getValue(),
          path,
        )

        const propConfig = getPropConfigByPath(
          root.template.staticConfig,
          path,
        ) as PropTypeConfig

        const unsetStaticOrKeyframeProp = <T>(value: T, path: PathToProp) => {
          if (isUndoable && isLocked(root, path)) return
          root.unsetVisitorValue(path)
          const propAddress = {...root.address, pathToProp: path}
          const isTransient = root.template.isTransientPropPath(path)
          const isStatic = root.template.isStaticPropPath(path)

          if (propConfig && !propTypeConfigPersists(propConfig)) {
            root.unsetSessionOverride(path)
            return
          }

          const unsetHistoricStaticOverride = (
            activeVariant: SequenceVariantId,
          ) => {
            stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.unsetValueOfPrimitiveProp(
              {
                ...getStaticEditAddress(
                  root,
                  path,
                  drafts.historic.coreByProject[root.address.projectId]
                    ?.sheetsById,
                  activeVariant,
                ),
                pathToProp: path,
              },
            )
          }

          if (isTransient) {
            stateEditors.coreByProject.ahistoric.sheetsById.staticOverrides.byObject.unsetValueOfPrimitiveProp(
              propAddress,
            )
          } else if (isStatic) {
            const activeVariant = getStudioActiveSequenceVariant(
              root.sheet.address,
            )
            unsetHistoricStaticOverride(activeVariant)
          } else if (isUndoable) {
            const activeVariant = getStudioActiveSequenceVariant(
              root.sheet.address,
            )
            if (isBackstageLiteStudioLocked()) {
              if (propConfig !== undefined) {
                unsetHistoricStaticOverride(activeVariant)
              }
            } else {
              const sequenceTracksTree = root.template
                .getMapOfValidSequenceTracks_forStudio(activeVariant)
                .getValue()

              const trackId = get(sequenceTracksTree, path) as $FixMe as
                SequenceTrackId | undefined

              if (typeof trackId === 'string') {
                const trackVariant =
                  root.template.getSequenceVariantOwningTrack(
                    trackId,
                    activeVariant,
                  ) ?? activeVariant
                stateEditors.coreByProject.historic.sheetsById.sequence.unsetKeyframeAtPosition(
                  {
                    ...propAddress,
                    trackId,
                    position: getStudioSequence(root.sheet)
                      .positionSnappedToGrid,
                    sequenceVariant: trackVariant,
                  },
                )
              } else if (propConfig !== undefined) {
                unsetHistoricStaticOverride(activeVariant)
              }
            }
          } else {
            stateEditors.coreByProject.ahistoric.sheetsById.staticOverrides.byObject.unsetValueOfPrimitiveProp(
              propAddress,
            )
          }
        }

        if (propConfig.type === 'compound') {
          forEachPropDeep(
            defaultValue,
            (v, pathToProp) => {
              unsetStaticOrKeyframeProp(v, pathToProp)
            },
            getPointerParts(pointer).path,
          )
        } else {
          unsetStaticOrKeyframeProp(defaultValue, path)
        }
      } else {
        throw new Error(
          'Only setting props of SheetObject-s is supported in a transaction so far',
        )
      }
    },
    get drafts() {
      ensureRunning()
      return drafts
    },
    get stateEditors() {
      return stateEditors
    },
    original,
  }
}
