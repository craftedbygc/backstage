import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useEffect, useRef} from 'react'
import styled from 'styled-components'
import {generateDiskStateRevision} from '@unseenco/backstage/studio/StudioStore/generateDiskStateRevision'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 1000;
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(2px);
  font-family: var(--studio-font-ui);
`

const Dialog = styled.div`
  width: 100%;
  max-width: 420px;
  padding: 20px;
  border-radius: 8px;
  background: var(--studio-panel-bg, #282b2f);
  border: 1px solid var(--studio-border-hover);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
  color: var(--studio-text-value);
`

const Title = styled.h2`
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--studio-text-root);
`

const Message = styled.div`
  font-size: 12px;
  line-height: 1.5;
  color: var(--studio-text-label);

  & p + p {
    margin-top: 8px;
  }

  & strong {
    font-weight: 600;
    color: var(--studio-text-value);
  }

  & a {
    color: inherit;
  }
`

const Actions = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 18px;
`

const Button = styled.button`
  flex: 1;
  padding: 8px 12px;
  border-radius: var(--studio-radius);
  border: 1px solid var(--studio-border-hover);
  background: var(--studio-surface);
  color: var(--studio-text-focus);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  appearance: none;

  &:hover {
    background: var(--studio-surface-hover);
    border-color: var(--studio-focus-ring);
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: 2px;
  }
`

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
