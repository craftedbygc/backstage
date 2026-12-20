import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import type {NotificationsStore} from '@unseenco/backstage/studio/notificationsStore'

/** A state file that changed on disk, as `pendingDiskChanges()` lists it. */
export type PendingDiskChange = {
  change: {projectId: ProjectId; revision: string}
  /** Studio has changes to that project that aren't published. */
  hasUnsaved: boolean
}

/**
 * Raises a notification, with Reload from disk / Keep mine, for each state
 * file that changed on disk. Call `sync` with the pending changes whenever
 * they change: each change is raised once (dismissing it without answering
 * leaves it be; Publish still asks before writing over the file), and a newer
 * change to the same project replaces the older one's notification.
 */
export function createDiskChangeNotifier(
  store: NotificationsStore,
  resolve: (
    change: PendingDiskChange['change'],
    choice: 'load' | 'keep',
  ) => void | Promise<void>,
) {
  /** `projectId + '\n' + revision` → notification id */
  const raised = new Map<string, {id: string; projectId: ProjectId}>()

  return {
    sync(pending: readonly PendingDiskChange[]) {
      for (const {change, hasUnsaved} of pending) {
        const key = `${change.projectId}\n${change.revision}`
        if (raised.has(key)) continue
        for (const [oldKey, old] of raised) {
          if (old.projectId !== change.projectId) continue
          store.dismiss(old.id)
          raised.delete(oldKey)
        }
        const id = store.add(
          {
            type: 'warning',
            title: `${change.projectId}'s state file changed`,
            message:
              `The saved state for **${change.projectId}** changed on disk, ` +
              `from a git pull, a branch switch or an edit outside Studio. ` +
              (hasUnsaved
                ? 'Reloading replaces your unpublished changes (Undo brings them back); keeping yours means the next Publish writes them over the file.'
                : 'You have no unpublished changes, so reloading loses nothing.'),
            docs: [],
            actions: [
              {
                label: 'Reload from disk',
                primary: !hasUnsaved,
                run: () => resolve(change, 'load'),
              },
              {
                label: 'Keep mine',
                primary: hasUnsaved,
                run: () => resolve(change, 'keep'),
              },
            ],
          },
          true,
        )
        raised.set(key, {id, projectId: change.projectId})
      }
    },
  }
}
