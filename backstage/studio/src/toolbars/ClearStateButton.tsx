import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useRef, useState} from 'react'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {Menu, MenuItem} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {Popover} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import {ArrowClockwise} from '@unseenco/backstage/studio/uiComponents/icons'

type Target = 'project' | 'studio'

const confirmations: Record<
  Target,
  {title: string; body: string; run: () => void}
> = {
  project: {
    title: 'Clear project state?',
    body: 'This removes all keyframes, sheets and other project animation data. Studio preferences are kept.',
    run: () => void getStudio().clearProjectPersistentStorage(),
  },
  studio: {
    title: 'Clear studio state?',
    body: 'This resets the panel layout, the sequencer’s scroll and zoom, and other studio preferences. Project animation data is kept.',
    run: () => getStudio().clearStudioPersistentStorage(),
  },
}

/**
 * The Clear state menu. Each item asks first, in a popover anchored to the
 * button (behaviour rule: destructive actions confirm in place, not in a
 * browser dialog).
 */
const ClearStateButton: React.FC = () => {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [confirming, setConfirming] = useState<Target | undefined>()
  const confirmation = confirming ? confirmations[confirming] : undefined

  return (
    <>
      <Menu
        tooltip="Clear state"
        trigger={
          <IconButton
            ref={buttonRef}
            label="Clear state"
            data-testid="GlobalToolbar-ClearStateButton"
            selected={confirming !== undefined ? true : undefined}
          >
            <ArrowClockwise />
          </IconButton>
        }
      >
        <MenuItem onClick={() => setConfirming('project')}>
          Clear project state…
        </MenuItem>
        <MenuItem onClick={() => setConfirming('studio')}>
          Clear studio state…
        </MenuItem>
      </Menu>
      <Popover
        open={confirming !== undefined}
        onOpenChange={(open) => {
          if (!open) setConfirming(undefined)
        }}
        anchor={buttonRef}
        finalFocus={buttonRef}
        side="bottom"
        align="start"
        width={300}
        title={confirmation?.title}
        closeButton
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(undefined)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-testid="GlobalToolbar-ClearStateConfirm"
              onClick={() => {
                confirmation?.run()
                setConfirming(undefined)
              }}
            >
              Clear
            </Button>
          </>
        }
      >
        {confirmation?.body}
      </Popover>
    </>
  )
}

export default ClearStateButton
