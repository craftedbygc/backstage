/** Which folders of the single pane are open. Saved with the outline's. */
import {val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {
  formatOutlineNamespacePathKey,
  getOutlineNamespaceItemKey,
  resolveOutlineCollapsed,
} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getObjectNamespacePath} from '@unseenco/backstage/studio/panels/OutlinePanel/objectTree'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {useSetting} from '@unseenco/backstage/studio/settings/settings'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'
import {readListedObjects, visibleObjectsOf} from './listedObjects'

/** A folder of the pane: an object, what's under its name, or both. */
export type FolderNode = {
  sheet: Sheet
  path: string[]
  object: SheetObject | undefined
}

const itemKeyOf = ({sheet, path, object}: FolderNode): string =>
  object
    ? `object:${sheet.address.sheetId}:${object.address.objectKey}`
    : getOutlineNamespaceItemKey(sheet.address.sheetId, path)

const collapsedItemsOf = ({sheet}: FolderNode) =>
  getStudio().atomP.ahistoric.projects.stateByProjectId[sheet.address.projectId]
    .collapsedItemsInOutline

export function useFolderOpen(
  {sheet, path, object}: FolderNode,
  /** While there are few objects, they start open. */
  objectsStartOpen: boolean,
): boolean {
  const collapseFolders = useSetting('collapseOutlineFolders')
  const pathKey = formatOutlineNamespacePathKey(path)
  return usePrism(() => {
    const {projectId, sheetId} = sheet.address
    const node = {sheet, path, object}
    return !resolveOutlineCollapsed(
      val(collapsedItemsOf(node)[itemKeyOf(node)]),
      object
        ? undefined
        : val(
            getStudio().atomP.ahistoric.coreByProject[projectId].sheetsById[
              sheetId
            ].outlineNamespaces[pathKey],
          ),
      collapseFolders || (object !== undefined && !objectsStartOpen),
    )
  }, [sheet, pathKey, object, objectsStartOpen, collapseFolders])
}

/**
 * Opens or closes a folder. An object's is also what selects it, so that
 * extensions show their handles on the one that's open.
 */
export function setFolderOpen(node: FolderNode, isOpen: boolean) {
  const {object, sheet} = node
  // Not in the transaction, which runs twice.
  const isSelected =
    object !== undefined && getOutlineSelection().includes(object)
  getStudio().transaction(({stateEditors}) => {
    const {ahistoric, historic} = stateEditors.studio
    ahistoric.projects.stateByProjectId.collapsedItemsInOutline.set({
      projectId: sheet.address.projectId,
      itemKey: itemKeyOf(node),
      isCollapsed: !isOpen,
    })
    // A visitor has no such handles, and selecting would be a step to undo.
    if (!object || isDetailsOnly()) return
    if (isOpen) historic.panels.outline.selection.set([object])
    else if (isSelected) historic.panels.outline.selection.set([])
  })
}

/** The saved keys of the object's folder and those it is in. */
function itemKeysTo(object: SheetObject): string[] {
  const {sheet} = object
  const pathOf = (other: SheetObject) => getObjectNamespacePath(other).join('/')
  const objectByPath = new Map(
    visibleObjectsOf(sheet).map((other) => [pathOf(other), other]),
  )
  const fullPath = getObjectNamespacePath(object)
  return [
    'project',
    `sheet:${sheet.address.sheetId}`,
    ...fullPath.map((_, i) => {
      const path = fullPath.slice(0, i + 1)
      return itemKeyOf({sheet, path, object: objectByPath.get(path.join('/'))})
    }),
  ]
}

function setItemsOpen(objects: SheetObject[], isOpen: boolean) {
  const {stateByProjectId} = getStudio().atomP.ahistoric.projects
  const changes = objects.flatMap((object) => {
    const {projectId} = object.address
    const collapsed = val(stateByProjectId[projectId].collapsedItemsInOutline)
    return itemKeysTo(object)
      .filter((itemKey) => collapsed?.[itemKey] !== !isOpen)
      .map((itemKey) => ({projectId, itemKey, isCollapsed: !isOpen}))
  })
  if (changes.length === 0) return
  getStudio().transaction(({stateEditors}) => {
    const {set} =
      stateEditors.studio.ahistoric.projects.stateByProjectId
        .collapsedItemsInOutline
    changes.forEach(set)
  })
}

/** Opens the object's folder and those it is in. */
export const openFoldersTo = (object: SheetObject) =>
  setItemsOpen([object], true)

export const setAllFoldersOpen = (isOpen: boolean) =>
  setItemsOpen(readListedObjects(), isOpen)
