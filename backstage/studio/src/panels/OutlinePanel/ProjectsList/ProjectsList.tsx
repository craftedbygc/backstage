import {val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React from 'react'
import ProjectListItem from './ProjectListItem'

/** The outline's top level: one item per project. */
const ProjectsList: React.FC<{}> = () => {
  return usePrism(() => {
    const projects = val(getStudio().projectsP)

    return (
      <>
        {Object.keys(projects).map((projectId) => {
          const project = projects[projectId]
          return (
            <ProjectListItem
              depth={0}
              project={project}
              key={`projectListItem-${projectId}`}
            />
          )
        })}
      </>
    )
  }, [])
}

export default ProjectsList
