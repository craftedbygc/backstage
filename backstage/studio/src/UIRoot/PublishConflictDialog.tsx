import {useVal} from '@unseenco/backstage/react'
import React, {useRef} from 'react'
import {AlertDialog, Button} from '@unseenco/backstage/studio/primitives'
import {
  publishConflicts,
  resolvePublishConflicts,
} from '@unseenco/backstage/studio/devServer/publish'

/**
 * Asks before Publish overwrites a state file that changed on disk since the
 * page loaded it (a git pull, a branch switch, another tab), or one the page
 * never loaded.
 */
const PublishConflictDialog: React.FC = () => {
  const conflicts = useVal(publishConflicts.pointer)
  const cancelRef = useRef<HTMLButtonElement>(null)

  if (conflicts.length === 0) return null

  const ids = conflicts.map((c) => c.projectId)
  const neverLoaded = conflicts.every((c) => c.neverLoaded)
  const what = neverLoaded ? 'already exists' : 'changed on disk'

  return (
    <AlertDialog
      open
      // Escape cancels.
      onOpenChange={(open) => !open && void resolvePublishConflicts(false)}
      initialFocus={cancelRef}
      data-testid="PublishConflictDialog"
      title={
        ids.length === 1
          ? `${ids[0]}'s state file ${what}`
          : neverLoaded
            ? 'State files already exist'
            : 'State files changed on disk'
      }
      description={
        neverLoaded ? (
          <>
            This page didn't load the saved state for{' '}
            <strong>{ids.join(', ')}</strong>. To work from it, cancel and pass
            the file to <code>getProject()</code> as <code>state</code>.
          </>
        ) : (
          <>
            The saved state for <strong>{ids.join(', ')}</strong> isn't what
            this page loaded. It may have come from a git pull, a branch switch
            or another tab.
          </>
        )
      }
      footer={
        <>
          <Button
            ref={cancelRef}
            variant="quiet"
            onClick={() => void resolvePublishConflicts(false)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => void resolvePublishConflicts(true)}
          >
            Replace {ids.length === 1 ? 'file' : 'files'}
          </Button>
        </>
      }
    >
      <p>
        Replacing it writes your current state over it. Git still has the
        previous version.
      </p>
    </AlertDialog>
  )
}

export default PublishConflictDialog
