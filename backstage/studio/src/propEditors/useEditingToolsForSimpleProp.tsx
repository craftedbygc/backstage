import get from 'lodash-es/get'
import React, {useContext} from 'react'
import type {Prism, Pointer} from '@unseenco/backstage/dataverse'
import {getPointerParts, prism, val} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type Scrub from '@unseenco/backstage/studio/Scrub'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import {usePrismInstance} from '@unseenco/backstage/react'
import type {
  $IntentionalAny,
  SerializablePrimitive as SerializablePrimitive,
} from '@unseenco/backstage-shared/utils/types'
import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import {isPropConfSequencable} from '@unseenco/backstage-shared/propTypes/utils'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import DefaultOrStaticValueIndicator from './DefaultValueIndicator'
import {
  getPropValueSource,
  getStaticEditAddress,
  resetPropToDefault,
  storedStaticValue,
} from '@unseenco/backstage/studio/utils/sharedProps'
import type {PropValueSource} from '@unseenco/backstage/studio/utils/sharedProps'
import {getPropClipNote} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import type {PropClipNote} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {getDrivenPropMenuItems} from '@unseenco/backstage/studio/sequenceClips/drivenPropMenuItems'
import {getSharedMenuItems} from './sharedMenuItems'
import {makePropSequenced, makePropStatic} from './propEdits'
import {CommonPropsContext} from './commonProps/CommonPropsContext'
import type {NearbyKeyframes} from './getNearbyKeyframesOfTrack'
import {getNearbyKeyframesOfTrack} from './getNearbyKeyframesOfTrack'
import type {NearbyKeyframesControls} from './NextPrevKeyframeCursors'
import NextPrevKeyframeCursors from './NextPrevKeyframeCursors'
import type {
  Asset,
  File as AssetFile,
} from '@unseenco/backstage-shared/utils/assets'
import {
  getStudioActiveSequenceVariant,
  getStudioEditedSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {propHasDivergedFromSavedState} from './propHasDivergedFromSavedState'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import {
  propCanRevertToSavedState,
  revertPropToSavedState,
} from './revertPropToSavedState'
import {
  getSequenceStateFromSheet,
  getVariantOwnStaticOverridesByObject,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {
  LITE_READ_ONLY_REASON,
  isReadOnlyInLite,
} from '@unseenco/backstage/studio/utils/liteAnimatedProps'

interface EditingToolsCommon<T> {
  value: T
  beingScrubbed: boolean
  contextMenuItems: Array<ContextMenuItem>
  /** e.g. `< • >` or `<   >` for {@link EditingToolsSequenced} */
  controlIndicators: React.ReactElement
  /** Set for props of a shared object (`sheet.object(..., {shared})`). */
  valueSource?: PropValueSource
  /**
   * Set while an animation clip drives the prop, or adds to it, and for a prop
   * with keyframes in Studio Lite on full core. A driven one (`replace`) can't
   * be edited, and setting it does nothing.
   */
  clipNote?: Omit<PropClipNote, 'source'>
  /** It is a prop of several objects, whose values differ. */
  mixed?: boolean
  /** Differs from the saved state. */
  hasDiverged: boolean
  /** Which menu items do something. */
  can: PropAbilities

  temporarilySetValue(v: T): void
  discardTemporaryValue(): void
  permanentlySetValue(v: T): void
  /** Only for several objects: see `IEditingTools`. */
  temporarilyChangeEach?(change: (v: T) => T): void
  permanentlyChangeEach?(change: (v: T) => T): void

  getAssetUrl: (asset: Asset | AssetFile) => string | undefined
  createAsset(asset: File): Promise<string | null>
}

export type PropAbilities = {
  reset: boolean
  revert: boolean
  makeStatic: boolean
  sequence: boolean
}

interface EditingToolsDefault<T> extends EditingToolsCommon<T> {
  type: 'Default'
  shade: Shade
}

interface EditingToolsStatic<T> extends EditingToolsCommon<T> {
  type: 'Static'
  shade: Shade
}

interface EditingToolsSequenced<T> extends EditingToolsCommon<T> {
  type: 'Sequenced'
  shade: Shade
  /** based on the position of the playhead */
  nearbyKeyframes: NearbyKeyframes
}

export type EditingTools<T> =
  EditingToolsDefault<T> | EditingToolsStatic<T> | EditingToolsSequenced<T>

const cache = new WeakMap<{}, Prism<EditingTools<$IntentionalAny>>>()

/**
 * Note: we're able to get `obj` and `propConfig` from `pointerToProp`,
 * so the only reason they're still in the arguments list is that
 */
function createPrism<T extends SerializablePrimitive>(
  pointerToProp: Pointer<T>,
  obj: SheetObject,
  propConfig: PropTypeConfig_AllSimples,
): Prism<EditingTools<T>> {
  return prism(() => {
    const pathToProp = getPointerParts(pointerToProp).path
    const isTransient = obj.template.isTransientPropPath(pathToProp)
    const isStatic = obj.template.isStaticPropPath(pathToProp)
    const isNonSequencable = isStatic || isTransient

    // Much of what follows depends on the whole object or project. `stableVal`
    // keeps an edit to one prop from re-rendering the editors of all the others.
    const final = stableVal(
      'final',
      () => obj.getValueByPointer(pointerToProp) as T,
      [],
    )

    const editPropValue = prism.memo(
      'editPropValue',
      () => {
        let currentScrub: Scrub | null = null

        return {
          temporarilySetValue(v: T): void {
            if (!currentScrub) {
              currentScrub = getStudio()!.scrub()
            }
            currentScrub.capture((api) => {
              api.set(pointerToProp, v)
            })
          },
          discardTemporaryValue(): void {
            if (currentScrub) {
              currentScrub.discard()
              currentScrub = null
            }
          },
          permanentlySetValue(v: T): void {
            if (currentScrub) {
              currentScrub.capture((api) => {
                api.set(pointerToProp, v)
              })
              currentScrub.commit()
              currentScrub = null
            } else {
              getStudio()!.transaction((api) => {
                api.set(pointerToProp, v)
              })
            }
          },
        }
      },
      [],
    )

    // Studio's asset storage arrives after the project's state. Until then there
    // is no URL to show, and the editors render again once there is one.
    const hasAssetStorage = val(obj.sheet.project.hasStudioAssetStorageP)
    const editAssets = prism.memo(
      'editAssets',
      () => ({
        createAsset: (asset: File): Promise<string | null> =>
          obj.sheet.project.assetStorage.createAsset(asset),
        getAssetUrl: (asset: Asset | AssetFile) =>
          hasAssetStorage && asset.id
            ? obj.sheet.project.assetStorage.getAssetUrl(asset.id)
            : undefined,
      }),
      [hasAssetStorage],
    )

    const beingScrubbed =
      val(
        get(
          getStudio()!.atomP.ephemeral.projects.stateByProjectId[
            obj.address.projectId
          ].stateBySheetId[obj.address.sheetId].stateByObjectKey[
            obj.address.objectKey
          ].valuesBeingScrubbed,
          getPointerParts(pointerToProp).path,
        ),
      ) === true

    const contextMenuItems: ContextMenuItem[] = []

    const common: Omit<EditingToolsCommon<T>, 'hasDiverged' | 'can'> = {
      ...editPropValue,
      ...editAssets,
      value: final,
      beingScrubbed,
      contextMenuItems,
      controlIndicators: <></>,
      valueSource: stableVal(
        'valueSource',
        () =>
          getPropValueSource(
            obj,
            pathToProp,
            getStudioActiveSequenceVariant(obj.sheet.address),
          ),
        [],
      ),
      clipNote: isBackstageLiteStudio()
        ? stableVal(
            'liteNote',
            () =>
              isReadOnlyInLite(
                obj,
                pathToProp,
                getStudioActiveSequenceVariant(obj.sheet.address),
              )
                ? {mode: 'replace' as const, label: LITE_READ_ONLY_REASON}
                : undefined,
            [],
          )
        : stableVal(
            'clipNote',
            () =>
              getPropClipNote(
                obj,
                pathToProp,
                getStudioActiveSequenceVariant(obj.sheet.address),
              ),
            [],
          ),
    }

    // Nothing in the menu changes a driven prop. It can still be reverted.
    const isLocked = common.clipNote?.mode === 'replace'
    if (!isBackstageLiteStudio() && isLocked) {
      contextMenuItems.push(
        ...getDrivenPropMenuItems(
          obj,
          propConfig,
          pathToProp,
          getStudioActiveSequenceVariant(obj.sheet.address),
        ),
      )
    }

    const isSequencable = isPropConfSequencable(propConfig)

    if (!isBackstageLiteStudio() && isSequencable) {
      const activeVariant = getStudioActiveSequenceVariant(obj.sheet.address)
      const possibleSequenceTrackId = stableVal(
        'possibleSequenceTrackId',
        () =>
          getDeep(
            val(
              obj.template.getMapOfValidSequenceTracks_forStudio(activeVariant),
            ),
            pathToProp,
          ),
        [activeVariant],
      )

      const isSequenced = typeof possibleSequenceTrackId === 'string'

      if (isSequenced) {
        const sequenceTrackId = possibleSequenceTrackId as SequenceTrackId
        const trackVariant =
          obj.template.getSequenceVariantOwningTrack(
            sequenceTrackId,
            activeVariant,
          ) ?? activeVariant

        if (!isLocked) {
          contextMenuItems.push({
            type: 'normal',
            label: 'Make static',
            callback: () => {
              getStudio()!.transaction(({stateEditors}) => {
                makePropStatic(stateEditors, obj, pathToProp, activeVariant)
              })
            },
          })
        }

        const canRevert = propCanRevertToSavedState(obj, pathToProp, {
          sequenceVariant: activeVariant,
        })
        if (canRevert) {
          contextMenuItems.push({
            type: 'normal',
            label: 'Revert to saved value',
            forVisitors: true,
            callback: () => {
              getStudio()!.transaction(({stateEditors}) => {
                revertPropToSavedState(
                  stateEditors,
                  obj,
                  pathToProp,
                  propConfig,
                  {sequenceVariant: activeVariant},
                )
              })
            },
          })
        }

        const nearbyKeyframes = prism.sub(
          'lcr',
          (): NearbyKeyframes => {
            const sheetState = val(
              obj.template.project.pointers.historic.sheetsById[
                obj.address.sheetId
              ],
            )
            const track = getSequenceStateFromSheet(sheetState, trackVariant)
              ?.tracksByObject[obj.address.objectKey]?.trackData[
              sequenceTrackId
            ]
            const sequencePosition = val(
              getStudioSequence(obj.sheet).positionPrism,
            )
            return getNearbyKeyframesOfTrack(
              obj,
              track?.type === 'BasicKeyframedTrack'
                ? {
                    data: track,
                    id: sequenceTrackId,
                    sheetObject: obj,
                  }
                : undefined,
              sequencePosition,
            )
          },
          [sequenceTrackId, activeVariant, trackVariant],
        )

        let shade: Shade

        if (common.beingScrubbed) {
          shade = 'Sequenced_OnKeyframe_BeingScrubbed'
        } else {
          if (nearbyKeyframes.cur) {
            shade = 'Sequenced_OnKeyframe'
          } else if (nearbyKeyframes.prev?.kf.connectedRight === true) {
            shade = 'Sequenced_BeingInterpolated'
          } else {
            shade = 'Sequened_NotBeingInterpolated'
          }
        }

        const toggle = () => {
          if (nearbyKeyframes.cur) {
            getStudio()!.transaction((api) => {
              api.unset(pointerToProp)
            })
          } else {
            getStudio()!.transaction((api) => {
              api.set(pointerToProp, common.value)
            })
          }
        }
        const controls: NearbyKeyframesControls = {
          cur: nearbyKeyframes.cur
            ? {
                type: 'on',
                itemKey: nearbyKeyframes.cur.itemKey,
                toggle,
              }
            : {
                type: 'off',
                toggle,
              },
          prev:
            nearbyKeyframes.prev !== undefined
              ? {
                  itemKey: nearbyKeyframes.prev.itemKey,
                  position: nearbyKeyframes.prev.kf.position,
                  jump: () => {
                    getStudioSequence(obj.sheet).position =
                      nearbyKeyframes.prev!.kf.position
                  },
                }
              : undefined,
          next:
            nearbyKeyframes.next !== undefined
              ? {
                  itemKey: nearbyKeyframes.next.itemKey,
                  position: nearbyKeyframes.next.kf.position,
                  jump: () => {
                    getStudioSequence(obj.sheet).position =
                      nearbyKeyframes.next!.kf.position
                  },
                }
              : undefined,
        }

        const sequencePosition = val(getStudioSequence(obj.sheet).positionPrism)

        const hasDivergedFromSavedState = propHasDivergedFromSavedState(
          obj,
          pathToProp,
          {
            sequenceTrackId,
            trackVariant,
            sequencePosition,
          },
        )

        const nextPrevKeyframeCursors = (
          <NextPrevKeyframeCursors
            {...controls}
            hasDivergedFromSavedState={hasDivergedFromSavedState}
            isLocked={isLocked}
          />
        )

        const ret: EditingToolsSequenced<T> = {
          ...common,
          type: 'Sequenced',
          hasDiverged: hasDivergedFromSavedState,
          can: {
            reset: false,
            revert: canRevert,
            makeStatic: !isLocked,
            sequence: false,
          },
          shade,
          nearbyKeyframes,
          controlIndicators: nextPrevKeyframeCursors,
        }

        return ret
      }
    }

    const activeVariant = getStudioActiveSequenceVariant(obj.sheet.address)
    const {hasStaticOverride, hasOwnStaticOverride, canRevert, hasDiverged} =
      stableVal(
        'staticState',
        () => {
          const sheetsById = val(
            obj.template.project.pointers.historic.sheetsById,
          )
          const ownStaticOverrides =
            getVariantOwnStaticOverridesByObject(
              sheetsById?.[obj.address.sheetId],
              getStudioEditedSequenceVariant(obj),
            )?.[obj.address.objectKey] ?? {}
          const editAddress = getStaticEditAddress(
            obj,
            pathToProp,
            sheetsById,
            activeVariant,
          )

          return {
            hasStaticOverride:
              getDeep(
                val(obj.template.getStaticValues(activeVariant)),
                pathToProp,
              ) !== undefined ||
              getDeep(val(obj.template.getSharedStaticValues()), pathToProp) !==
                undefined,
            hasOwnStaticOverride:
              getDeep(ownStaticOverrides, pathToProp) !== undefined ||
              storedStaticValue(sheetsById, editAddress, pathToProp) !==
                undefined,
            canRevert: propCanRevertToSavedState(obj, pathToProp, {
              sequenceVariant: activeVariant,
            }),
            hasDiverged: propHasDivergedFromSavedState(obj, pathToProp),
          }
        },
        [activeVariant],
      )

    const can: PropAbilities = {
      reset: hasOwnStaticOverride && !isLocked,
      revert: canRevert,
      makeStatic: false,
      sequence:
        !isBackstageLiteStudio() &&
        isSequencable &&
        !isNonSequencable &&
        !isLocked,
    }

    if (can.reset) {
      contextMenuItems.push({
        type: 'normal',
        label: 'Reset to default',
        forVisitors: true,
        callback: () => {
          getStudio()!.transaction(({stateEditors}) => {
            resetPropToDefault(stateEditors, obj, pathToProp, activeVariant)
          })
        },
      })
    }

    if (canRevert) {
      contextMenuItems.push({
        type: 'normal',
        label: 'Revert to saved value',
        forVisitors: true,
        callback: () => {
          getStudio()!.transaction(({stateEditors}) => {
            revertPropToSavedState(stateEditors, obj, pathToProp, propConfig, {
              sequenceVariant: activeVariant,
            })
          })
        },
      })
    }

    contextMenuItems.push(
      ...getSharedMenuItems(obj, propConfig, pathToProp, activeVariant),
    )

    if (!isBackstageLiteStudio() && can.sequence) {
      contextMenuItems.push({
        type: 'normal',
        label: 'Sequence',
        callback: () => {
          getStudio()!.transaction(({stateEditors}) => {
            makePropSequenced(
              stateEditors,
              obj,
              pathToProp,
              activeVariant,
              propConfig,
            )
          })
        },
      })
    }

    if (hasStaticOverride) {
      const ret: EditingToolsStatic<T> = {
        ...common,
        type: 'Static',
        hasDiverged,
        can,
        shade: common.beingScrubbed ? 'Static_BeingScrubbed' : 'Static',
        controlIndicators: (
          <DefaultOrStaticValueIndicator
            hasStaticOverride={true}
            hasDivergedFromSavedState={hasDiverged}
            isStatic={isStatic}
            isTransient={isTransient}
            obj={obj}
            pathToProp={pathToProp}
            propConfig={propConfig}
            isLocked={isLocked}
          />
        ),
      }
      return ret
    }

    const ret: EditingToolsDefault<T> = {
      ...common,
      type: 'Default',
      hasDiverged,
      can,
      shade: 'Default',
      controlIndicators: (
        <DefaultOrStaticValueIndicator
          hasStaticOverride={false}
          hasDivergedFromSavedState={hasDiverged}
          isStatic={isStatic}
          isTransient={isTransient}
          obj={obj}
          pathToProp={pathToProp}
          propConfig={propConfig}
          isLocked={isLocked}
        />
      ),
    }

    return ret
  })
}

export function getEditingToolsD<T extends SerializablePrimitive>(
  pointerToProp: Pointer<T>,
  obj: SheetObject,
  propConfig: PropTypeConfig_AllSimples,
): Prism<EditingTools<T>> {
  if (cache.has(pointerToProp)) {
    return cache.get(pointerToProp)!
  } else {
    const d = createPrism(pointerToProp, obj, propConfig)
    cache.set(pointerToProp, d)
    return d
  }
}

/**
 * Notably, this uses the {@link Scrub} API to support
 * indicating in the UI which pointers (values/props) are being
 * scrubbed. See how impl of {@link Scrub} manages
 * `state.flagsTransaction` to keep a list of these touched paths
 * for the UI to be able to recognize. (e.g. to highlight the
 * item in the scene as you change its scale).
 *
 * In a {@link CommonPropsContext}, the tools are for the prop of every one of
 * its objects.
 */
export function useEditingToolsForSimplePropInDetailsPanel<
  T extends SerializablePrimitive,
>(
  pointerToProp: Pointer<T>,
  obj: SheetObject,
  propConfig: PropTypeConfig_AllSimples,
): EditingTools<T> {
  const commonProps = useContext(CommonPropsContext)
  const der = commonProps
    ? commonProps.getSimpleTools<T>(pointerToProp, propConfig)
    : getEditingToolsD(pointerToProp, obj, propConfig)
  return usePrismInstance(der)
}

type Shade =
  | 'Default'
  | 'Static'
  | 'Static_BeingScrubbed'
  | 'Sequenced_OnKeyframe'
  | 'Sequenced_OnKeyframe_BeingScrubbed'
  | 'Sequenced_BeingInterpolated'
  | 'Sequened_NotBeingInterpolated'
