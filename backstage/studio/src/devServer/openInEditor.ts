import {val} from '@unseenco/backstage/dataverse'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {notify} from '@unseenco/backstage/studio/notify'
import {devServerStatus, openStateFileInEditor} from './devServerClient'

/**
 * True when the dev server is connected and has a state file for this
 * project, so "Open in editor" can work. Reactive inside a prism.
 */
export function canOpenStateFile(projectId: string): boolean {
  const status = val(devServerStatus.pointer)
  return (
    status.state === 'connected' &&
    status.projects.includes(projectId) &&
    typeof status.revisions[projectId] === 'string'
  )
}

/** Opens the project's state file in the editor, at an object when given. */
export async function openInEditor(
  projectId: string,
  target: {sheetId?: string; objectKey?: string} = {},
): Promise<void> {
  const status = devServerStatus.get()
  if (status.state !== 'connected') return
  const res = await openStateFileInEditor(status.url, projectId, target)
  if (!res.ok) {
    notify.error("Couldn't open the editor", res.message, [], true)
  }
}

/**
 * The "Open in editor" menu item for a project or one of its objects, or
 * nothing when there's no dev server or state file. Reactive inside a prism.
 */
export function openInEditorMenuItems(
  projectId: string,
  target: {sheetId?: string; objectKey?: string} = {},
): ContextMenuItem[] {
  if (!canOpenStateFile(projectId)) return []
  return [
    {
      type: 'normal',
      label: target.objectKey ? 'Open in state file' : 'Open state file',
      callback: () => void openInEditor(projectId, target),
    },
  ]
}
