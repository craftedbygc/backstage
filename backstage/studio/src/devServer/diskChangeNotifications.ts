import type {NewStudioNotification} from '@unseenco/backstage/studio/notificationsStore'

/**
 * The notification left after the disk-change dialog was answered with Keep:
 * it records the choice and offers to load the file after all.
 */
export function keptDiskChangeNotification(
  projectId: string,
  reload: () => void | Promise<void>,
): NewStudioNotification {
  return {
    type: 'info',
    title: `Kept your state for ${projectId}`,
    message: `**${projectId}**'s state file changed on disk and you kept the state in Studio. The next Publish writes it over the file.`,
    docs: [],
    actions: [{label: 'Reload from disk', run: reload}],
  }
}

/** The notification left after the disk-change dialog was answered with Load. */
export function loadedDiskChangeNotification(
  projectId: string,
): NewStudioNotification {
  return {
    type: 'success',
    title: `Loaded ${projectId} from its file`,
    message: 'Undo brings back the state you had before.',
    docs: [],
  }
}
