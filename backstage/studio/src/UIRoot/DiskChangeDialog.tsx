import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import React, {useEffect, useRef, useState} from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {projectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {
  DialogActions,
  DialogBox,
  DialogButton,
  DialogMessage,
  DialogOverlay,
  DialogTitle,
} from '@unseenco/backstage/studio/uiComponents/StudioDialog'
import {
  pendingDiskChanges,
  resolveDiskChange,
} from '@unseenco/backstage/studio/devServer/diskChanges'
import type {DiskChange} from '@unseenco/backstage/studio/devServer/diskChanges'

/**
 * Offers to load a state file that changed on disk outside Studio (a git
 * pull, a branch switch, an editor), one project at a time.
 */
const DiskChangeDialog: React.FC = () => {
  const pending = usePrism(() => {
    const change = pendingDiskChanges()[0]
    if (!change) return undefined
    const project = val(getStudio().projectsP)[change.projectId]
    return {
      change,
      hasUnsaved: !!project && projectHasDivergedFromSavedState(project),
    }
  }, [])

  if (!pending) return null
  return (
    <ChangeDialog
      key={`${pending.change.projectId}\n${pending.change.revision}`}
      change={pending.change}
      hasUnsaved={pending.hasUnsaved}
    />
  )
}

const ChangeDialog: React.FC<{change: DiskChange; hasUnsaved: boolean}> = ({
  change,
  hasUnsaved,
}) => {
  const loadRef = useRef<HTMLButtonElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    // With nothing to lose, loading is the likely answer.
    ;(hasUnsaved ? keepRef : loadRef).current?.focus()
  }, [])

  const answer = (choice: 'load' | 'keep') => {
    if (busy) return
    setBusy(true)
    void resolveDiskChange(change, choice)
  }

  const stopKeys = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      answer('keep')
    }
  }

  return (
    <DialogOverlay
      onKeyDown={stopKeys}
      onKeyUp={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      data-testid="DiskChangeDialog"
    >
      <DialogBox
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="backstage-disk-change-title"
        aria-describedby="backstage-disk-change-message"
      >
        <DialogTitle id="backstage-disk-change-title">
          {change.projectId}'s state file changed
        </DialogTitle>
        <DialogMessage id="backstage-disk-change-message">
          <p>
            The saved state for <strong>{change.projectId}</strong> changed on
            disk, from a git pull, a branch switch or an edit outside Studio.
          </p>
          <p>
            {hasUnsaved
              ? 'Loading it replaces your unpublished changes in this browser. Undo brings them back. Keeping yours means the next Publish writes them over the file.'
              : 'You have no unpublished changes, so loading it loses nothing.'}
          </p>
        </DialogMessage>
        <DialogActions>
          <DialogButton
            type="button"
            ref={keepRef}
            disabled={busy}
            onClick={() => answer('keep')}
          >
            {hasUnsaved ? 'Keep my changes' : 'Not now'}
          </DialogButton>
          <DialogButton
            type="button"
            ref={loadRef}
            disabled={busy}
            onClick={() => answer('load')}
          >
            Load file
          </DialogButton>
        </DialogActions>
      </DialogBox>
    </DialogOverlay>
  )
}

export default DiskChangeDialog
