import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useEffect, useRef} from 'react'
import {
  DialogActions as Actions,
  DialogBox as Dialog,
  DialogButton as Button,
  DialogMessage as Message,
  DialogOverlay as Overlay,
  DialogTitle as Title,
} from '@unseenco/backstage/studio/uiComponents/StudioDialog'
import {generateDiskStateRevision} from '@unseenco/backstage/studio/StudioStore/generateDiskStateRevision'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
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

  if (!conflict) return null
  return <ConflictDialog key={conflict.projectId} conflict={conflict} />
}

const ConflictDialog: React.FC<{conflict: Conflict}> = ({conflict}) => {
  const {projectId, onDiskState} = conflict
  const firstButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    firstButtonRef.current?.focus()
  }, [])

  /**
   * Not undo-safe, but once we switch to the new persistence scheme these
   * will be unnecessary anyway.
   */
  const keepMyChanges = () => {
    getStudio().transaction(({drafts, stateEditors}) => {
      stateEditors.coreByProject.historic.revisionHistory.add({
        projectId,
        revision: onDiskState.revisionHistory[0],
      })
      stateEditors.coreByProject.historic.revisionHistory.add({
        projectId,
        revision: generateDiskStateRevision(),
      })
      drafts.ephemeral.coreByProject[projectId]!.loadingState = {
        type: 'loaded',
      }
    })
  }

  const useSavedChanges = () => {
    getStudio().transaction(({drafts}) => {
      drafts.historic.coreByProject[projectId] = onDiskState
      drafts.ephemeral.coreByProject[projectId]!.loadingState = {
        type: 'loaded',
      }
    })
  }

  // Keep keyboard input from reaching the studio's shortcuts or the page,
  // while still letting Tab / Enter / Space operate the buttons.
  const stopKeys = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') e.preventDefault()
  }

  return (
    <Overlay
      onKeyDown={stopKeys}
      onKeyUp={stopKeys}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      data-testid="StateConflictDialog"
    >
      <Dialog
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="backstage-state-conflict-title"
        aria-describedby="backstage-state-conflict-message"
      >
        <Title id="backstage-state-conflict-title">
          Your changes conflict with the saved state
        </Title>
        <Message id="backstage-state-conflict-message">
          <p>
            Project <strong>{projectId}</strong> has changes in this browser
            that aren't based on its saved state. The saved state has changed
            since you made them.
          </p>
          <p>
            Keep your changes to overwrite the saved state, or use the saved
            changes to discard the changes made in this browser.{' '}
            <a
              href="https://backstage.unseen.co/docs/guide/manual/projects#state"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
            </a>
          </p>
        </Message>
        <Actions>
          <Button type="button" ref={firstButtonRef} onClick={keepMyChanges}>
            Keep my changes
          </Button>
          <Button type="button" onClick={useSavedChanges}>
            Use saved changes
          </Button>
        </Actions>
      </Dialog>
    </Overlay>
  )
}

export default StateConflictDialog
