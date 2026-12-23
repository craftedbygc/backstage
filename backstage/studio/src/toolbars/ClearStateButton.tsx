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
    title: 'Reset project state?',
    body: 'This removes all keyframes, sheets and other project animation data. Studio preferences are kept.',
    run: () => void getStudio().clearProjectPersistentStorage(),
  },
  studio: {
    title: 'Reset studio state?',
    body: 'This resets the panel layout, the sequencer’s scroll and zoom, and which panels are open. Your settings and project animation data are kept.',
    run: () => getStudio().clearStudioPersistentStorage(),
  },
}

type BaseUIEvent = React.MouseEvent & {preventBaseUIHandler?: () => void}

/**
 * The Reset state menu (it clears persisted state). Each item asks first, in a popover anchored to the
 * button (behaviour rule: destructive actions confirm in place, not in a
 * browser dialog).
 */
const ClearStateButton: React.FC = () => {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [confirming, setConfirming] = useState<Target | undefined>()
  const confirmation = confirming ? confirmations[confirming] : undefined

  // While the button's question is open, pressing the button closes that and
  // doesn't open the menu.
  const keepMenuClosed = (e: BaseUIEvent) => {
    if (confirming) e.preventBaseUIHandler?.()
  }

  return (
    <>
      <Menu
        tooltip="Reset state"
        trigger={
          <IconButton
            ref={buttonRef}
            label="Reset state"
            data-testid="GlobalToolbar-ClearStateButton"
            selected={confirming !== undefined ? true : undefined}
            onMouseDown={keepMenuClosed}
            onClick={(e) => {
              keepMenuClosed(e)
              setConfirming(undefined)
            }}
          >
            <ArrowClockwise />
          </IconButton>
        }
      >
        <MenuItem onClick={() => setConfirming('project')}>
          Reset project state…
        </MenuItem>
        <MenuItem onClick={() => setConfirming('studio')}>
          Reset studio state…
        </MenuItem>
      </Menu>
      <Popover
        open={confirming !== undefined}
        onOpenChange={(open) => {
          if (!open) setConfirming(undefined)
        }}
        opener={buttonRef}
        side="bottom"
        align="end"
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
              Reset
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
