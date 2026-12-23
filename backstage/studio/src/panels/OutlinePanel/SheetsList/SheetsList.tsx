import {
  getRegisteredSheetIds,
  getSheetOfSheetId,
} from '@unseenco/backstage/studio/selectors'
import {usePrism} from '@unseenco/backstage/react'
import React from 'react'
import {SheetItem} from './SheetItem'
import type Project from '@unseenco/backstage/projects/Project'
import {
  isSheetObjectVisibleInOutline,
  isSheetVisibleInOutline,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import {getOutlineSearchQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearch'
import {getMissingObjects} from '@unseenco/backstage/studio/utils/createdObjects'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {val} from '@unseenco/backstage/dataverse'

function sheetMatchesQuery(
  sheet: NonNullable<ReturnType<typeof getSheetOfSheetId>>,
  query: string,
): boolean {
  if (!query) return true
  if (matchesOutlineQuery(query, sheet.address.sheetId)) return true
  return (
    Object.values(val(sheet.objectsP)).some(
      (object) =>
        object != null &&
        isSheetObjectVisibleInOutline(object) &&
        matchesOutlineQuery(query, object.address.objectKey),
    ) ||
    getMissingObjects(sheet).some(({objectKey}) =>
      matchesOutlineQuery(query, objectKey),
    )
  )
}

const SheetsList: React.FC<{
  project: Project
  depth: number
}> = ({project, depth}) => {
  return usePrism(() => {
    if (!project) return null

    const registeredSheetIds = getRegisteredSheetIds(project)
    const query = getOutlineSearchQuery()

    return (
      <>
        {registeredSheetIds
          .filter((sheetId) => {
            const sheet = getSheetOfSheetId(project, sheetId)
            return sheet
              ? isSheetVisibleInOutline(sheet) &&
                  sheetMatchesQuery(sheet, query)
              : false
          })
          .map((sheetId) => {
            return (
              <SheetItem
                depth={depth}
                sheetId={sheetId}
                key={`sheet-${sheetId}`}
                project={project}
              ></SheetItem>
            )
          })}
      </>
    )
  }, [project, depth])
}

export default SheetsList
