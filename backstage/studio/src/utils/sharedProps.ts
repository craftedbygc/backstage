import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type Project from '@unseenco/backstage/projects/Project'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type SheetObjectTemplate from '@unseenco/backstage/sheetObjects/SheetObjectTemplate'
import {val} from '@unseenco/backstage/dataverse'
import deepEqual from 'fast-deep-equal'
import {
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import {
  blockInheritedSequencePropOnVariantInSheet,
  DEFAULT_SEQUENCE_VARIANT,
  getDefaultStaticOverridesByObject,
  getEditedSequenceVariantForObject,
  getSequenceStateFromSheet,
  getVariantOwnStaticOverridesByObject,
  isObjectAssignedToSequenceVariant,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {isSharedSheetId} from '@unseenco/backstage-shared/utils/sharedObjects'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import type {
  ObjectAddressKey,
  ProjectId,
  SheetId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  $FixMe,
  SerializablePrimitive,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import {cloneDeepSerializableAndPrune} from './cloneDeepSerializableAndPrune'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import {isBackstageLiteStudioLocked} from './backstageLiteMode'

type SheetsById = Partial<Record<string, SheetState_Historic>>

/** Where a static value of a prop is stored. */
export type StaticValueAddress = {
  projectId: ProjectId
  sheetId: SheetId
  objectKey: ObjectAddressKey
  sequenceVariant: SequenceVariantId
}

/**
 * The layer that decides a shared prop's static value on a sheet, highest
 * first. `shared` covers the prop default too: that's where an edit goes.
 */
export type SharedPropLayer = 'variant' | 'sheet' | 'shared'

const ownAddress = (
  obj: SheetObject,
  sequenceVariant: SequenceVariantId,
): StaticValueAddress => ({
  projectId: obj.address.projectId,
  sheetId: obj.address.sheetId,
  objectKey: obj.address.objectKey,
  sequenceVariant,
})

/** The variant whose values the object shows in `variant`: edits go there. */
const editedVariantOf = (
  obj: SheetObject,
  sheetsById: SheetsById | undefined,
  variant: SequenceVariantId,
): SequenceVariantId =>
  getEditedSequenceVariantForObject(
    sheetsById?.[obj.address.sheetId],
    variant,
    obj.address.objectKey,
  )

/** Where the values this object shares are stored; undefined if it shares none. */
export function sharedAddressOf(
  template: SheetObjectTemplate,
): StaticValueAddress | undefined {
  const link = val(template.sharedLinkPointer)
  return (
    link && {
      projectId: template.address.projectId,
      sheetId: link.sheetId,
      objectKey: link.objectKey,
      sequenceVariant: DEFAULT_SEQUENCE_VARIANT,
    }
  )
}

/** The value stored at an address, without the layers underneath it. */
export function storedStaticValue(
  sheetsById: SheetsById | undefined,
  a: StaticValueAddress,
  path: PathToProp,
): SerializableValue | undefined {
  const sheetState = sheetsById?.[a.sheetId]
  return getDeep(
    getVariantOwnStaticOverridesByObject(sheetState, a.sequenceVariant)?.[
      a.objectKey
    ] ?? {},
    path,
  ) as SerializableValue | undefined
}

/** Undefined when the prop isn't shared (its object isn't, or it's local). */
export function getSharedPropLayer(
  obj: SheetObject,
  path: PathToProp,
  sheetsById: SheetsById | undefined,
  variant: SequenceVariantId,
): SharedPropLayer | undefined {
  val(obj.template.sharedLinkPointer)
  if (!obj.template.isSharedPropPath(path)) return undefined

  const sheetState = sheetsById?.[obj.address.sheetId]
  if (
    variant !== DEFAULT_SEQUENCE_VARIANT &&
    isObjectAssignedToSequenceVariant(
      sheetState,
      variant,
      obj.address.objectKey,
    ) &&
    storedStaticValue(sheetsById, ownAddress(obj, variant), path) !== undefined
  ) {
    return 'variant'
  }
  const onSheet =
    getDefaultStaticOverridesByObject(sheetState)?.[obj.address.objectKey]
  return getDeep(onSheet ?? {}, path) !== undefined ? 'sheet' : 'shared'
}

/**
 * Where an edit to a static prop goes: the shared value, unless the prop is
 * local, this sheet overrides it, or the shown variant has its own version of
 * the object.
 */
export function getStaticEditAddress(
  obj: SheetObject,
  path: PathToProp,
  sheetsById: SheetsById | undefined,
  variant: SequenceVariantId,
): StaticValueAddress {
  const editedVariant = editedVariantOf(obj, sheetsById, variant)
  const own = ownAddress(obj, editedVariant)
  if (
    editedVariant !== DEFAULT_SEQUENCE_VARIANT ||
    getSharedPropLayer(obj, path, sheetsById, variant) !== 'shared'
  ) {
    return own
  }
  return sharedAddressOf(obj.template) ?? own
}

/**
 * True when the shared value differs from the saved state, and it's what the
 * saved state shows for this prop here (no override or animation on top).
 */
export function sharedValueHasDiverged(
  obj: SheetObject,
  path: PathToProp,
  current: SheetsById | undefined,
  saved: SheetsById | undefined,
  variant: SequenceVariantId,
): boolean {
  if (getSharedPropLayer(obj, path, saved, variant) !== 'shared') return false
  const encodedPath = encodePathToProp(path)
  const isAnimatedInSaved =
    !isBackstageLiteStudioLocked() &&
    [variant, DEFAULT_SEQUENCE_VARIANT].some(
      (v) =>
        getSequenceStateFromSheet(saved?.[obj.address.sheetId], v)
          ?.tracksByObject[obj.address.objectKey]?.trackIdByPropPath[
          encodedPath
        ] !== undefined,
    )
  if (isAnimatedInSaved) return false
  const shared = sharedAddressOf(obj.template)!
  return !deepEqual(
    storedStaticValue(current, shared, path),
    storedStaticValue(saved, shared, path),
  )
}

/** {@link sharedValueHasDiverged} for any prop of the object. */
export function anySharedValueHasDiverged(
  obj: SheetObject,
  current: SheetsById | undefined,
  saved: SheetsById | undefined,
  variant: SequenceVariantId,
): boolean {
  const shared = sharedAddressOf(obj.template)
  if (!shared) return false
  const valuesIn = (sheets: SheetsById | undefined) =>
    sheets?.[shared.sheetId]?.staticOverrides?.byObject?.[shared.objectKey]
  if (deepEqual(valuesIn(current), valuesIn(saved))) return false
  for (const {path, conf} of iteratePropType(
    val(obj.template.configPointer),
    [],
  )) {
    if (isPropConfigComposite(conf)) continue
    if (sharedValueHasDiverged(obj, path, current, saved, variant)) return true
  }
  return false
}

/** Every object template, on any sheet the code has made, linked to the same shared object. */
export function getTemplatesSharing(
  template: SheetObjectTemplate,
): SheetObjectTemplate[] {
  const own = val(template.sharedLinkPointer)
  if (!own) return []
  const out: SheetObjectTemplate[] = []
  const sheetTemplates = val(template.project.sheetTemplatesP)
  for (const sheetTemplate of Object.values(sheetTemplates)) {
    if (!sheetTemplate) continue
    for (const other of Object.values(val(sheetTemplate.objectTemplatesP))) {
      if (!other) continue
      const link = val(other.sharedLinkPointer)
      if (link?.sheetId === own.sheetId && link.objectKey === own.objectKey) {
        out.push(other)
      }
    }
  }
  return out
}

/**
 * The sheets that show an object's shared values, for display. Objects that
 * share on one sheet are told apart by their keys.
 */
export function describeSharing(template: SheetObjectTemplate): string[] {
  const templates = getTemplatesSharing(template)
  return templates.map(({address: {sheetId, objectKey}}) =>
    templates.filter((t) => t.address.sheetId === sheetId).length > 1
      ? `${sheetId} › ${objectKey}`
      : sheetId,
  )
}

/**
 * The object a change in project state belongs to. For a shared value, the
 * first one that shows it.
 */
export function getTemplateAt(
  project: Project,
  sheetId: string,
  objectKey: string,
): SheetObjectTemplate | undefined {
  const sheetTemplates = val(project.sheetTemplatesP)
  if (!isSharedSheetId(sheetId)) {
    const sheet = sheetTemplates[sheetId as SheetId]
    return sheet && val(sheet.objectTemplatesP[objectKey as ObjectAddressKey])
  }
  for (const sheet of Object.values(sheetTemplates)) {
    if (!sheet) continue
    for (const template of Object.values(val(sheet.objectTemplatesP))) {
      const link = template && val(template.sharedLinkPointer)
      if (link?.sheetId === sheetId && link.objectKey === objectKey) {
        return template
      }
    }
  }
  return undefined
}

/** True when the object's sheet has its own value for a shared prop. */
export function isOverriddenElsewhere(
  template: SheetObjectTemplate,
  path: PathToProp,
  sheetsById: SheetsById | undefined,
): boolean {
  return (
    template.isSharedPropPath(path) &&
    storedStaticValue(
      sheetsById,
      {...template.address, sequenceVariant: DEFAULT_SEQUENCE_VARIANT},
      path,
    ) !== undefined
  )
}

/** Where a shared object's prop gets its value here, for the details pane. */
export type PropValueSource = {
  /** This sheet, or the shown variant, has its own value. */
  overridden: boolean
  label: string
}

/** Undefined for an object that isn't shared. */
export function getPropValueSource(
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
): PropValueSource | undefined {
  if (!val(obj.template.sharedLinkPointer)) return undefined
  const sheetsById = val(obj.template.project.pointers.historic.sheetsById)
  const layer = getSharedPropLayer(obj, path, sheetsById, variant)
  if (!layer) return {overridden: false, label: 'Not shared'}
  const tracks = val(
    obj.template.getMapOfValidSequenceTracks_forStudio(variant),
  )
  if (typeof getDeep(tracks, path) === 'string') {
    return {overridden: false, label: 'Animated on this sheet, not shared'}
  }
  if (layer === 'shared') return {overridden: false, label: 'Shared value'}
  return {
    overridden: true,
    label:
      layer === 'variant'
        ? `Overridden in ${variant}`
        : 'Overridden on this sheet',
  }
}

/** The simple props under `path` that are shared and not animated in `variant`. */
export function getSharedLeafPaths(
  obj: SheetObject,
  propConfig: PropTypeConfig,
  path: PathToProp,
  variant: SequenceVariantId,
): PathToProp[] {
  if (!val(obj.template.sharedLinkPointer)) return []
  const tracks = val(
    obj.template.getMapOfValidSequenceTracks_forStudio(variant),
  )
  const out: PathToProp[] = []
  for (const leaf of iteratePropType(propConfig, path)) {
    if (isPropConfigComposite(leaf.conf)) continue
    if (!obj.template.isSharedPropPath(leaf.path)) continue
    if (typeof getDeep(tracks, leaf.path) === 'string') continue
    out.push(leaf.path)
  }
  return out
}

const staticEditors = (stateEditors: IStateEditors) =>
  stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject

const draftSheets = (
  stateEditors: IStateEditors,
  obj: SheetObject,
): SheetsById => {
  const address = sharedAddressOf(obj.template)
  const {_ensure} = stateEditors.coreByProject.historic.sheetsById
  return {
    [obj.address.sheetId]: _ensure(obj.address),
    ...(address ? {[address.sheetId]: _ensure(address)} : {}),
  }
}

/** Plain, for storing: a colour read from an object also has a `toString`. */
const shownValue = (obj: SheetObject, path: PathToProp) =>
  cloneDeepSerializableAndPrune(
    obj.getValueByPointer(pointerDeep(obj.propsP as $FixMe, path) as $FixMe),
  ) as SerializablePrimitive

const defaultValue = (template: SheetObjectTemplate, path: PathToProp) =>
  cloneDeepSerializableAndPrune(
    getDeep(template.getDefaultValues().getValue(), path),
  ) as SerializablePrimitive

/** Gives this sheet its own value for each prop, starting at what it shows now. */
export function overrideOnThisSheet(
  stateEditors: IStateEditors,
  obj: SheetObject,
  paths: PathToProp[],
  variant: SequenceVariantId,
): void {
  const sheets = draftSheets(stateEditors, obj)
  const target = ownAddress(obj, editedVariantOf(obj, sheets, variant))
  for (const path of paths) {
    if (getSharedPropLayer(obj, path, sheets, variant) !== 'shared') continue
    staticEditors(stateEditors).setValueOfPrimitiveProp({
      ...target,
      pathToProp: path,
      value: shownValue(obj, path),
    })
  }
}

/** Drops this sheet's own values, so it follows the shared ones again. */
export function dropValuesOnThisSheet(
  stateEditors: IStateEditors,
  obj: SheetObject,
  paths: PathToProp[],
  variant: SequenceVariantId,
): void {
  const sheets = draftSheets(stateEditors, obj)
  const sheetState = sheets[obj.address.sheetId]!
  const {objectKey} = obj.address
  for (const path of paths) {
    for (const v of new Set([variant, DEFAULT_SEQUENCE_VARIANT])) {
      const own = ownAddress(obj, v)
      if (storedStaticValue(sheets, own, path) === undefined) continue
      const encodedPath = encodePathToProp(path)
      // Unsetting also lets the default variant's animation back in.
      const wasMadeStatic =
        !isBackstageLiteStudioLocked() &&
        getSequenceStateFromSheet(sheetState, v)?.tracksByObject[
          objectKey
        ]?.unsequencedPropPaths?.includes(encodedPath)
      staticEditors(stateEditors).unsetValueOfPrimitiveProp({
        ...own,
        pathToProp: path,
      })
      if (!isBackstageLiteStudioLocked() && wasMadeStatic) {
        blockInheritedSequencePropOnVariantInSheet(
          sheetState,
          v,
          objectKey,
          encodedPath,
        )
      }
    }
  }
}

/**
 * Makes this sheet's values the shared ones, and drops the values the sheets
 * sharing the object had instead. A sequence variant on another sheet keeps
 * its own.
 */
export function shareValuesOnEverySheet(
  stateEditors: IStateEditors,
  obj: SheetObject,
  paths: PathToProp[],
  variant: SequenceVariantId,
): void {
  const shared = sharedAddressOf(obj.template)
  if (!shared) return
  const sheets = draftSheets(stateEditors, obj)
  const others = getTemplatesSharing(obj.template).filter(
    (t) => t !== obj.template,
  )

  for (const path of paths) {
    const sharers = others.filter((t) => t.isSharedPropPath(path))
    const value = shownValue(obj, path)
    const hasOwnValue =
      getSharedPropLayer(obj, path, sheets, variant) !== 'shared'
    // With nothing stored, each sheet shows its own default, which can differ.
    const defaultsDiffer = () =>
      storedStaticValue(sheets, shared, path) === undefined &&
      sharers.some((t) => !deepEqual(defaultValue(t, path), value))
    if (hasOwnValue || defaultsDiffer()) {
      staticEditors(stateEditors).setValueOfPrimitiveProp({
        ...shared,
        pathToProp: path,
        value,
      })
    }
    dropValuesOnThisSheet(stateEditors, obj, [path], variant)
    for (const other of sharers) {
      staticEditors(stateEditors).unsetValueOfPrimitiveProp({
        ...other.address,
        pathToProp: path,
      })
    }
  }
}

/**
 * "Reset to default". A prop that follows its shared value is reset on every
 * sheet; one this sheet overrides, or animates, is reset here only.
 */
export function resetPropToDefault(
  stateEditors: IStateEditors,
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
): void {
  const sheets = draftSheets(stateEditors, obj)
  const target = getStaticEditAddress(obj, path, sheets, variant)
  const isAnimated =
    !isBackstageLiteStudioLocked() &&
    typeof getDeep(
      obj.template.getMapOfValidSequenceTracks_forStudio(variant).getValue(),
      path,
    ) === 'string'

  if (target.sheetId !== obj.address.sheetId && !isAnimated) {
    staticEditors(stateEditors).unsetValueOfPrimitiveProp({
      ...target,
      pathToProp: path,
    })
    return
  }

  const editedVariant = editedVariantOf(obj, sheets, variant)
  if (isBackstageLiteStudioLocked()) {
    staticEditors(stateEditors).unsetValueOfPrimitiveProp({
      ...ownAddress(obj, editedVariant),
      pathToProp: path,
    })
  } else {
    stateEditors.coreByProject.historic.sheetsById.sequence.resetPrimitivePropOnVariant(
      {...ownAddress(obj, variant), pathToProp: path},
    )
  }

  // Without its own value the prop would show the shared one, not the default.
  const shared = sharedAddressOf(obj.template)
  if (
    editedVariant === DEFAULT_SEQUENCE_VARIANT &&
    shared &&
    obj.template.isSharedPropPath(path) &&
    storedStaticValue(sheets, shared, path) !== undefined
  ) {
    staticEditors(stateEditors).setValueOfPrimitiveProp({
      ...ownAddress(obj, editedVariant),
      pathToProp: path,
      value: defaultValue(obj.template, path),
    })
  }
}
