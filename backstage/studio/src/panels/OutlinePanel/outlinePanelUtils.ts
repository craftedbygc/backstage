import type Project from '@unseenco/backstage/projects/Project'
import {useCallback} from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {useVal} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {STUDIO_PROJECT_ID} from '@unseenco/backstage/studio/remoteVersions/versionedProjects'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {MissingObject} from '@unseenco/backstage/studio/utils/createdObjects'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {
  formatOutlineNamespacePathKey,
  getOutlineNamespaceItemKey,
  resolveOutlineCollapsed,
} from '@unseenco/backstage-shared/utils/outlineNamespaces'

import {useSetting} from '@unseenco/backstage/studio/settings/settings'

export type NamespacedObjects = Map<
  string,
  {
    object?: SheetObject
    /** A saved object with this key whose factory couldn't make it. */
    missing?: MissingObject
    nested?: NamespacedObjects
    path: string[]
  }
>

export {
  formatOutlineNamespacePathKey,
  getOutlineNamespaceItemKey,
  parseOutlineNamespacePath,
} from '@unseenco/backstage-shared/utils/outlineNamespaces'

export {STUDIO_PROJECT_ID}

export function shouldShowSequenceVariantsInOutline(sheet: Sheet): boolean {
  return sheet.address.projectId !== STUDIO_PROJECT_ID
}

export function isSheetVisibleInOutline(sheet: Sheet): boolean {
  // Read via pointer so outline UI re-renders when visibility changes.
  return val(sheet.template.visibleInOutlineP)
}

export function isSheetObjectVisibleInOutline(object: SheetObject): boolean {
  if (isSheetPropsObjectKey(object.address.objectKey)) {
    return false
  }
  return object.template.isVisibleInOutline()
}

export function useCollapseStateInOutlinePanel(
  item:
    | Project
    | Sheet
    | {
        type: 'namespace'
        sheet: Sheet
        path: string[]
      }
    | {
        type: 'variant'
        sheet: Sheet
        variant: SequenceVariantId
      },
): {
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
} {
  const itemKey =
    item.type === 'namespace'
      ? getOutlineNamespaceItemKey(item.sheet.address.sheetId, item.path)
      : item.type === 'variant'
        ? `variant:${item.sheet.address.sheetId}:${item.variant}`
        : item.type === 'Backstage_Project'
          ? 'project'
          : item.type === 'Backstage_Sheet'
            ? `sheet:${item.address.sheetId}`
            : 'unknown'

  const projectId =
    item.type === 'namespace' || item.type === 'variant'
      ? item.sheet.address.projectId
      : item.address.projectId

  const explicitCollapsed = useVal(
    getStudio().atomP.ahistoric.projects.stateByProjectId[projectId]
      .collapsedItemsInOutline[itemKey],
  )

  const outlineNamespaceConfig =
    item.type === 'namespace'
      ? useVal(
          getStudio().atomP.ahistoric.coreByProject[projectId].sheetsById[
            item.sheet.address.sheetId
          ].outlineNamespaces[formatOutlineNamespacePathKey(item.path)],
        )
      : undefined

  const collapseFolders = useSetting('collapseOutlineFolders')
  const isCollapsed = resolveOutlineCollapsed(
    explicitCollapsed,
    outlineNamespaceConfig,
    item.type === 'namespace' && collapseFolders,
  )

  const setCollapsed = useCallback(
    (isCollapsed: boolean) => {
      getStudio().transaction(({stateEditors}) => {
        stateEditors.studio.ahistoric.projects.stateByProjectId.collapsedItemsInOutline.set(
          {projectId, isCollapsed, itemKey: itemKey},
        )
      })
    },
    [itemKey, projectId],
  )

  return {collapsed: isCollapsed, setCollapsed}
}

export function ensureNamespacePath(
  mutObjects: NamespacedObjects,
  path: string[],
): void {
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
    if (!existing.nested) {
      existing.nested = new Map()
    }
    return
  }

  if (!existing.nested) {
    existing.nested = new Map()
  }

  ensureNamespacePath(existing.nested, rest)
}
