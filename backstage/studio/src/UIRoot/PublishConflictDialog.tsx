import {useVal} from '@unseenco/backstage/react'
import React, {useEffect, useRef} from 'react'
import {
  DialogActions,
  DialogBox,
  DialogButton,
  DialogMessage,
  DialogOverlay,
  DialogTitle,
} from '@unseenco/backstage/studio/uiComponents/StudioDialog'
import {
  publishConflicts,
  resolvePublishConflicts,
} from '@unseenco/backstage/studio/devServer/publish'

/**
 * Asks before Publish overwrites a state file that changed on disk since the
 * page loaded it (a git pull, a branch switch, another tab).
 */
const PublishConflictDialog: React.FC = () => {
  const conflicts = useVal(publishConflicts.pointer)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (conflicts.length > 0) cancelRef.current?.focus()
  }, [conflicts.length])

  if (conflicts.length === 0) return null

  const ids = conflicts.map((c) => c.projectId)
  const stopKeys = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      void resolvePublishConflicts(false)
    }
  }

  return (
    <DialogOverlay
      onKeyDown={stopKeys}
      onKeyUp={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      data-testid="PublishConflictDialog"
    >
      <DialogBox
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="backstage-publish-conflict-title"
        aria-describedby="backstage-publish-conflict-message"
      >
        <DialogTitle id="backstage-publish-conflict-title">
          {ids.length === 1
            ? `${ids[0]}'s state file changed on disk`
            : 'State files changed on disk'}
        </DialogTitle>
        <DialogMessage id="backstage-publish-conflict-message">
          <p>
            The saved state for <strong>{ids.join(', ')}</strong> isn't what
            this page loaded. It may have come from a git pull, a branch switch
            or another tab.
          </p>
          <p>
            Replacing it writes your current state over it. Git still has the
            previous version.
          </p>
        </DialogMessage>
        <DialogActions>
          <DialogButton
            type="button"
            ref={cancelRef}
            onClick={() => void resolvePublishConflicts(false)}
          >
            Cancel
          </DialogButton>
          <DialogButton
            type="button"
            onClick={() => void resolvePublishConflicts(true)}
          >
            Replace {ids.length === 1 ? 'file' : 'files'}
          </DialogButton>
        </DialogActions>
      </DialogBox>
    </DialogOverlay>
  )
}

export default PublishConflictDialog
