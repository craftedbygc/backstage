import type Project from '@unseenco/backstage/projects/Project'
import type {SheetId} from '@unseenco/backstage-shared/utils/ids'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import {versionedProjects} from '@unseenco/backstage/studio/remoteVersions/versionedProjects'
import {
  objectKeysReferencedInSheet,
  sheetLevelDivergesFromSavedState,
  sheetObjectDivergesFromSavedState,
} from './objectHasDivergedFromSavedState'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'

/**
 * Returns true when any sheet in the project differs from the state loaded from
 * the on-disk JSON (`config.state` passed to `getProject()`).
 */
export function projectHasDivergedFromSavedState(project: Project): boolean {
  const saved = getSavedProjectState(project)
  return !!saved && projectDivergesFrom(project, saved)
}

/**
 * Whether Publish has anything to write: the project differs from its saved
 * state or, having none, holds any edit. The unsaved dots and counts need a
 * saved state to compare with and revert to, so they don't use this.
 */
export function projectHasUnpublishedChanges(project: Project): boolean {
  const saved: Pick<ProjectState_Historic, 'sheetsById'> = getSavedProjectState(
    project,
  ) ?? {sheetsById: {}}
  if (projectDivergesFrom(project, saved)) return true

  // Sequence lengths and frame rates don't belong to any object.
  const current = val(
    getStudio()!.atomP.historic.coreByProject[project.address.projectId],
  )
  return Object.entries(current?.sheetsById ?? {}).some(([sheetId, sheet]) =>
    sheetLevelDivergesFromSavedState(
      sheet,
      saved.sheetsById[sheetId as SheetId],
    ),
  )
}

function projectDivergesFrom(
  project: Project,
  onDiskProjectHistoric: Pick<ProjectState_Historic, 'sheetsById'>,
): boolean {
  const studio = getStudio()!
  const projectId = project.address.projectId

  const currentProjectHistoric = val(
    studio.atomP.historic.coreByProject[projectId],
  )
  const currentProjectAhistoric = val(
    studio.atomP.ahistoric.coreByProject[projectId],
  )

  const sheetIds = new Set<SheetId>([
    ...Object.keys(currentProjectHistoric?.sheetsById ?? {}),
    ...Object.keys(onDiskProjectHistoric.sheetsById ?? {}),
  ] as SheetId[])

  for (const sheetId of sheetIds) {
    const currentSheet = currentProjectHistoric?.sheetsById[sheetId]
    const onDiskSheet = onDiskProjectHistoric.sheetsById[sheetId]
    const currentAhistoricSheet = currentProjectAhistoric?.sheetsById?.[sheetId]

    const objectKeys = new Set([
      ...objectKeysReferencedInSheet(currentSheet),
      ...objectKeysReferencedInSheet(onDiskSheet),
    ])

    for (const objectKey of objectKeys) {
      if (
        sheetObjectDivergesFromSavedState(
          currentSheet,
          onDiskSheet,
          objectKey,
          currentAhistoricSheet,
        )
      ) {
        return true
      }
    }
  }

  return false
}

/** True when any loaded project has unsaved changes vs its `config.state`. */
export function studioHasDivergedFromSavedState(): boolean {
  const projects = val(getStudio().projectsP)

  for (const project of Object.values(projects)) {
    if (project && projectHasDivergedFromSavedState(project)) {
      return true
    }
  }

  return false
}

/** True when Publish has anything to write for some project. */
export function studioHasUnpublishedChanges(): boolean {
  const projects = versionedProjects(val(getStudio()!.projectsP))
  return Object.values(projects).some(
    (project) => !!project && projectHasUnpublishedChanges(project),
  )
}
