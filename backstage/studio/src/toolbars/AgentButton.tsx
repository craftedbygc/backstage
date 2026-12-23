import {useVal} from '@unseenco/backstage/react'
import React, {useRef, useState} from 'react'
import {displayAgentName} from '@unseenco/backstage/studio/ai/callRunner'
import {
  aiBridgeDisconnected,
  aiBridgeState,
  localMcpServer,
  setLocalMcpServer,
} from '@unseenco/backstage/studio/ai/bridge'
import {checkDevServer} from '@unseenco/backstage/studio/devServer/devServerClient'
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
 * stops (or resumes) listening. Also shows, as disconnected, when this page's dev
 * server had MCP on and no longer answers; the popover then says how to fix it.
 */
const AgentButton: React.FC = () => {
  const state = useVal(aiBridgeState.pointer)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const unreachable = state.status === 'unreachable'
  const disconnected = state.status === 'disconnected'
  const hidden =
    !disconnected &&
    !unreachable &&
    (state.status === 'off' || !state.mcpClient)
  // Or the popover would open by itself the next time the button shows.
  if (hidden && open) setOpen(false)
  if (hidden) return null
  if (unreachable) {
    return (
      <UnreachableAgent open={open} setOpen={setOpen} buttonRef={buttonRef} />
    )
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
          onClick={() => setOpen(!open)}
        >
          <Agent />
          <span className={styles.mark} />
        </IconButton>
      </Tooltip>
      <Popover
        open={open}
        onOpenChange={setOpen}
        opener={buttonRef}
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

const UnreachableAgent: React.FC<{
  open: boolean
  setOpen: (open: boolean) => void
  buttonRef: React.RefObject<HTMLButtonElement | null>
}> = ({open, setOpen, buttonRef}) => {
  const server = useVal(localMcpServer.pointer)
  const [checking, setChecking] = useState(false)
  const url = server ? new URL(server, location.href) : undefined
  const label = 'Agent disconnected'
  const check = async () => {
    if (checking) return
    setChecking(true)
    await checkDevServer()
    setChecking(false)
  }
  return (
    <>
      <Tooltip content={label} disabled={open}>
        <IconButton
          ref={buttonRef}
          label={label}
          className={styles.agent}
          data-status="disconnected"
          data-testid="GlobalToolbar-AgentButton"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Agent />
          <span className={styles.mark} />
        </IconButton>
      </Tooltip>
      <Popover
        open={open}
        onOpenChange={setOpen}
        opener={buttonRef}
        side="bottom"
        align="end"
        width={300}
        title={label}
        closeButton
        footer={
          <>
            <Button
              variant="ghost"
              data-testid="GlobalToolbar-AgentHide"
              onClick={() => setLocalMcpServer(undefined)}
            >
              Hide
            </Button>
            <Button
              variant="primary"
              data-testid="GlobalToolbar-AgentCheck"
              aria-busy={checking}
              onClick={() => void check()}
            >
              {checking ? 'Checking…' : 'Check again'}
            </Button>
          </>
        }
      >
        <p>
          Agents reach this tab through the dev server at{' '}
          <strong>{url?.host}</strong>, which isn’t answering.
        </p>
        <p>
          {url?.origin === location.origin ? (
            'Start your dev server again on the same port, then check again.'
          ) : (
            <>
              Run <code>npx backstage dev --mcp</code> in your project, then
              check again.
            </>
          )}
        </p>
      </Popover>
    </>
  )
}

export default AgentButton
