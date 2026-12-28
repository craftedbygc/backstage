import {notify} from '@unseenco/backstage/studio/notify'
import {noteVersionMoved} from './preview'
import {
  deleteVersion,
  getVersion,
  setAuthorName,
  versionsChanged,
  withAccess,
} from './remoteVersions'
import type {PlacedVersion} from './types'

/**
 * Moves a version from this computer to the versions server, where everyone on
 * the site sees it. The local one goes only once the server has its copy, so a
 * failure can leave two but never none.
 *
 * @param authorName - who saved it; a signed-in person's own name wins
 */
export async function shareVersion(
  version: PlacedVersion,
  authorName: string,
): Promise<boolean> {
  if (authorName) setAuthorName(authorName)
  try {
    const full = await getVersion(version)
    if (!full) return false
    const saved = await withAccess('save', (p) =>
      p.save(version.projectId, {
        state: full.state,
        baseState: full.baseState,
        label: version.label,
        note: version.note,
        author: {
          name: p.signIn?.person()?.name || authorName.trim() || 'Unknown',
        },
        source: {env: 'dev'},
        summary: version.summary,
      }),
    )
    if (!saved) return false // cancelled the key dialog
    noteVersionMoved(version, {...saved, place: 'remote'})
    versionsChanged.set(versionsChanged.get() + 1)
    if (await deleteVersion(version)) {
      notify.success(
        `Shared “${version.label}”`,
        'Everyone on this site can see it now.',
        [],
        true,
      )
    }
    return true
  } catch (e) {
    notify.error("Couldn't share the version", (e as Error).message, [], true)
    return false
  }
}
