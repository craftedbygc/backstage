import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import type React from 'react'
import {useEffect} from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {projectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {
  pendingDiskChanges,
  resolveDiskChange,
} from '@unseenco/backstage/studio/devServer/diskChanges'
import {createDiskChangeNotifier} from '@unseenco/backstage/studio/devServer/diskChangeNotifications'
import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'

const notifier = createDiskChangeNotifier(
  notificationsStore,
  (change, choice) => resolveDiskChange(change, choice),
)

/**
 * Raises a notification, with Reload from disk / Keep mine, when a state file
 * changes on disk outside Studio (a git pull, a branch switch, an editor).
 */
const DiskChangeNotifier: React.FC = () => {
  const pending = usePrism(() => {
    const projects = val(getStudio().projectsP)
    return pendingDiskChanges().map((change) => {
      const project = projects[change.projectId]
      return {
        change,
        hasUnsaved: !!project && projectHasDivergedFromSavedState(project),
      }
    })
  }, [])

  useEffect(() => notifier.sync(pending), [pending])

  return null
}

export default DiskChangeNotifier
