import type {
  PropTypeConfig_AllSimples,
  PropTypeConfig_Number,
} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import {propTypeConfigPersists} from '@unseenco/backstage-shared/propTypes/utils'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {
  degreesToRadians,
  radiansToDegrees,
} from '@unseenco/backstage-shared/propTypes/degrees'
import {roundNumberToPrecision} from '@unseenco/backstage-shared/propTypes/numberPrecision'
import {getSetting} from '@unseenco/backstage/studio/settings/settings'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {IScrub} from '@unseenco/backstage/studio/Scrub'
import {getPropClipNote} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isReadOnlyInLite} from '@unseenco/backstage/studio/utils/liteAnimatedProps'
import {getStaticEditAddress} from '@unseenco/backstage/studio/utils/sharedProps'
import type {IEditingTools} from '@unseenco/backstage/studio/propEditors/utils/IEditingTools'

/** One simple prop of one of the selected objects, with its own config. */
export type PropTarget = {
  obj: SheetObject
  path: PathToProp
  pointer: Pointer<$IntentionalAny>
  conf: PropTypeConfig_AllSimples
}

/** A clip drives it, or it has keyframes that Studio Lite can't edit. */
function isLocked({obj, path}: PropTarget): boolean {
  if (obj.template.isNonSequencablePropPath(path)) return false
  const variant = getStudioActiveSequenceVariant(obj.sheet.address)
  return (
    isReadOnlyInLite(obj, path, variant) ||
    getPropClipNote(obj, path, variant)?.mode === 'replace'
  )
}

/**
 * Where an edit is stored. Objects that share a value have the same one, and
 * so do two instances of a sheet.
 */
function getEditKey({obj, path, conf}: PropTarget): unknown {
  if (!propTypeConfigPersists(conf)) return obj
  const variant = getStudioActiveSequenceVariant(obj.sheet.address)
  const tracks = val(
    obj.template.getMapOfValidSequenceTracks_forStudio(variant),
  )
  const isOwn =
    typeof getDeep(tracks, path) === 'string' ||
    obj.template.isTransientPropPath(path)
  if (isOwn) return obj.template
  const {sheetId, objectKey, sequenceVariant} = getStaticEditAddress(
    obj,
    path,
    val(obj.template.project.pointers.historic.sheetsById),
    variant,
  )
  return JSON.stringify([
    obj.address.projectId,
    sheetId,
    objectKey,
    sequenceVariant,
  ])
}

/**
 * The targets that an edit changes: not the locked ones, and one of those
 * that are stored in the same place, so that nothing is moved twice.
 */
function getEditedTargets(targets: PropTarget[]): PropTarget[] {
  const byKey = new Map<unknown, PropTarget>()
  for (const target of targets) {
    if (isLocked(target)) continue
    const key = getEditKey(target)
    if (!byKey.has(key)) byKey.set(key, target)
  }
  return [...byKey.values()]
}

function roundToOwnPrecision(value: number, conf: PropTypeConfig_Number) {
  const precision = conf.precision ?? getSetting('numberPrecision')
  if (conf.display !== 'degrees')
    return roundNumberToPrecision(value, precision)
  const degrees = roundNumberToPrecision(radiansToDegrees(value), precision)
  return degreesToRadians(degrees, precision)
}

type Edits<T> = Required<Omit<IEditingTools<T>, 'getAssetUrl' | 'createAsset'>>

/**
 * Sets one prop of several objects, as one undo step. As for a single object,
 * that is a keyframe where the prop is sequenced and a static value elsewhere.
 */
export function createEditOfEach<T>(targets: PropTarget[]): Edits<T> {
  let scrub: IScrub | undefined
  /** The targets with their values from before the edit. */
  let starts: Array<PropTarget & {start: T}> | undefined

  const discardTemporaryValue = () => {
    scrub?.discard()
    scrub = undefined
    starts = undefined
  }

  /** What an editor of this object alone would set. */
  const toOwn = ({conf}: PropTarget, value: unknown) => {
    const rounded =
      conf.type === 'number' && typeof value === 'number'
        ? roundToOwnPrecision(value, conf)
        : value
    // Into its own range, which can differ from that of the others
    return conf.deserializeAndSanitize(rounded as $IntentionalAny) ?? rounded
  }

  const temporarilyChangeEach = (change: (v: T) => T) => {
    starts ??= getEditedTargets(targets).map((target) => ({
      ...target,
      start: target.obj.getValueByPointer(target.pointer) as T,
    }))
    const values = starts.map((target) => ({
      pointer: target.pointer,
      value: toOwn(target, change(target.start)),
    }))
    scrub ??= getStudio().scrub()
    scrub.capture((api) => {
      for (const {pointer, value} of values) api.set(pointer, value)
    })
  }

  const permanentlyChangeEach = (change: (v: T) => T) => {
    temporarilyChangeEach(change)
    scrub!.commit()
    scrub = undefined
    starts = undefined
  }

  return {
    temporarilyChangeEach,
    permanentlyChangeEach,
    discardTemporaryValue,
    temporarilySetValue: (v) => temporarilyChangeEach(() => v),
    permanentlySetValue: (v) => permanentlyChangeEach(() => v),
  }
}
