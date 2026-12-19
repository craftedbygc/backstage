import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import React, {useRef, useState} from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {projectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {AlertDialog, Button} from '@unseenco/backstage/studio/primitives'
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

  const answer = (choice: 'load' | 'keep') => {
    if (busy) return
    setBusy(true)
    void resolveDiskChange(change, choice)
  }

  return (
    <AlertDialog
      open
      // Escape keeps the current state.
      onOpenChange={(open) => !open && answer('keep')}
      // With nothing to lose, loading is the likely answer.
      initialFocus={hasUnsaved ? keepRef : loadRef}
      width={360}
      data-testid="DiskChangeDialog"
      title={`${change.projectId}'s state file changed`}
      description={
        <>
          The saved state for <strong>{change.projectId}</strong> changed on
          disk, from a git pull, a branch switch or an edit outside Studio.
        </>
      }
      footer={
        <>
          <Button
            ref={keepRef}
            variant="quiet"
            disabled={busy}
            onClick={() => answer('keep')}
          >
            {hasUnsaved ? 'Keep my changes' : 'Not now'}
          </Button>
          <Button
            ref={loadRef}
            variant="primary"
            disabled={busy}
            onClick={() => answer('load')}
          >
            Load file
          </Button>
        </>
      }
    >
      <p>
        {hasUnsaved
          ? 'Loading it replaces your unpublished changes in this browser. Undo brings them back. Keeping yours means the next Publish writes them over the file.'
          : 'You have no unpublished changes, so loading it loses nothing.'}
      </p>
    </AlertDialog>
  )
}

export default DiskChangeDialog
