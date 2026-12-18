import {Atom, val} from '@unseenco/backstage/dataverse'
import type Project from '@unseenco/backstage/projects/Project'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'

/**
 * State written to a project's file during this page's lifetime (by Publish
 * or Save to project). It replaces `config.state` as the "saved" baseline
 * until the page reloads and picks the new file up.
 */
const writtenStateByProject = new Atom<Record<ProjectId, OnDiskState>>({})

/**
 * The state Studio treats as saved for this project: whatever it last wrote to
 * the project's file, else `config.state` from `getProject()`. Reactive when
 * read inside a prism.
 */
export function getSavedProjectState(
  project: Project,
): OnDiskState | undefined {
  const written = val(
    writtenStateByProject.pointer[project.address.projectId as ProjectId],
  )
  return written ?? project.config.state
}

/** Records that `state` is now what's in the project's file. */
export function setWrittenProjectState(
  projectId: ProjectId,
  state: OnDiskState,
) {
  writtenStateByProject.setByPointer((p) => p[projectId], state)
}
