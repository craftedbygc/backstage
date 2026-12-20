import type Project from '@unseenco/backstage/projects/Project'
import React, {useCallback} from 'react'
import BaseItem, {
  RowUnsavedDot,
} from '@unseenco/backstage/studio/panels/OutlinePanel/BaseItem'
import {FolderIcon} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineIcons'
import {projectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {DIVERGED_FROM_SAVED_STATE_TITLE} from '@unseenco/backstage/studio/propEditors/SavedStateDiamondWrapper'
import SheetsList from '@unseenco/backstage/studio/panels/OutlinePanel/SheetsList/SheetsList'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {usePrism} from '@unseenco/backstage/react'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {useCollapseStateInOutlinePanel} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import useChordial from '@unseenco/backstage/studio/uiComponents/chordial/useChodrial'
import {openInEditorMenuItems} from '@unseenco/backstage/studio/devServer/openInEditor'

const ProjectListItem: React.FC<{
  depth: number
  project: Project
}> = ({depth, project}) => {
  const selection = usePrism(() => getOutlineSelection(), [])

  const select = useCallback(() => {
    getStudio().transaction(({stateEditors}) => {
      stateEditors.studio.historic.panels.outline.selection.set([project])
    })
  }, [project])

  const {collapsed, setCollapsed} = useCollapseStateInOutlinePanel(project)
  const unsaved = usePrism(
    () => projectHasDivergedFromSavedState(project),
    [project],
  )

  const {targetRef} = useChordial(() => {
    return {
      menuTitle: `Project: ${project.address.projectId}`,
      items: openInEditorMenuItems(project.address.projectId),
    }
  })

  return (
    <BaseItem
      depth={depth}
      label={project.address.projectId}
      icon={<FolderIcon />}
      end={
        unsaved ? (
          <RowUnsavedDot title={DIVERGED_FROM_SAVED_STATE_TITLE} />
        ) : undefined
      }
      setIsCollapsed={setCollapsed}
      collapsed={collapsed}
      headerRef={targetRef}
      tooltip={`Project: ${project.address.projectId}`}
      children={<SheetsList project={project} depth={depth + 1} />}
      selectionStatus={
        selection.includes(project)
          ? 'selected'
          : selection.some(
              (s) => s.address.projectId === project.address.projectId,
            )
          ? 'descendant-is-selected'
          : 'not-selected'
      }
      select={select}
    />
  )
}

export default ProjectListItem
