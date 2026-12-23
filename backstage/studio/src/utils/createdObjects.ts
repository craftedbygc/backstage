import type {
  SequenceClipSource,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {val} from '@unseenco/backstage/dataverse'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {
  SheetAddress,
  SheetObjectAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import {
  generateKeyframeId,
  generateSequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  KeyframeId,
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import {readObjectInSheetState} from '@unseenco/backstage-shared/utils/objectInSheetState'
import type {ObjectInSheetState} from '@unseenco/backstage-shared/utils/objectInSheetState'
import {getOutlineNamespaceItemKey} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import {isBackstageLiteStudioLocked} from './backstageLiteMode'
import type {ITransactionPrivateApi} from '@unseenco/backstage/studio/StudioStore/StudioStore'

type NewObjectAddress = WithoutSheetInstance<SheetObjectAddress>

/** A saved object that isn't on the page because its factory couldn't make it. */
export type MissingObject = {objectKey: ObjectAddressKey; reason: string}

const MAX_NAME_PART = 64

const splitKey = (key: string) => key.split(/\s*\/\s*/)

const sheetStateP = ({
  projectId,
  sheetId,
}: WithoutSheetInstance<SheetAddress>) =>
  getStudio().atomP.historic.coreByProject[projectId].sheetsById[sheetId]

/** The names of the factories the code registered on this sheet. */
export const getFactoryNames = (sheet: Sheet): readonly string[] =>
  val(sheet.factories.statusP.names)

/**
 * Whether Studio can duplicate and delete this object: a factory made it.
 * Objects made in code can't be removed from the code.
 */
export const isCreatedObject = (object: SheetObject): boolean =>
  val(object.sheet.factories.statusP.made).includes(object.address.objectKey)

/** The sheet's created objects that aren't on the page, and why. */
export function getMissingObjects(sheet: Sheet): MissingObject[] {
  const list = val(sheetStateP(sheet.address).createdObjects) ?? {}
  const {names, failed} = val(sheet.factories.statusP)
  const missing: MissingObject[] = []
  for (const [key, entry] of Object.entries(list)) {
    const objectKey = key as ObjectAddressKey
    // The code has an object of its own with this key, or it's still there
    // until the next tick.
    if (!entry || val(sheet.objectsP[objectKey])) continue
    if (!names.includes(entry.factory)) {
      missing.push({objectKey, reason: `No factory called ${entry.factory}`})
    } else if (failed.includes(key)) {
      missing.push({
        objectKey,
        reason: `The ${entry.factory} factory failed. See the console`,
      })
    }
  }
  return missing
}

const isTaken = (sheet: Sheet, key: string): boolean =>
  !!val(sheetStateP(sheet.address).createdObjects)?.[key as ObjectAddressKey] ||
  !!val(sheet.template.objectTemplatesP)[key as ObjectAddressKey]

/** `Star` and `Star 2` both continue with the next free `Star n`. */
function nextFree(name: string, isFree: (name: string) => boolean): string {
  const base = name.replace(/\s+\d+$/, '').slice(0, MAX_NAME_PART - 5)
  let n = base === name ? 2 : Number(/\d+$/.exec(name)![0]) + 1
  while (!isFree(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/** Created objects go in a folder named after their factory. */
const keyOfNewObject = (factoryName: string, name: string) =>
  `${factoryName} / ${splitKey(name.trim()).join(' / ')}`

/** The name the prompt starts with, e.g. `Light 3`. */
export const suggestObjectName = (sheet: Sheet, factoryName: string): string =>
  nextFree(
    `${factoryName.split('/').pop()!.trim()} 0`,
    (name) => !isTaken(sheet, keyOfNewObject(factoryName, name)),
  )

/** What's wrong with a new object's name; undefined if nothing is. */
export function objectNameError(
  sheet: Sheet,
  factoryName: string,
  name: string,
): string | undefined {
  const parts = splitKey(name.trim())
  if (name.trim() === '') return 'Give it a name'
  if (parts.some((part) => part === '')) {
    return 'Each part between slashes needs a name'
  }
  if (parts.some((part) => part.length > MAX_NAME_PART)) {
    return `Use ${MAX_NAME_PART} characters or fewer`
  }
  if (isTaken(sheet, keyOfNewObject(factoryName, name))) {
    return 'That name is taken'
  }
  return undefined
}

/** Opens the outline down to a new object's row. */
function revealNewObject(
  stateEditors: IStateEditors,
  {projectId, sheetId, objectKey}: NewObjectAddress,
) {
  const folders = splitKey(objectKey).slice(0, -1)
  for (const itemKey of [
    `sheet:${sheetId}`,
    ...folders.map((_, i) =>
      getOutlineNamespaceItemKey(sheetId, folders.slice(0, i + 1)),
    ),
  ]) {
    stateEditors.studio.ahistoric.projects.stateByProjectId.collapsedItemsInOutline.set(
      {projectId, itemKey, isCollapsed: false},
    )
  }
}

/** By address: core makes the objects on the next tick. */
function selectNewObjects(
  stateEditors: IStateEditors,
  addresses: NewObjectAddress[],
) {
  stateEditors.studio.historic.panels.outline.selection.setObjectsByAddress(
    addresses,
  )
  for (const address of addresses) revealNewObject(stateEditors, address)
}

/** Makes an object with a factory and selects it. One undo step. */
export function createObject(
  sheet: Sheet,
  factoryName: string,
  name: string,
): ObjectAddressKey {
  const objectKey = keyOfNewObject(factoryName, name) as ObjectAddressKey
  const {projectId, sheetId} = sheet.address
  getStudio().transaction(({stateEditors}) => {
    const {coreByProject} = stateEditors
    const address = {projectId, sheetId, objectKey}
    // Also clears what an earlier object with this name left behind.
    coreByProject.historic.sheetsById.replaceObject({
      ...address,
      object: {created: {factory: factoryName}},
    })
    coreByProject.ahistoric.sheetsById.replaceObjectValues({
      ...address,
      values: undefined,
    })
    setStudioActiveSequenceVariant(
      sheet.address,
      DEFAULT_SEQUENCE_VARIANT,
      stateEditors,
    )
    selectNewObjects(stateEditors, [address])
  })
  return objectKey
}

/** New ids for old ones, the same each time it's asked. */
function idMap<Id extends string>(generate: () => Id): (old: string) => Id {
  const ids = new Map<string, Id>()
  return (old) => {
    if (!ids.has(old)) ids.set(old, generate())
    return ids.get(old)!
  }
}

/**
 * The same object with ids of its own for its tracks and keyframes. Clips that
 * play the object's own keyframes play those of the copy.
 */
function withNewIds(
  object: ObjectInSheetState,
  original: Pick<SequenceClipSource, 'sheetId' | 'objectKey'>,
  copyKey: ObjectAddressKey,
  newTrackId: (old: string) => SequenceTrackId,
  newKeyframeId: (old: string) => KeyframeId,
): ObjectInSheetState {
  const {tracksByVariant} = object
  if (!tracksByVariant) return object
  return {
    ...object,
    tracksByVariant: Object.fromEntries(
      Object.entries(tracksByVariant).map(([variant, tracks]) => {
        // A track id is only unique within its variant.
        const newId = (id: string) => newTrackId(`${variant}/${id}`)
        return [
          variant,
          {
            ...tracks,
            trackData: Object.fromEntries(
              Object.entries(tracks.trackData).map(([id, track]) => [
                newId(id),
                track?.type === 'BasicKeyframedTrack'
                  ? {
                      ...track,
                      keyframes: track.keyframes.map((keyframe) => ({
                        ...keyframe,
                        id: newKeyframeId(`${variant}/${id}/${keyframe.id}`),
                      })),
                    }
                  : track?.type === 'SequenceClipTrack' &&
                      track.source.sheetId === original.sheetId &&
                      track.source.objectKey === original.objectKey
                    ? {...track, source: {...track.source, objectKey: copyKey}}
                    : track,
              ]),
            ),
            trackIdByPropPath: Object.fromEntries(
              Object.entries(tracks.trackIdByPropPath).map(([path, id]) => [
                path,
                newId(id!),
              ]),
            ),
          },
        ]
      }),
    ),
  }
}

/**
 * Copies created objects, with their values and keyframes, and selects the
 * copies. One undo step.
 */
export function duplicateObjects(objects: SheetObject[]): ObjectAddressKey[] {
  const copies: ObjectCopy[] = []
  for (const object of objects) copies.push(prepareCopy(object, copies))
  getStudio().transaction((api) => {
    for (const copy of copies) copy.make(api)
    selectNewObjects(
      api.stateEditors,
      copies.map(({address}) => address),
    )
  })
  return copies.map(({address}) => address.objectKey)
}

type ObjectCopy = {
  address: NewObjectAddress
  make: (api: Pick<ITransactionPrivateApi, 'stateEditors' | 'drafts'>) => void
}

/**
 * A copy of a created object, for a transaction to make. `earlier` are copies
 * that are made with it, whose names are taken.
 *
 * Shared values: the factory's `shared` option decides what the copy is linked
 * to, as for any object it makes. With a fixed key (`shared: 'Sun'`) the copy
 * is linked to the same shared object, so there is nothing to copy. With
 * `shared: true` each object shares under its own key, so the copy gets a
 * shared object of its own that starts with the same values.
 */
function prepareCopy(object: SheetObject, earlier: ObjectCopy[]): ObjectCopy {
  const {sheet} = object
  const {projectId, sheetId, objectKey} = object.address
  const {coreByProject} = getStudio().atomP.historic
  const sheetsById = val(coreByProject[projectId].sheetsById)

  const link = val(object.template.sharedLinkPointer)
  const sharedState =
    link?.objectKey === objectKey
      ? {
          sheetId: link.sheetId,
          sheet: sheetsById?.[link.sheetId] as SheetState_Historic | undefined,
        }
      : undefined

  const path = splitKey(objectKey)
  const folder = path.slice(0, -1)
  const keyFor = (name: string) => [...folder, name].join(' / ')
  const newKey = keyFor(
    nextFree(
      path[path.length - 1],
      (name) =>
        !isTaken(sheet, keyFor(name)) &&
        !readObjectInSheetState(sharedState?.sheet, keyFor(name)) &&
        !earlier.some(
          ({address}) =>
            address.sheetId === sheetId && address.objectKey === keyFor(name),
        ),
    ),
  ) as ObjectAddressKey

  // Made out here, as a transaction can run more than once (over a preview).
  const newTrackId = idMap(generateSequenceTrackId)
  const newKeyframeId = idMap(generateKeyframeId)
  const make: ObjectCopy['make'] = ({stateEditors, drafts}) => {
    const {historic, ahistoric} = stateEditors.coreByProject
    const saved = drafts.historic.coreByProject[projectId].sheetsById
    const own = readObjectInSheetState(saved[sheetId], objectKey)
    if (!own?.created) return
    historic.sheetsById.replaceObject({
      projectId,
      sheetId,
      objectKey: newKey,
      object: withNewIds(
        own,
        {sheetId, objectKey},
        newKey,
        newTrackId,
        newKeyframeId,
      ),
    })
    if (sharedState) {
      const shared = readObjectInSheetState(
        saved[sharedState.sheetId],
        objectKey,
      )
      if (shared) {
        historic.sheetsById.replaceObject({
          projectId,
          sheetId: sharedState.sheetId,
          objectKey: newKey,
          object: shared,
        })
      }
    }
    ahistoric.sheetsById.replaceObjectValues({
      projectId,
      sheetId,
      objectKey: newKey,
      values: val(
        getStudio().atomP.ahistoric.coreByProject[projectId].sheetsById[sheetId]
          .staticOverrides.byObject[objectKey],
      ),
    })
  }
  return {address: {projectId, sheetId, objectKey: newKey}, make}
}

/**
 * Deletes created objects with their values and keyframes. One undo step.
 * Values they share stay: other sheets may use them.
 */
export function deleteObjects(addresses: NewObjectAddress[]): void {
  getStudio().transaction(({stateEditors}) => {
    const {historic} = stateEditors.studio
    for (const {projectId, sheetId, objectKey} of addresses) {
      const address = {projectId, sheetId, objectKey}
      stateEditors.coreByProject.historic.sheetsById.replaceObject({
        ...address,
        object: undefined,
      })
      if (!isBackstageLiteStudioLocked()) {
        historic.projects.stateByProjectId.stateBySheetId.sequenceEditor.forgetObject(
          address,
        )
      }
      historic.panels.outline.selection.removeObject(address)
    }
  })
}
