import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'

/** Internal project used by Studio extensions via `studio.getStudioProject()`. */
export const STUDIO_PROJECT_ID = 'Studio' as ProjectId

/** Studio's own project is internal: versions never record, diff or count it. */
export function isVersionedProject(projectId: string): boolean {
  return projectId !== STUDIO_PROJECT_ID
}

/** The projects versions apply to: every project but Studio's own. */
export function versionedProjects<P>(
  projects: Record<string, P>,
): Record<string, P> {
  const out: Record<string, P> = {}
  for (const [id, project] of Object.entries(projects)) {
    if (isVersionedProject(id)) out[id] = project
  }
  return out
}
