import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useEffect, useRef} from 'react'
import {AlertDialog, Button} from '@unseenco/backstage/studio/primitives'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'
import {generateDiskStateRevision} from '@unseenco/backstage/studio/StudioStore/generateDiskStateRevision'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {rememberStateContent} from '@unseenco/backstage-shared/utils/projectStateContentHash'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'

type Conflict = {projectId: ProjectId; onDiskState: OnDiskState}

/**
 * Blocking, full-screen dialog shown while any project's browser state is not
 * based on its on-disk (saved) state. It can only be dismissed by choosing
 * which state to keep. With several conflicting projects, they are resolved
 * one at a time.
 */
const StateConflictDialog: React.FC = () => {
  const conflict = usePrism((): Conflict | undefined => {
    const byProject = val(getStudio().atomP.ephemeral.coreByProject)
    for (const [projectId, state] of Object.entries(byProject)) {
      const loadingState = state?.loadingState
      if (loadingState?.type === 'browserStateIsNotBasedOnDiskState') {
        return {
          projectId: projectId as ProjectId,
          onDiskState: loadingState.onDiskState,
        }
      }
    }
    return undefined
  }, [])

  // The choice is for a developer. Visitors get what the site has now.
  const isDecided = isDetailsOnly()
  useEffect(() => {
    if (isDecided && conflict) replaceWithSaved(conflict)
  }, [isDecided, conflict])

  if (!conflict || isDecided) return null
  return <ConflictDialog key={conflict.projectId} conflict={conflict} />
}

function replaceWithSaved({projectId, onDiskState}: Conflict) {
  getStudio().transaction(({drafts}) => {
    drafts.historic.coreByProject[projectId] = onDiskState
    const ahistoric = drafts.ahistoric.coreByProject[projectId]!
    ahistoric.contentHashByRevision = rememberStateContent(
      ahistoric.contentHashByRevision,
      onDiskState,
    )
    drafts.ephemeral.coreByProject[projectId]!.loadingState = {
      type: 'loaded',
    }
  })
}

const ConflictDialog: React.FC<{conflict: Conflict}> = ({conflict}) => {
  const {projectId, onDiskState} = conflict
  const firstButtonRef = useRef<HTMLButtonElement>(null)

  /**
   * Not undo-safe, but once we switch to the new persistence scheme these
   * will be unnecessary anyway.
   */
  const keepMyChanges = () => {
    getStudio().transaction(({drafts, stateEditors}) => {
      const savedRevision = onDiskState.revisionHistory[0]
      // A file edited by hand can have a revision Studio already has.
      if (
        !drafts.historic.coreByProject[projectId].revisionHistory.includes(
          savedRevision,
        )
      ) {
        stateEditors.coreByProject.historic.revisionHistory.add({
          projectId,
          revision: savedRevision,
        })
      }
      stateEditors.coreByProject.historic.revisionHistory.add({
        projectId,
        revision: generateDiskStateRevision(),
      })
      const ahistoric = drafts.ahistoric.coreByProject[projectId]!
      ahistoric.contentHashByRevision = rememberStateContent(
        ahistoric.contentHashByRevision,
        onDiskState,
        drafts.historic.coreByProject[projectId].revisionHistory,
      )
      drafts.ephemeral.coreByProject[projectId]!.loadingState = {
        type: 'loaded',
      }
    })
  }

  return (
    <AlertDialog
      open
      // Only a choice closes it; Escape does nothing.
      onOpenChange={() => {}}
      initialFocus={firstButtonRef}
      data-testid="StateConflictDialog"
      title="Your changes conflict with the saved state"
      description={
        <>
          Project <strong>{projectId}</strong> has changes in this browser that
          aren't based on its saved state. The saved state has changed since you
          made them.
        </>
      }
      footer={
        <>
          <Button ref={firstButtonRef} onClick={keepMyChanges}>
            Keep my changes
          </Button>
          <Button variant="primary" onClick={() => replaceWithSaved(conflict)}>
            Use saved changes
          </Button>
        </>
      }
    >
      <p>
        Keep your changes to overwrite the saved state, or use the saved changes
        to discard the changes made in this browser.{' '}
        <a
          href="https://backstage.unseen.co/docs/guide/build/projects#state"
          target="_blank"
          rel="noreferrer"
        >
          Learn more
        </a>
      </p>
    </AlertDialog>
  )
}

export default StateConflictDialog
