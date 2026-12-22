import {useVal} from '@unseenco/backstage/react'
import React, {useEffect, useRef, useState} from 'react'
import {aiBridgeState} from '@unseenco/backstage/studio/ai/bridge'
import {
  claudeSetup,
  connectPromptDone,
  finishConnectPrompt,
  refreshClaudeSetup,
  shouldOfferConnect,
} from '@unseenco/backstage/studio/ai/connectPrompt'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {Popover} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {signedInPerson} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {Agent} from '@unseenco/backstage/studio/uiComponents/icons'
import {useIsCollapsed} from './toolbarCollapse'
import peopleStyles from './people.module.css'
import styles from './toolbar.module.css'

const CONNECTORS_URL = 'https://claude.ai/customize/connectors/yours'
const NEW_CHAT_URL = 'https://claude.ai/new'
/**
 * The desktop app, from Claude's documented links
 * (https://support.claude.com/en/articles/14729294). There is none for its
 * connectors, and a page can't tell whether the app is installed, so this is
 * only ever offered next to the website.
 */
const NEW_CHAT_APP_URL = `claude://claude.ai/new?q=${encodeURIComponent(
  'Using Backstage, ',
)}`
const GUIDE_URL =
  'https://backstage.unseen.co/docs/guide/manual/remote-versions#connect-an-ai-agent'

const openTab = (url: string) =>
  window.open(url, '_blank', 'noopener,noreferrer')

/**
 * How to connect Claude, or how to start when that's done, for someone who is
 * signed in on a site with agents turned on. Goes for good once an agent makes a call (AgentButton takes its
 * place) or the person hides it.
 */
const ConnectAgentButton: React.FC = () => {
  const state = useVal(aiBridgeState.pointer)
  const done = useVal(connectPromptDone.pointer)
  const person = useVal(signedInPerson.pointer)
  const setup = useVal(claudeSetup.pointer)
  const collapsed = useIsCollapsed('connect')
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  // They connect it in another tab, then come back to this one.
  useEffect(() => {
    if (!open) return
    const refresh = () => void refreshClaudeSetup()
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [open])
  if (!shouldOfferConnect(state, done, open)) return null
  const label = setup ? 'Ask Claude' : 'Connect Claude'
  const email = person?.email && <strong>{person.email}</strong>

  return (
    <>
      <Tooltip content={label} disabled={open || !collapsed}>
        <Button
          ref={buttonRef}
          variant="quiet"
          icon={<Agent />}
          className={styles.connect}
          data-testid="GlobalToolbar-ConnectAgent"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <span data-label>{label}</span>
        </Button>
      </Tooltip>
      <Popover
        open={open}
        onOpenChange={setOpen}
        anchor={buttonRef}
        finalFocus={buttonRef}
        side="bottom"
        align="end"
        width={312}
        title={setup === 'connected' ? 'Claude is connected' : label}
        closeButton
        footer={
          <>
            <Button
              variant="ghost"
              data-testid="GlobalToolbar-ConnectAgentHide"
              onClick={finishConnectPrompt}
            >
              Don’t show again
            </Button>
            <Button
              variant="primary"
              data-testid="GlobalToolbar-ConnectAgentOpen"
              onClick={() => openTab(setup ? NEW_CHAT_URL : CONNECTORS_URL)}
            >
              {setup ? 'New chat' : 'Open connectors'}
            </Button>
          </>
        }
      >
        <p>
          Ask Claude for changes to this tab. Its edits stay a preview until you
          apply them.
        </p>
        {setup ? (
          <>
            {setup === 'automatic' && (
              <p>
                Your organisation connects Claude to Backstage for you, if you
                use the same email in Claude{email && <>: {email}</>}.
              </p>
            )}
            <p>
              Keep this tab open, start a new chat below or{' '}
              <a href={NEW_CHAT_APP_URL}>in the desktop app</a>, and ask for a
              change.
            </p>
            <p>
              {setup === 'automatic'
                ? 'Does Claude ask you to connect it? '
                : 'Can’t Claude find Backstage? '}
              <a href={CONNECTORS_URL} target="_blank" rel="noreferrer">
                Open connectors
              </a>
            </p>
          </>
        ) : (
          <ol className={peopleStyles.steps}>
            <li>
              In Claude’s connectors, find <strong>Backstage</strong> and press{' '}
              <strong>Connect</strong>. Not there?{' '}
              <a href={GUIDE_URL} target="_blank" rel="noreferrer">
                Add it yourself
              </a>
              .
            </li>
            <li>
              Sign in with the account you use here{email && <>: {email}</>}.
            </li>
            <li>Keep this tab open, start a new chat and ask for a change.</li>
          </ol>
        )}
      </Popover>
    </>
  )
}

export default ConnectAgentButton
