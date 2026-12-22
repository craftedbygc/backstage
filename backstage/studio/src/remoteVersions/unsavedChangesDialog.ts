import {Atom, val} from '@unseenco/backstage/dataverse'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {agentEditLookup} from '@unseenco/backstage/studio/store/agentEdits'
import {pendingProjectChanges} from './remoteVersions'
import {versionedProjects} from './versionedProjects'
import {listUnsavedChanges, revertChangesInState} from './unsavedChanges'
import type {UnsavedChange} from './unsavedChanges'

/** Whether the unsaved changes dialog is open. */
export const unsavedChangesDialogOpen = new Atom(false)

export const openUnsavedChanges = () => unsavedChangesDialogOpen.set(true)
export const closeUnsavedChanges = () => unsavedChangesDialogOpen.set(false)

/**
 * Every prop that differs from the projects' saved state files: the changes
 * the "N unsaved changes" status counts (projects without a saved state
 * aren't counted there, so they aren't listed). Reads Studio's state, so a
 * prism around it follows edits.
 */
export function listPendingUnsavedChanges(): UnsavedChange[] {
  const byAgent = agentEditLookup(val(getStudio().atomP.historic))
  return listUnsavedChanges(
    pendingProjectChanges().filter((p) => p.hasSavedState),
  ).map((c) => (byAgent(c) ? {...c, byAgent: true} : c))
}

const getIn = (root: unknown, path: string[]): unknown =>
  path.reduce<unknown>(
    (v, k) =>
      v && typeof v === 'object'
        ? (v as Record<string, unknown>)[k]
        : undefined,
    root,
  )

/**
 * The value an object's prop has when nothing overrides it (its default), or
 * `undefined` when the object isn't loaded or it isn't an object's prop.
 */
export function defaultValueOf(change: UnsavedChange): unknown {
  const {objectKey} = change
  const propPath = change.raw.propPath
  if (objectKey === undefined || !propPath) return undefined
  const project = val(getStudio().projectsP)[change.projectId as ProjectId]
  const sheet = project && val(project.sheetTemplatesP[change.sheetId])
  const object = sheet && val(sheet.objectTemplatesP[objectKey as never])
  if (!object) return undefined
  return getIn(object.getDefaultValues().getValue(), propPath)
}

/**
 * Puts the changes back the way the projects' saved states have them, in one
 * Studio transaction (one undo step).
 */
export function revertUnsavedChanges(changes: UnsavedChange[]) {
  if (changes.length === 0) return
  const projects = versionedProjects(val(getStudio().projectsP))
  const byProject = new Map<string, UnsavedChange[]>()
  for (const c of changes) {
    byProject.set(c.projectId, [...(byProject.get(c.projectId) ?? []), c])
  }
  getStudio().transaction(({drafts}) => {
    for (const [projectId, list] of byProject) {
      const project = projects[projectId as ProjectId]
      const saved = project && getSavedProjectState(project)
      const draft = drafts.historic.coreByProject[projectId as ProjectId]
      if (!saved || !draft) continue
      revertChangesInState(draft as never, saved as never, list)
    }
  })
}
