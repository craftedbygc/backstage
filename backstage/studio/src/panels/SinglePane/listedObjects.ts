/** What the single pane lists. Everything here is reactive. */
import {val} from '@unseenco/backstage/dataverse'
import type Project from '@unseenco/backstage/projects/Project'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {isSheetObject} from '@unseenco/backstage-shared/instanceTypes'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {propSubtreeMatches} from '@unseenco/backstage/studio/panels/DetailPanel/detailFilter'
import {sheetHasDetailsButtons} from '@unseenco/backstage/studio/panels/DetailPanel/detailsButtons/detailsButtonsRegistry'
import {
  STUDIO_PROJECT_ID,
  isSheetObjectVisibleInOutline,
  isSheetVisibleInOutline,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {
  getRegisteredSheetIds,
  getSheetOfSheetId,
  getSheetPropsObject,
} from '@unseenco/backstage/studio/selectors'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'

export const visibleObjectsOf = (sheet: Sheet): SheetObject[] =>
  Object.values(val(sheet.objectsP)).filter(
    (object): object is SheetObject =>
      isSheetObject(object) && isSheetObjectVisibleInOutline(object),
  )

/** A sheet without any of these would be an empty folder. */
const hasContent = (sheet: Sheet) =>
  visibleObjectsOf(sheet).length > 0 ||
  getSheetPropsObject(sheet) !== undefined ||
  sheetHasDetailsButtons(sheet) ||
  (!isDetailsOnly() && val(sheet.factories.statusP.names).length > 0)

export type ListedProject = {project: Project; sheets: Sheet[]}

export const readListedProjects = (): ListedProject[] =>
  Object.values(val(getStudio().projectsP))
    .filter(({address}) => address.projectId !== STUDIO_PROJECT_ID)
    .map((project) => ({
      project,
      sheets: getRegisteredSheetIds(project)
        .map((sheetId) => getSheetOfSheetId(project, sheetId))
        .filter(
          (sheet): sheet is Sheet =>
            sheet !== undefined &&
            isSheetVisibleInOutline(sheet) &&
            hasContent(sheet),
        ),
    }))
    .filter(({sheets}) => sheets.length > 0)

export const readListedObjects = (): SheetObject[] =>
  readListedProjects().flatMap(({sheets}) => sheets.flatMap(visibleObjectsOf))

const hasMatchingProps = (query: string, config: PropTypeConfig) =>
  config.type === 'compound' &&
  Object.entries(config.props).some(([key, sub]) =>
    propSubtreeMatches(query, key, sub),
  )

/** The sheet's own props and its objects, of which the filter leaves some. */
export function readSheetContent(sheet: Sheet, query: string) {
  const isMatch = ({template}: SheetObject) =>
    [template, ...val(template.showPropsOfPointer).map((o) => o.template)].some(
      ({configPointer}) => hasMatchingProps(query, val(configPointer)),
    )
  const sheetProps = getSheetPropsObject(sheet)
  return {
    objects: visibleObjectsOf(sheet).filter(
      (object) =>
        query === '' ||
        matchesOutlineQuery(query, object.address.objectKey) ||
        isMatch(object),
    ),
    sheetProps:
      sheetProps && (query === '' || isMatch(sheetProps))
        ? sheetProps
        : undefined,
  }
}
