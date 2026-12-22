import {useVal} from '@unseenco/backstage/react'
import React, {useRef, useState} from 'react'
import {aiBridgeState} from '@unseenco/backstage/studio/ai/bridge'
import {
  connectPromptDone,
  finishConnectPrompt,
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
const GUIDE_URL =
  'https://backstage.unseen.co/docs/guide/manual/remote-versions#connect-an-ai-agent'

/**
 * How to connect Claude, for someone who is signed in on a site with agents
 * turned on. Goes for good once an agent makes a call (AgentButton takes its
 * place) or the person hides it.
 */
const ConnectAgentButton: React.FC = () => {
  const state = useVal(aiBridgeState.pointer)
  const done = useVal(connectPromptDone.pointer)
  const person = useVal(signedInPerson.pointer)
  const collapsed = useIsCollapsed('connect')
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  if (!shouldOfferConnect(state, done, open)) return null

  return (
    <>
      <Tooltip content="Connect Claude" disabled={open || !collapsed}>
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
          <span data-label>Connect Claude</span>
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
        title="Connect Claude"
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
              onClick={() =>
                window.open(CONNECTORS_URL, '_blank', 'noopener,noreferrer')
              }
            >
              Open connectors
            </Button>
          </>
        }
      >
        <p>
          Ask Claude for changes to this tab. Its edits stay a preview until you
          apply them.
        </p>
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
            Sign in with the account you use here
            {person?.email && (
              <>
                : <strong>{person.email}</strong>
              </>
            )}
            .
          </li>
          <li>Keep this tab open, start a new chat and ask for a change.</li>
        </ol>
      </Popover>
    </>
  )
}

export default ConnectAgentButton
