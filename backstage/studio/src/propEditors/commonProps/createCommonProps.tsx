import type {Pointer, Prism} from '@unseenco/backstage/dataverse'
import {getPointerParts, prism, val} from '@unseenco/backstage/dataverse'
import type {
  PropTypeConfig,
  PropTypeConfig_AllSimples,
} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {usePrism} from '@unseenco/backstage/react'
import {
  getPropConfigByPath,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {cloneDeepSerializableAndPrune} from '@unseenco/backstage/studio/utils/cloneDeepSerializableAndPrune'
import {resetPropToDefault} from '@unseenco/backstage/studio/utils/sharedProps'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import deepEqual from 'fast-deep-equal'
import {maxBy, minBy, uniq, uniqBy} from 'lodash-es'
import React from 'react'
import NextPrevKeyframeCursors from '@unseenco/backstage/studio/propEditors/NextPrevKeyframeCursors'
import {
  DIVERGED_FROM_SAVED_STATE_TITLE,
  PropStateMark,
} from '@unseenco/backstage/studio/propEditors/PropStateMark'
import {
  makePropSequenced,
  makePropStatic,
} from '@unseenco/backstage/studio/propEditors/propEdits'
import {revertPropToSavedState} from '@unseenco/backstage/studio/propEditors/revertPropToSavedState'
import {getEditingToolsD} from '@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp'
import type {
  EditingTools,
  PropAbilities,
} from '@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp'
import type {CommonProps} from './CommonPropsContext'
import {createEditOfEach} from './editEach'
import type {PropTarget} from './editEach'

/** With the tools that the prop has on its own object. */
type Target = PropTarget & {toolsD: Prism<EditingTools<$IntentionalAny>>}
type TargetNow = Target & {tools: EditingTools<$IntentionalAny>}

/** Reactive. */
const readTools = (targets: Target[]): TargetNow[] =>
  targets.map((target) => ({...target, tools: val(target.toolsD)}))

const isDriven = ({tools}: TargetNow) => tools.clipNote?.mode === 'replace'

/** Those that an edit changes. If none can be edited, there is only looking. */
function whatIsShown(all: TargetNow[]) {
  const editable = all.filter((target) => !isDriven(target))
  const isLocked = editable.length === 0
  return {shown: isLocked ? all : editable, isLocked}
}

/** Two instances of a sheet have the same state. */
const uniqueInState = <T extends PropTarget>(targets: T[]): T[] =>
  uniqBy(targets, ({obj: {address}, path}) =>
    JSON.stringify([
      address.projectId,
      address.sheetId,
      address.objectKey,
      path,
    ]),
  )

//region menu
type Action = {
  label: string
  /** For a compound. */
  labelOfAll: string
  applies: (can: PropAbilities, isCompound: boolean) => boolean
  edit: (
    stateEditors: IStateEditors,
    target: Target,
    variant: SequenceVariantId,
  ) => void
}

const resetAction: Action = {
  label: 'Reset to default',
  labelOfAll: 'Reset all to default',
  // As in the menu of one object, that of a compound also drops keyframes
  applies: (can, isCompound) => can.reset || (isCompound && can.makeStatic),
  edit: (stateEditors, {obj, path}, variant) =>
    resetPropToDefault(stateEditors, obj, path, variant),
}
const revertAction: Action = {
  label: 'Revert to saved value',
  labelOfAll: 'Revert all to saved value',
  applies: (can) => can.revert,
  edit: (stateEditors, {obj, path, conf}, variant) =>
    revertPropToSavedState(stateEditors, obj, path, conf, {
      sequenceVariant: variant,
    }),
}
const makeStaticAction: Action = {
  label: 'Make static',
  labelOfAll: 'Make all static',
  applies: (can) => can.makeStatic,
  edit: (stateEditors, {obj, path}, variant) =>
    makePropStatic(stateEditors, obj, path, variant),
}
const sequenceAction: Action = {
  label: 'Sequence',
  labelOfAll: 'Sequence all',
  applies: (can) => can.sequence,
  edit: (stateEditors, {obj, path, conf}, variant) =>
    makePropSequenced(stateEditors, obj, path, variant, conf),
}

const getActions = (): Action[] =>
  isBackstageLiteStudio()
    ? [resetAction, revertAction]
    : [resetAction, revertAction, makeStaticAction, sequenceAction]

/** Does it to every target it applies to, as one undo step. */
function run({applies, edit}: Action, targets: Target[], isCompound: boolean) {
  // Read before the transaction, which can run its function twice
  const edits = uniqueInState(
    targets.filter(({toolsD}) => applies(toolsD.getValue().can, isCompound)),
  ).map((target) => ({
    target,
    variant: getStudioActiveSequenceVariant(target.obj.sheet.address),
  }))
  getStudio().transaction(({stateEditors}) => {
    for (const {target, variant} of edits) edit(stateEditors, target, variant)
  })
}

/** Call in a prism. */
function getMenuItems(
  targets: Target[],
  isCompound: boolean,
): ContextMenuItem[] {
  const actions = getActions()
  const applying = stableVal(
    'applying',
    () =>
      actions.map(({applies}) =>
        readTools(targets).some(({tools}) => applies(tools.can, isCompound)),
      ),
    [],
  )
  return actions
    .filter((_, i) => applying[i])
    .map((action) => ({
      type: 'normal',
      label: isCompound ? action.labelOfAll : action.label,
      callback: () => run(action, targets, isCompound),
    }))
}
//endregion

/** The keyframes at and around the playhead of every sequenced target. */
function getKeyframeControls(sequenced: TargetNow[]) {
  const nearby = sequenced.flatMap(({tools}) =>
    tools.type === 'Sequenced' ? [tools.nearbyKeyframes] : [],
  )
  const hasAll = nearby.every(({cur}) => cur)
  const onKeyframe = sequenced.filter(
    ({tools}) => tools.type === 'Sequenced' && tools.nearbyKeyframes.cur,
  )
  // As for one object, a compound shows the keyframe of any prop in it
  const isOn = sequenced.every(({obj}) => onKeyframe.some((t) => t.obj === obj))

  const toggle = () => {
    const edits = uniqueInState(sequenced)
      .filter((target) => hasAll || !onKeyframe.includes(target))
      .map(({pointer, tools}) => ({pointer, value: tools.value}))
    getStudio().transaction((api) => {
      for (const {pointer, value} of edits) {
        if (hasAll) api.unset(pointer)
        else api.set(pointer, value)
      }
    })
  }

  const [{sheet}] = sequenced.map(({obj}) => obj)
  const jumpTo = (keyframe: (typeof nearby)[number]['prev']) =>
    keyframe && {
      position: keyframe.kf.position,
      itemKey: keyframe.itemKey,
      jump: () => {
        getStudioSequence(sheet).position = keyframe.kf.position
      },
    }
  // Each sheet has a playhead of its own, so there is no next one for them all
  const isOnOneSheet = sequenced.every(({obj}) => obj.sheet === sheet)
  const neighbours = isOnOneSheet
    ? {
        prev: jumpTo(
          maxBy(
            nearby.flatMap(({prev}) => prev ?? []),
            ({kf}) => kf.position,
          ),
        ),
        next: jumpTo(
          minBy(
            nearby.flatMap(({next}) => next ?? []),
            ({kf}) => kf.position,
          ),
        ),
      }
    : {}
  return {
    ...neighbours,
    cur: isOn
      ? ({
          type: 'on',
          toggle,
          itemKey: nearby.find(({cur}) => cur)!.cur!.itemKey,
        } as const)
      : ({type: 'off', toggle} as const),
  }
}

/**
 * One mark for all: a diamond if any of them is sequenced, which adds or
 * removes the keyframes at the playhead.
 */
const CommonMark: React.FC<{targets: Target[]; isCompound: boolean}> = ({
  targets,
  isCompound,
}) =>
  usePrism(() => {
    const all = readTools(targets)
    const {shown, isLocked} = whatIsShown(all)
    const hasDiverged = all.some(({tools}) => tools.hasDiverged)

    if (!isBackstageLiteStudio()) {
      const sequenced = shown.filter(({tools}) => tools.type === 'Sequenced')
      if (sequenced.length > 0) {
        return (
          <NextPrevKeyframeCursors
            {...getKeyframeControls(sequenced)}
            hasDivergedFromSavedState={hasDiverged}
            isLocked={isLocked}
          />
        )
      }
    }

    const label = 'Sequence this prop'
    const saved = hasDiverged ? DIVERGED_FROM_SAVED_STATE_TITLE : undefined
    return (
      <PropStateMark
        changed={hasDiverged}
        transient={all.every(({obj, path}) =>
          obj.template.isTransientPropPath(path),
        )}
        {...(!isBackstageLiteStudio() &&
        all.some(({tools}) => tools.can.sequence)
          ? {
              action: 'sequence',
              label,
              onClick: () => run(sequenceAction, targets, isCompound),
              tooltip: saved ? `${saved}. Click to sequence it.` : label,
            }
          : {tooltip: saved})}
      />
    )
  }, [targets, isCompound])

/**
 * What the tooltip says about clips that drive some of them, or add to them,
 * and about those that are read-only in Studio Lite.
 */
function getCommonClipNote(
  all: TargetNow[],
): EditingTools<$IntentionalAny>['clipNote'] {
  const driven = all.filter(isDriven)
  if (driven.length === 0) {
    return all.find(({tools}) => tools.clipNote)?.tools.clipNote
  }
  const note = driven[0].tools.clipNote!
  if (driven.length === all.length) return note
  const names = uniq(
    driven.map(({obj}) => sheetObjectDisplayName(obj.address.objectKey)),
  )
  const who = names.length > 3 ? `${names.length} objects` : names.join(', ')
  const why = isBackstageLiteStudio()
    ? 'animated with keyframes. Use full Studio for those.'
    : 'driven by a clip'
  return {...note, mode: 'add', label: `Not edited: ${who}, ${why}`}
}

/** Call in a prism. */
function getSimpleTools(targets: Target[]): EditingTools<$IntentionalAny> {
  const all = readTools(targets)
  const {shown} = whatIsShown(all)
  const [{tools: first}] = shown
  const edits = prism.memo('edits', () => createEditOfEach(targets), [])
  const controlIndicators = prism.memo(
    'mark',
    () => <CommonMark targets={targets} isCompound={false} />,
    [],
  )

  const plain = (value: $IntentionalAny) => cloneDeepSerializableAndPrune(value)
  const value = plain(first.value)
  const can = (ability: keyof PropAbilities) =>
    all.some(({tools}) => tools.can[ability])

  const common = {
    ...edits,
    value: first.value,
    mixed: shown.some(({tools}) => !deepEqual(plain(tools.value), value)),
    beingScrubbed: all.some(({tools}) => tools.beingScrubbed),
    contextMenuItems: getMenuItems(targets, false),
    controlIndicators,
    valueSource: all.every(({tools}) =>
      deepEqual(tools.valueSource, first.valueSource),
    )
      ? first.valueSource
      : undefined,
    clipNote: getCommonClipNote(all),
    hasDiverged: all.some(({tools}) => tools.hasDiverged),
    can: {
      reset: can('reset'),
      revert: can('revert'),
      makeStatic: can('makeStatic'),
      sequence: can('sequence'),
    },
    getAssetUrl: first.getAssetUrl,
    createAsset: first.createAsset,
  }

  const sequenced = shown.flatMap(({tools}) =>
    tools.type === 'Sequenced' ? [tools] : [],
  )
  if (sequenced.length === 0)
    return {...common, type: 'Static', shade: 'Static'}
  return {
    ...common,
    type: 'Sequenced',
    shade: sequenced[0].shade,
    nearbyKeyframes: sequenced.every((tools) => tools.nearbyKeyframes.cur)
      ? sequenced[0].nearbyKeyframes
      : {},
  }
}

/** The tools to edit a prop of all the objects, which are in one project. */
export function createCommonProps(objects: SheetObject[]): CommonProps {
  const getTargets = (path: PathToProp, propConfig: PropTypeConfig) =>
    objects.flatMap((obj) => {
      const ownConfig = val(obj.template.configPointer)
      return [...iteratePropType(propConfig, path)].flatMap(
        (leaf): Target[] => {
          const conf = getPropConfigByPath(ownConfig, leaf.path)
          if (
            !conf ||
            conf.type === 'compound' ||
            conf.type === 'enum' ||
            conf.type !== leaf.conf.type
          ) {
            return []
          }
          const pointer = pointerDeep(
            obj.propsP as Pointer<$IntentionalAny>,
            leaf.path,
          ) as Pointer<$IntentionalAny>
          const toolsD = getEditingToolsD(pointer, obj, conf)
          return [{obj, path: leaf.path, pointer, conf, toolsD}]
        },
      )
    })

  const cache = new Map<string, Prism<$IntentionalAny>>()
  /** `make` runs in the prism. */
  const cached = <T,>(
    pointer: Pointer<{}>,
    propConfig: PropTypeConfig,
    make: (targets: Target[]) => T,
  ): Prism<T> => {
    const {path} = getPointerParts(pointer)
    const key = encodePathToProp(path)
    let toolsD = cache.get(key)
    if (!toolsD) {
      const targets = getTargets(path, propConfig)
      toolsD = prism(() => make(targets))
      cache.set(key, toolsD)
    }
    return toolsD
  }

  return {
    name: `${objects.length} objects`,
    getSimpleTools: (pointer, propConfig: PropTypeConfig_AllSimples) =>
      cached(pointer as Pointer<{}>, propConfig, getSimpleTools),
    getCompoundTools: (pointer, propConfig) =>
      cached(pointer, propConfig, (targets) => ({
        type: 'AllStatic' as const,
        beingScrubbed: false,
        contextMenuItems: getMenuItems(targets, true),
        controlIndicators: prism.memo(
          'mark',
          () => <CommonMark targets={targets} isCompound />,
          [],
        ),
      })),
  }
}
