import type Project from '@unseenco/backstage/projects/Project'
import getStudio from '@unseenco/backstage/studio/getStudio'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import React, {useCallback, useState} from 'react'
import styled from 'styled-components'
import DetailPanelButton from '@unseenco/backstage/studio/uiComponents/DetailPanelButton'
import JSZip from 'jszip'
import {notify} from '@unseenco/backstage/studio/notify'
import {getAllPossibleAssetIDs} from '@unseenco/backstage-shared/utils/assets'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {useVal} from '@unseenco/backstage/react'
import {
  downloadFile as saveFile,
  projectStateFileName,
} from '@unseenco/backstage/studio/utils/downloadFile'
import {devServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import {
  publishPhase,
  publishToProject,
} from '@unseenco/backstage/studio/devServer/publish'

const Container = styled.div``

const TheExportRow = styled.div`
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
`

const ExportTooltip = styled(BasicPopover)`
  display flex;
  flex-direction: column;
  gap: 1em;
  width: 280px;
  padding: 1em;
`

const ProjectDetails: React.FC<{
  projects: Project[]
}> = ({projects}) => {
  const project = projects[0]

  const projectId = project.address.projectId
  const slugifiedProjectId = projectId.replace(/[^\w\d'_\-]+/g, ' ').trim()
  const suggestedFileName = projectStateFileName(projectId)

  const devServer = useVal(devServerStatus.pointer)
  const publishing = useVal(publishPhase.pointer)
  const canSaveToProject =
    devServer.state === 'connected' && devServer.projects.includes(projectId)

  const [downloaded, setDownloaded] = useState(false)

  const exportProject = useCallback(async () => {
    // get all possible asset ids referenced by either static props or keyframes
    const allValues = getAllPossibleAssetIDs(project)

    const blobs = new Map<string, Blob>()

    try {
      // only export assets that are referenced by the project
      await Promise.all(
        allValues.map(async (value) => {
          const assetUrl = project.assetStorage.getAssetUrl(value)

          const response = await fetch(assetUrl)
          if (response.ok) {
            blobs.set(value, await response.blob())
          }
        }),
      )
    } catch (e) {
      notify.error(
        `Failed to access assets`,
        `Export aborted. Failed to access assets at ${
          project.config.assets?.baseUrl ?? '/'
        }. This is likely due to a CORS issue.`,
      )

      // abort the export
      return
    }

    if (blobs.size > 0) {
      const zip = new JSZip()

      for (const [assetID, blob] of blobs) {
        zip.file(assetID, blob)
      }

      const assetsFile = await zip.generateAsync({type: 'blob'})
      saveFile(assetsFile, `${slugifiedProjectId}.assets.zip`)
    }

    const str = JSON.stringify(
      getStudio().createContentOfSaveFile(project.address.projectId),
      null,
      2,
    )

    saveFile(str, suggestedFileName)

    setDownloaded(true)
    setTimeout(() => {
      setDownloaded(false)
    }, 2000)
  }, [project, suggestedFileName])

  const exportTooltip = usePopover(
    {debugName: 'ProjectDetails', pointerDistanceThreshold: 50},
    () => (
      <ExportTooltip>
        <p>
          This will create a JSON file with the state of your project. You can
          commit this file to your git repo and include it in your production
          bundle.
        </p>
        <p>
          If your project uses assets, this will also create a zip file with all
          the assets that you can unpack in your public folder.
        </p>
        <a
          href="https://backstage.unseen.co/docs/guide/manual/projects#state"
          target="_blank"
        >
          Here is a quick guide on how to export to production.
        </a>
      </ExportTooltip>
    ),
  )

  return (
    <>
      {exportTooltip.node}
      <Container>
        <TheExportRow>
          {canSaveToProject && (
            <DetailPanelButton
              data-testid="ProjectDetails-SaveToProject"
              onClick={() => void publishToProject([projectId as ProjectId])}
              disabled={publishing.type !== 'idle'}
              title="Write this project's state to its file through the Backstage dev server"
            >
              {publishing.type === 'saved'
                ? 'Saved to project'
                : `Save ${projectId} to project`}
            </DetailPanelButton>
          )}
          <DetailPanelButton
            onMouseEnter={(e) =>
              exportTooltip.open(e, e.target as unknown as HTMLButtonElement)
            }
            onClick={!downloaded ? exportProject : undefined}
            disabled={downloaded}
          >
            {downloaded ? '(Exported)' : `Export ${projectId} to JSON`}
          </DetailPanelButton>
        </TheExportRow>
      </Container>
    </>
  )
}

export default ProjectDetails
