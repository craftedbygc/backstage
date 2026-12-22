import {Atom, val} from '@unseenco/backstage/dataverse'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {rememberStateContent} from '@unseenco/backstage-shared/utils/projectStateContentHash'
import {isVersionedProject} from '@unseenco/backstage/studio/remoteVersions/versionedProjects'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {ITransactionPrivateApi} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {notify} from '@unseenco/backstage/studio/notify'
import {
  getSavedProjectState,
  setWrittenProjectState,
} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {devServerStatus, readProjectStateFile} from './devServerClient'
import {
  keptDiskChangeNotification,
  loadedDiskChangeNotification,
} from './diskChangeNotifications'
import {publishConflicts, publishPhase} from './publish'

export type DiskChange = {
  projectId: ProjectId
  /** The file's latest revision, as the dev server last reported it. */
  revision: string
}

/** Answered changes, as `projectId + '\n' + revision`, so each asks once. */
const answered = new Atom<Record<string, true>>({})

const key = (c: DiskChange) => `${c.projectId}\n${c.revision}`

/**
 * State files that changed on disk outside Studio (a git pull, a branch
 * switch, an editor) and that Studio's state isn't based on. Reactive: read it
 * inside a prism. Empty while a publish or another state dialog is under way.
 */
export function pendingDiskChanges(): DiskChange[] {
  const status = val(devServerStatus.pointer)
  if (status.state !== 'connected') return []
  if (val(publishPhase.pointer).type === 'saving') return []
  if (val(publishConflicts.pointer).length > 0) return []

  const studio = getStudio()
  const projects = val(studio.projectsP)
  const done = val(answered.pointer)
  const changes: DiskChange[] = []
  for (const [id, revision] of Object.entries(status.revisions)) {
    if (revision === null) continue
    const projectId = id as ProjectId
    if (!isVersionedProject(projectId)) continue
    const project = projects[projectId]
    if (!project) continue
    // Still loading, or waiting on the browser-vs-file dialog.
    const loading = val(
      studio.atomP.ephemeral.coreByProject[projectId],
    )?.loadingState
    if (loading && loading.type !== 'loaded') continue
    if (getSavedProjectState(project)?.revisionHistory[0] === revision) {
      continue
    }
    // Studio's state already builds on that revision.
    const history = val(
      studio.atomP.historic.coreByProject[projectId].revisionHistory,
    ) as string[] | undefined
    if (history?.includes(revision)) continue
    const change = {projectId, revision}
    if (done[key(change)]) continue
    changes.push(change)
  }
  return changes
}

/**
 * Answers a disk change. Either way the file becomes Studio's saved baseline,
 * so the unsaved-changes count and the next Publish compare against it, and a
 * notification records the choice (after `keep`, with Reload from disk).
 * - `load`: replace Studio's state with the file's (one undoable step)
 * - `keep`: keep Studio's state; the next Publish writes it over the file
 */
export async function resolveDiskChange(
  change: DiskChange,
  choice: 'load' | 'keep',
): Promise<void> {
  answered.setByPointer((p) => p[key(change)], true)
  const status = devServerStatus.get()
  if (status.state !== 'connected') return

  const res = await readProjectStateFile(status.url, change.projectId)
  if (!res.ok) {
    notify.error(
      `Couldn't read ${change.projectId}'s state file`,
      res.message,
      [],
      true,
    )
    return
  }
  const onDisk: OnDiskState = res.state
  const diskRevision = onDisk.revisionHistory[0]

  const rememberFile = (drafts: ITransactionPrivateApi['drafts']) => {
    const ahistoric = drafts.ahistoric.coreByProject[change.projectId]
    if (!ahistoric) return
    ahistoric.contentHashByRevision = rememberStateContent(
      ahistoric.contentHashByRevision,
      onDisk,
      drafts.historic.coreByProject[change.projectId].revisionHistory,
    )
  }

  if (choice === 'load') {
    getStudio().transaction(
      ({drafts}) => {
        drafts.historic.coreByProject[change.projectId] = onDisk as never
        rememberFile(drafts)
      },
      {beneathPreview: true},
    )
  } else if (diskRevision !== undefined) {
    // Mark Studio's state as based on the file, as the browser-vs-file dialog
    // does, so it isn't asked about again.
    getStudio().transaction(({drafts, stateEditors}) => {
      stateEditors.coreByProject.historic.revisionHistory.add({
        projectId: change.projectId,
        revision: diskRevision,
      })
      rememberFile(drafts)
    })
  }
  setWrittenProjectState(change.projectId, onDisk)

  // The file may have moved on again while we were reading it.
  if (diskRevision !== undefined && diskRevision !== change.revision) {
    answered.setByPointer(
      (p) => p[`${change.projectId}\n${diskRevision}`],
      true,
    )
  }

  // Leave a record of the choice in the notifications panel.
  notificationsStore.add(
    choice === 'load'
      ? loadedDiskChangeNotification(change.projectId)
      : keptDiskChangeNotification(change.projectId, () =>
          resolveDiskChange(change, 'load'),
        ),
    true,
  )
}
