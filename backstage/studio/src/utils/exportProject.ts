import type Project from '@unseenco/backstage/projects/Project'
import {getAllPossibleAssetIDs} from '@unseenco/backstage-shared/utils/assets'
import {stringifyProjectState} from '@unseenco/backstage-shared/utils/stringifyProjectState'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {notify} from '@unseenco/backstage/studio/notify'
import {
  downloadFile as saveFile,
  projectStateFileName,
} from '@unseenco/backstage/studio/utils/downloadFile'
import {fetchServedAsset} from '@unseenco/backstage/studio/utils/fetchServedAsset'

/**
 * Downloads the project's state file, and a zip of the assets it uses.
 *
 * @returns Whether it worked. If not, a notification says why.
 */
export async function exportProject(project: Project): Promise<boolean> {
  const {projectId} = project.address
  const slugifiedProjectId = projectId.replace(/[^\w\d'_\-]+/g, ' ').trim()

  // get all possible asset ids referenced by either static props or keyframes
  const allValues = getAllPossibleAssetIDs(project)

  const blobs = new Map<string, Blob>()

  try {
    // only export assets that are referenced by the project
    await Promise.all(
      allValues.map(async (value) => {
        const assetUrl = project.assetStorage.getAssetUrl(value)

        const response = await fetchServedAsset(assetUrl, value)
        if (response) {
          blobs.set(value, await response.blob())
        }
      }),
    )
  } catch (e) {
    notify.error(
      `Failed to access assets`,
      `Export aborted. Failed to access assets at ${
        project.config.assets?.baseUrl || '/'
      }. This is likely due to a CORS issue.`,
    )

    // abort the export
    return false
  }

  if (blobs.size > 0) {
    // Loaded on demand: jszip installs a global setImmediate polyfill when
    // it evaluates, which React's scheduler would otherwise pick up.
    const {default: JSZip} = await import('jszip')
    const zip = new JSZip()

    for (const [assetID, blob] of blobs) {
      zip.file(assetID, blob)
    }

    const assetsFile = await zip.generateAsync({type: 'blob'})
    saveFile(assetsFile, `${slugifiedProjectId}.assets.zip`)
  }

  const str = stringifyProjectState(
    getStudio().createContentOfSaveFile(project.address.projectId),
  )

  saveFile(str, projectStateFileName(projectId))
  return true
}
