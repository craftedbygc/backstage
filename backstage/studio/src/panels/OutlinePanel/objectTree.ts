/** The folders that the slashes in object keys make. */
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {val} from '@unseenco/backstage/dataverse'
import {
  compareOutlineEntries,
  minOutlineOrder,
} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {MissingObject} from '@unseenco/backstage/studio/utils/createdObjects'
import {
  ensureNamespacePath,
  parseOutlineNamespacePath,
} from './outlinePanelUtils'
import type {NamespacedObjects} from './outlinePanelUtils'

/** Reactive, for the folders the sheet declares. */
export function buildObjectTree(
  sheet: Sheet,
  objects: SheetObject[],
  missingObjects: MissingObject[],
  withEmptyFolders: boolean,
): NamespacedObjects {
  const root: NamespacedObjects = new Map()
  objects.forEach((object) => {
    addToNamespace(root, {object}, getObjectNamespacePath(object))
  })
  missingObjects.forEach((missing) => {
    addToNamespace(root, {missing}, splitObjectKey(missing.objectKey))
  })

  const outlineNamespaces = val(
    getStudio().atomP.ahistoric.coreByProject[sheet.address.projectId]
      .sheetsById[sheet.address.sheetId].outlineNamespaces,
  )
  if (outlineNamespaces && withEmptyFolders) {
    Object.keys(outlineNamespaces).forEach((namespacePathKey) => {
      ensureNamespacePath(
        root,
        parseOutlineNamespacePath(
          namespacePathKey,
          'sheet.declareOutlineNamespace',
        ),
      )
    })
  }
  return root
}

function getNamespaceOrder(entry: {
  object?: SheetObject
  nested?: NamespacedObjects
}): number | undefined {
  let order = entry.object?.template.getOutlineOrder()
  if (entry.nested) {
    for (const child of entry.nested.values()) {
      order = minOutlineOrder(order, getNamespaceOrder(child))
    }
  }
  return order
}

/** Every object in a folder and the folders in it, in the order of their rows. */
export const listObjectsIn = (namespace: NamespacedObjects): SheetObject[] =>
  sortNamespaceEntries(namespace).flatMap(([, {object, nested}]) => [
    ...(object ? [object] : []),
    ...(nested ? listObjectsIn(nested) : []),
  ])

/** Alphabetical (natural, case-insensitive), with `outlineOrder` priority first. */
export function sortNamespaceEntries(namespace: NamespacedObjects) {
  return [...namespace.entries()]
    .map(([label, entry]) => ({
      label,
      entry,
      order: getNamespaceOrder(entry),
    }))
    .sort(compareOutlineEntries)
    .map(({label, entry}) => [label, entry] as const)
}

function addToNamespace(
  mutObjects: NamespacedObjects,
  item: {object: SheetObject} | {missing: MissingObject},
  path: string[],
) {
  const [next, ...rest] = path
  let existing = mutObjects.get(next)
  if (!existing) {
    existing = {
      nested: undefined,
      object: undefined,
      path: [...path],
    }
    mutObjects.set(next, existing)
  }

  if (rest.length === 0) {
    console.assert(
      !existing.object,
      'expect not to have existing object with same name',
      {existing, item},
    )
    Object.assign(existing, item)
  } else {
    if (!existing.nested) {
      existing.nested = new Map()
    }

    addToNamespace(existing.nested, item, rest)
  }
}

/** The parts of the object's key: the folders it's in, then its name. */
export function getObjectNamespacePath(object: SheetObject): string[] {
  let existing = OBJECT_SPLITS_MEMO.get(object)
  if (!existing) {
    existing = splitObjectKey(object.address.objectKey)
    console.assert(existing.length > 0, 'expected not empty')
    OBJECT_SPLITS_MEMO.set(object, existing)
  }
  return existing
}
/**
 * Relying on the fact we try to "sanitize paths" earlier.
 * Go look for `sanifySlashedPath` in a `utils/slashedPaths.ts`.
 */
const RE_SPLIT_BY_SLASH_WITHOUT_WHITESPACE = /\s*\/\s*/g
const splitObjectKey = (key: string) =>
  key.split(RE_SPLIT_BY_SLASH_WITHOUT_WHITESPACE)
const OBJECT_SPLITS_MEMO = new WeakMap<SheetObject, string[]>()
