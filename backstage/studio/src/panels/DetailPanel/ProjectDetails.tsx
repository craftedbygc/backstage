import type Project from '@unseenco/backstage/projects/Project'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import React, {useCallback, useState} from 'react'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {useVal} from '@unseenco/backstage/react'
import {exportProject} from '@unseenco/backstage/studio/utils/exportProject'
import {devServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import {
  publishPhase,
  publishToProject,
} from '@unseenco/backstage/studio/devServer/publish'
import styles from './DetailPanel.module.css'

const ExportTooltip = (
  <span className={styles.tipBody}>
    <p>
      This will create a JSON file with the state of your project. You can
      commit this file to your git repo and include it in your production
      bundle.
    </p>
    <p>
      If your project uses assets, this will also create a zip file with all the
      assets that you can unpack in your public folder.
    </p>
    <a
      href="https://backstage.unseen.co/docs/guide/build/projects#state"
      target="_blank"
    >
      Here is a quick guide on how to export to production.
    </a>
  </span>
)

const ProjectDetails: React.FC<{
  projects: Project[]
}> = ({projects}) => {
  const project = projects[0]

  const projectId = project.address.projectId

  const devServer = useVal(devServerStatus.pointer)
  const publishing = useVal(publishPhase.pointer)
  const canSaveToProject =
    devServer.state === 'connected' && devServer.projects.includes(projectId)

  const [downloaded, setDownloaded] = useState(false)

  const onExport = useCallback(async () => {
    if (!(await exportProject(project))) return
    setDownloaded(true)
    setTimeout(() => {
      setDownloaded(false)
    }, 2000)
  }, [project])

  return (
    <div className={styles.pd}>
      {canSaveToProject && (
        <Tooltip
          content="Write this project's state to its file through the Backstage dev server"
          wrap
        >
          <Button
            data-testid="ProjectDetails-SaveToProject"
            onClick={() => void publishToProject([projectId as ProjectId])}
            disabled={publishing.type !== 'idle'}
          >
            {publishing.type === 'saved'
              ? 'Saved to project'
              : `Save ${projectId} to project`}
          </Button>
        </Tooltip>
      )}
      <Tooltip content={ExportTooltip} wrap>
        <Button
          onClick={!downloaded ? onExport : undefined}
          disabled={downloaded}
        >
          {downloaded ? '(Exported)' : `Export ${projectId} to JSON`}
        </Button>
      </Tooltip>
    </div>
  )
}

export default ProjectDetails
