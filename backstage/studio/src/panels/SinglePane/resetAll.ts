import {val} from '@unseenco/backstage/dataverse'
import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {projectHasUnpublishedChanges} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'

/** Whether anything differs from what was saved. Reactive. */
export const canResetAll = (): boolean =>
  Object.values(val(getStudio().projectsP)).some(projectHasUnpublishedChanges)

/** Puts every value back to what the site came with, as one undo step. */
export function resetAll() {
  const projects = Object.values(val(getStudio().projectsP)).filter(
    projectHasUnpublishedChanges,
  )
  getStudio().transaction(({drafts}) => {
    for (const project of projects) {
      const saved: Pick<ProjectState_Historic, 'sheetsById'> =
        getSavedProjectState(project) ?? {sheetsById: {}}
      drafts.historic.coreByProject[project.address.projectId].sheetsById =
        saved.sheetsById
    }
  })
}
