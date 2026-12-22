import {useVal} from '@unseenco/backstage/react'
import React, {useRef, useState} from 'react'
import {displayAgentName} from '@unseenco/backstage/studio/ai/callRunner'
import {
  aiBridgeDisconnected,
  aiBridgeState,
} from '@unseenco/backstage/studio/ai/bridge'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Popover} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {Agent} from '@unseenco/backstage/studio/uiComponents/icons'
import styles from './people.module.css'

/**
 * Shows once an agent has made a call to this tab (over the dev server's MCP
 * endpoint or the hosted relay). It names the agent as the agent reports itself,
 * which is untrusted text: it's only ever shown as text, trimmed. Its popover
 * stops (or resumes) listening.
 */
const AgentButton: React.FC = () => {
  const state = useVal(aiBridgeState.pointer)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const disconnected = state.status === 'disconnected'
  if (!disconnected && (state.status === 'off' || !state.mcpClient)) {
    return null
  }
  const name = displayAgentName(state.mcpClient?.name, 'The agent')
  const status = disconnected
    ? 'disconnected'
    : state.status === 'retrying'
      ? 'reconnecting'
      : 'connected'
  const label = `${name} ${status}`
  return (
    <>
      <Tooltip content={label} disabled={open}>
        <IconButton
          ref={buttonRef}
          label={label}
          className={styles.agent}
          data-status={status}
          data-testid="GlobalToolbar-AgentButton"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Agent />
          <span className={styles.mark} />
        </IconButton>
      </Tooltip>
      <Popover
        open={open}
        onOpenChange={setOpen}
        anchor={buttonRef}
        finalFocus={buttonRef}
        side="bottom"
        align="end"
        width={292}
        aria-label={label}
        bare
      >
        <div className={styles.row}>
          <span className={styles.tile}>
            <Agent />
          </span>
          <div className={styles.who}>
            <strong>{name}</strong>
            <span role="status">
              {disconnected
                ? 'Disconnected'
                : status === 'reconnecting'
                  ? 'Reconnecting…'
                  : 'Connected to this tab'}
            </span>
          </div>
          <Button
            data-testid="GlobalToolbar-AgentToggle"
            onClick={() => aiBridgeDisconnected.set(!disconnected)}
          >
            {disconnected ? 'Reconnect' : 'Disconnect'}
          </Button>
        </div>
        <p className={styles.about}>
          {disconnected
            ? 'It can’t read or edit this tab.'
            : 'It can read this tab and preview edits. Edits stay a preview until you apply them.'}
        </p>
      </Popover>
    </>
  )
}

export default AgentButton
