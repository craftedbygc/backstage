import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import {usePrism} from '@unseenco/backstage/react'
import type {
  $IntentionalAny,
  SerializablePrimitive,
} from '@unseenco/backstage-shared/utils/types'
import {getPointerParts, prism, val} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import get from 'lodash-es/get'
import React from 'react'
import DefaultOrStaticValueIndicator from './DefaultValueIndicator'
import {resetPropToDefault} from '@unseenco/backstage/studio/utils/sharedProps'
import {getDrivenPropMenuItems} from '@unseenco/backstage/studio/sequenceClips/drivenPropMenuItems'
import {getSharedMenuItems} from './sharedMenuItems'
import type {PropTypeConfig_Compound} from '@unseenco/backstage/propTypes'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {
  compoundHasSimpleDescendants,
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import {createStudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import type {IPropPathToTrackIdTree} from '@unseenco/backstage/sheetObjects/SheetObjectTemplate'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import type {NearbyKeyframesControls} from './NextPrevKeyframeCursors'
import NextPrevKeyframeCursors from './NextPrevKeyframeCursors'
import {getNearbyKeyframesOfTrack} from './getNearbyKeyframesOfTrack'
import type {KeyframeWithTrack} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/collectAggregateKeyframes'
import {emptyObject} from '@unseenco/backstage-shared/utils'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {getSequenceStateFromSheet} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {propHasDivergedFromSavedState} from './propHasDivergedFromSavedState'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import {
  compoundCanRevertToSavedState,
  revertPropToSavedState,
} from './revertPropToSavedState'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import GsapClipSequenceIndicator from '@unseenco/backstage/studio/gsap/GsapClipSequenceIndicator'
import {getGsapStudioOutlineMenuItems} from '@unseenco/backstage/studio/gsap/gsapOutlineMenuItems'
import {getCopyPasteMenuItems} from './copyPasteValues'
import {getAddClipMenuItems} from '@unseenco/backstage/studio/sequenceClips/addClipRequest'
import {
  getEditableLeafPaths,
  withoutAddedByClips,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

interface CommonStuff {
  beingScrubbed: boolean
  contextMenuItems: Array<ContextMenuItem>
  controlIndicators: React.ReactElement
}

/**
 * For compounds that have _no_ sequenced track in all of their descendants
 */
interface AllStatic extends CommonStuff {
  type: 'AllStatic'
}

/**
 * For compounds that have at least one sequenced track in their descendants
 */
interface HasSequences extends CommonStuff {
  type: 'HasSequences'
}

type Stuff = AllStatic | HasSequences

export function useEditingToolsForCompoundProp<T extends SerializablePrimitive>(
  pointerToProp: Pointer<{}>,
  obj: SheetObject,
  propConfig: PropTypeConfig_Compound<{}>,
): Stuff {
  const pathToProp = getPointerParts(pointerToProp).path
  const isTransient = obj.template.isTransientPropPath(pathToProp)
  const isStatic = obj.template.isStaticPropPath(pathToProp)
  const isNonSequencable = isStatic || isTransient

  return usePrism((): Stuff => {
    if (
      !isBackstageLiteStudio() &&
      isGsapSheetObjectKey(obj.address.objectKey)
    ) {
      val(gsapStudioRegistryRevisionPointer)
      val(
        obj.template.project.pointers.historic.sheetsById[obj.address.sheetId],
      )
    }
    // if the compound has no simple descendants, then there isn't much the user can do with it
    if (!compoundHasSimpleDescendants(propConfig)) {
      let gsapIndicator: React.ReactElement | null = null
      let gsapContextMenuItems: ContextMenuItem[] = []
      if (!isBackstageLiteStudio()) {
        if (
          pathToProp.length === 0 &&
          isGsapSheetObjectKey(obj.address.objectKey)
        ) {
          gsapIndicator = <GsapClipSequenceIndicator sheetObject={obj} />
          gsapContextMenuItems = getGsapStudioOutlineMenuItems(obj)
        }
      }

      return {
        type: 'AllStatic',
        beingScrubbed: false,
        contextMenuItems: gsapContextMenuItems,
        controlIndicators: gsapIndicator ?? (
          <DefaultOrStaticValueIndicator
            hasStaticOverride={false}
            hasDivergedFromSavedState={propHasDivergedFromSavedState(
              obj,
              pathToProp,
            )}
            isStatic={isStatic}
            isTransient={isTransient}
            obj={obj}
            pathToProp={pathToProp}
            propConfig={propConfig}
          />
        ),
      }
    }

    /**
     * TODO This implementation is wrong because {@link stateEditors.studio.ephemeral.projects.stateByProjectId.stateBySheetId.stateByObjectKey.propsBeingScrubbed.flag}
     * does not prune empty objects
     */
    const someDescendantsBeingScrubbed = !!val(
      get(
        getStudio()!.atomP.ephemeral.projects.stateByProjectId[
          obj.address.projectId
        ].stateBySheetId[obj.address.sheetId].stateByObjectKey[
          obj.address.objectKey
        ].valuesBeingScrubbed,
        getPointerParts(pointerToProp).path,
      ),
    )

    const contextMenuItems: ContextMenuItem[] = []

    const common: CommonStuff = {
      beingScrubbed: someDescendantsBeingScrubbed,
      contextMenuItems,
      controlIndicators: <></>,
    }

    const activeVariant = getStudioActiveSequenceVariant(obj.sheet.address)

    // `stableVal` keeps an edit to one prop from re-rendering every compound of
    // the object, and with them the editors of all its props.
    const possibleSequenceTrackIds = stableVal(
      'possibleSequenceTrackIds',
      () =>
        getDeep(
          val(
            obj.template.getMapOfValidSequenceTracks_forStudio(activeVariant),
          ),
          pathToProp,
        ) as undefined | IPropPathToTrackIdTree,
      [activeVariant],
    )

    const hasOneOrMoreSequencedTracks =
      !isBackstageLiteStudio() &&
      possibleSequenceTrackIds !== undefined &&
      Object.keys(possibleSequenceTrackIds).length !== 0 // check if object is empty or undefined
    const listOfDescendantTrackIds: SequenceTrackId[] = []

    const {hasStaticOverrides, canRevert, hasDiverged} = stableVal(
      'staticState',
      () => ({
        hasStaticOverrides:
          getDeep(
            val(
              obj.template.getStaticButNotSequencedOverrides(activeVariant),
            ) ?? emptyObject,
            pathToProp,
          ) !== undefined,
        canRevert: compoundCanRevertToSavedState(obj, pathToProp, propConfig),
        hasDiverged: propHasDivergedFromSavedState(obj, pathToProp),
      }),
      [activeVariant, propConfig],
    )

    let hasStatics = hasStaticOverrides

    if (hasOneOrMoreSequencedTracks) {
      for (const descendant of iteratePropType(propConfig, [])) {
        if (isPropConfigComposite(descendant.conf)) continue
        const sequencedTrackIdBelongingToDescendant = getDeep(
          possibleSequenceTrackIds,
          descendant.path,
        ) as SequenceTrackId | undefined
        if (typeof sequencedTrackIdBelongingToDescendant !== 'string') {
          hasStatics = true
        } else {
          listOfDescendantTrackIds.push(sequencedTrackIdBelongingToDescendant)
        }
      }
    }

    const getEditableLeaves = () =>
      getEditableLeafPaths(obj, propConfig, pathToProp, activeVariant)
    const isSequenced = (path: PathToProp) =>
      hasOneOrMoreSequencedTracks &&
      typeof getDeep(
        possibleSequenceTrackIds,
        path.slice(pathToProp.length),
      ) === 'string'
    const {isLocked, canMakeStatic, canSequence} = stableVal(
      'editable',
      () => {
        const leaves = getEditableLeaves()
        return {
          isLocked: leaves.length === 0,
          canMakeStatic: leaves.some(isSequenced),
          canSequence: leaves.some((path) => !isSequenced(path)),
        }
      },
      [activeVariant, propConfig, possibleSequenceTrackIds],
    )

    // The whole object has its clips listed in the pane
    if (!isBackstageLiteStudio() && pathToProp.length > 0) {
      contextMenuItems.push(
        ...getDrivenPropMenuItems(obj, propConfig, pathToProp, activeVariant),
      )
    }

    if ((hasStatics || hasOneOrMoreSequencedTracks) && !isLocked) {
      contextMenuItems.push({
        type: 'normal',
        label: 'Reset all to default',
        callback: () => {
          getStudio()!.transaction(({stateEditors}) => {
            for (const path of getEditableLeaves()) {
              resetPropToDefault(stateEditors, obj, path, activeVariant)
            }
          })
        },
      })
    }

    if (canRevert) {
      contextMenuItems.push({
        type: 'normal',
        label: 'Revert all to saved value',
        callback: () => {
          getStudio()!.transaction(({stateEditors}) => {
            for (const {path, conf} of iteratePropType(
              propConfig,
              pathToProp,
            )) {
              if (isPropConfigComposite(conf)) continue
              revertPropToSavedState(stateEditors, obj, path, conf, {
                sequenceVariant: activeVariant,
              })
            }
          })
        },
      })
    }

    contextMenuItems.push(
      ...getSharedMenuItems(obj, propConfig, pathToProp, activeVariant),
    )

    if (!isBackstageLiteStudio() && canMakeStatic) {
      contextMenuItems.push({
        type: 'normal',
        label: 'Make all static',
        callback: () => {
          getStudio()!.transaction(({stateEditors}) => {
            for (const path of getEditableLeaves()) {
              const propAddress = {...obj.address, pathToProp: path}
              const pointerToSub = pointerDeep(
                pointerToProp,
                path.slice(pathToProp.length),
              )

              stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsStatic(
                {
                  ...propAddress,
                  value: withoutAddedByClips(
                    obj,
                    path,
                    activeVariant,
                    getStudioSequence(obj.sheet).position,
                    obj.getValueByPointer(pointerToSub as $IntentionalAny),
                  ) as SerializablePrimitive,
                  sequenceVariant: activeVariant,
                },
              )
            }
          })
        },
      })
    }

    if (!isBackstageLiteStudio() && !isNonSequencable && canSequence) {
      contextMenuItems.push({
        type: 'normal',
        label: 'Sequence all',
        callback: () => {
          getStudio()!.transaction(({stateEditors}) => {
            for (const path of getEditableLeaves()) {
              const propAddress = {...obj.address, pathToProp: path}

              stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
                {...propAddress, sequenceVariant: activeVariant},
                propConfig,
              )
            }
          })
        },
      })
    }

    if (pathToProp.length === 0) {
      if (!isBackstageLiteStudio()) {
        contextMenuItems.push(...getAddClipMenuItems(obj))
      }
      contextMenuItems.push(...getCopyPasteMenuItems(obj))
    }

    if (!isBackstageLiteStudio() && hasOneOrMoreSequencedTracks) {
      const controlIndicators = prism.memo(
        `controlIndicators`,
        () => (
          <ControlIndicators
            {...{
              pointerToProp,
              obj,
              propConfig,
              possibleSequenceTrackIds,
              listOfDescendantTrackIds,
            }}
          />
        ),
        [possibleSequenceTrackIds, listOfDescendantTrackIds],
      )

      const ret: HasSequences = {
        ...common,
        type: 'HasSequences',
        controlIndicators,
      }

      return ret
    } else {
      return {
        ...common,
        type: 'AllStatic',
        controlIndicators: (
          <DefaultOrStaticValueIndicator
            hasStaticOverride={hasStatics}
            hasDivergedFromSavedState={hasDiverged}
            isLocked={isLocked}
            isStatic={isStatic}
            isTransient={isTransient}
            obj={obj}
            pathToProp={pathToProp}
            propConfig={propConfig}
          />
        ),
      }
    }
  }, [pointerToProp, obj, propConfig, isStatic, isTransient])
}

function ControlIndicators({
  pointerToProp,
  obj,
  propConfig,
  possibleSequenceTrackIds,
  listOfDescendantTrackIds,
}: {
  pointerToProp: Pointer<{}>
  obj: SheetObject
  propConfig: PropTypeConfig_Compound<{}>
  possibleSequenceTrackIds: IPropPathToTrackIdTree
  listOfDescendantTrackIds: SequenceTrackId[]
}) {
  return usePrism(() => {
    const pathToProp = getPointerParts(pointerToProp).path
    const activeVariant = getStudioActiveSequenceVariant(obj.sheet.address)

    const sequencePosition = val(getStudioSequence(obj.sheet).positionPrism)

    /*
    2/10 perf concern:
    When displaying a hierarchy like {props: {transform: {position: {x, y, z}}}},
    we'd be recalculating this variable for both `position` and `transform`. While
    we _could_ be re-using the calculation of `transform` in `position`, I think
    it's unlikely that this optimization would matter.
    */
    const nearbyKeyframesInEachTrack = listOfDescendantTrackIds
      .map((trackId) => {
        const trackVariant =
          obj.template.getSequenceVariantOwningTrack(trackId, activeVariant) ??
          activeVariant
        return {
          trackId,
          track: getSequenceStateFromSheet(
            val(
              obj.template.project.pointers.historic.sheetsById[
                obj.address.sheetId
              ],
            ),
            trackVariant,
          )?.tracksByObject[obj.address.objectKey]?.trackData[trackId],
        }
      })
      .flatMap((s) => {
        if (s.track?.type !== 'BasicKeyframedTrack') return []
        const track = s.track
        return [
          {
            trackId: s.trackId,
            track,
            nearbies: getNearbyKeyframesOfTrack(
              obj,
              {id: s.trackId, data: track, sheetObject: obj},
              sequencePosition,
            ),
          },
        ]
      })

    const hasCur = nearbyKeyframesInEachTrack.find(
      ({nearbies}) => !!nearbies.cur,
    )
    const allCur = nearbyKeyframesInEachTrack.every(
      ({nearbies}) => !!nearbies.cur,
    )

    const closestPrev = nearbyKeyframesInEachTrack.reduce<
      undefined | KeyframeWithTrack
    >((acc, s) => {
      if (s.nearbies.prev) {
        if (
          acc === undefined ||
          s.nearbies.prev.kf.position > acc.kf.position
        ) {
          return s.nearbies.prev
        } else {
          return acc
        }
      } else {
        return acc
      }
    }, undefined)

    const closestNext = nearbyKeyframesInEachTrack.reduce<
      undefined | KeyframeWithTrack
    >((acc, s) => {
      if (s.nearbies.next) {
        if (
          acc === undefined ||
          s.nearbies.next.kf.position < acc.kf.position
        ) {
          return s.nearbies.next
        } else {
          return acc
        }
      } else {
        return acc
      }
    }, undefined)

    const toggle = () => {
      if (allCur) {
        getStudio().transaction((api) => {
          api.unset(pointerToProp)
        })
      } else if (hasCur) {
        getStudio().transaction((api) => {
          api.set(pointerToProp, val(pointerToProp))
        })
      } else {
        getStudio().transaction((api) => {
          api.set(pointerToProp, val(pointerToProp))
        })
      }
    }

    const pr: NearbyKeyframesControls = {
      cur: hasCur
        ? {
            type: 'on',
            itemKey: createStudioSheetItemKey.forCompoundPropAggregateKeyframe(
              obj,
              pathToProp,
              sequencePosition,
            ),
            toggle,
          }
        : {
            toggle,
            type: 'off',
          },
      prev:
        closestPrev !== undefined
          ? {
              position: closestPrev.kf.position,
              itemKey:
                createStudioSheetItemKey.forCompoundPropAggregateKeyframe(
                  obj,
                  pathToProp,
                  closestPrev.kf.position,
                ),
              jump: () => {
                getStudioSequence(obj.sheet).position = closestPrev.kf.position
              },
            }
          : undefined,
      next:
        closestNext !== undefined
          ? {
              position: closestNext.kf.position,
              itemKey:
                createStudioSheetItemKey.forCompoundPropAggregateKeyframe(
                  obj,
                  pathToProp,
                  closestNext.kf.position,
                ),
              jump: () => {
                getStudioSequence(obj.sheet).position = closestNext.kf.position
              },
            }
          : undefined,
    }

    return (
      <NextPrevKeyframeCursors
        {...pr}
        isLocked={
          getEditableLeafPaths(obj, propConfig, pathToProp, activeVariant)
            .length === 0
        }
        hasDivergedFromSavedState={compoundHasDivergedFromSavedState(
          obj,
          pathToProp,
          propConfig,
          possibleSequenceTrackIds,
          sequencePosition,
          activeVariant,
        )}
      />
    )
  }, [
    pointerToProp,
    obj,
    propConfig,
    possibleSequenceTrackIds,
    listOfDescendantTrackIds,
  ])
}

function compoundHasDivergedFromSavedState(
  obj: SheetObject,
  pathToProp: PathToProp,
  propConfig: PropTypeConfig_Compound<{}>,
  possibleSequenceTrackIds: IPropPathToTrackIdTree,
  sequencePosition: number,
  activeVariant: ReturnType<typeof getStudioActiveSequenceVariant>,
): boolean {
  if (propHasDivergedFromSavedState(obj, pathToProp)) {
    return true
  }

  for (const {path, conf} of iteratePropType(propConfig, pathToProp)) {
    if (isPropConfigComposite(conf)) continue

    const pathSuffix = path.slice(pathToProp.length)
    const trackId = getDeep(possibleSequenceTrackIds, pathSuffix) as
      SequenceTrackId | undefined

    if (
      propHasDivergedFromSavedState(obj, path, {
        sequenceTrackId: typeof trackId === 'string' ? trackId : undefined,
        trackVariant:
          typeof trackId === 'string'
            ? (obj.template.getSequenceVariantOwningTrack(
                trackId,
                activeVariant,
              ) ?? activeVariant)
            : activeVariant,
        sequencePosition,
      })
    ) {
      return true
    }
  }

  return false
}
