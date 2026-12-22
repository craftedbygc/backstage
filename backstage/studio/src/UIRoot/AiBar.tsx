import {useVal} from '@unseenco/backstage/react'
import React, {useEffect, useId, useReducer, useState} from 'react'
import styles from './AiBar.module.css'
import {Button} from '@unseenco/backstage/studio/primitives'
import {ChevronDown} from '@unseenco/backstage/studio/uiComponents/icons'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {aiBridgeState} from '@unseenco/backstage/studio/ai/bridge'
import {getAiPreviewSession} from '@unseenco/backstage/studio/ai/previewSession'
import {displayAgentName} from '@unseenco/backstage/studio/ai/callRunner'
import {previewState} from '@unseenco/backstage/studio/remoteVersions/preview'

const ACTIVITY_MS = 5000
const MAX_LINES = 6

/**
 * The agent's pending edits, with Apply and Discard. The edit list is collapsed
 * until its toggle is clicked, so the bar doesn't cover the page. Between
 * previews it shows the last UI action or error for a few seconds; reads stay
 * quiet.
 */
const AiBar: React.FC = () => {
  const session = getAiPreviewSession(getStudio())
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  useEffect(() => session.subscribe(rerender), [session])

  const agent = displayAgentName(useVal(aiBridgeState.pointer.mcpClient)?.name)
  const activity = useVal(aiBridgeState.pointer.activity)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!activity) return
    setNow(Date.now())
    const left = activity.at + ACTIVITY_MS - Date.now()
    if (left <= 0) return
    const t = setTimeout(() => setNow(Date.now()), left + 10)
    return () => clearTimeout(t)
  }, [activity])

  // Each preview starts collapsed; edits added to it keep the list as it is.
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const {hasPending} = session
  useEffect(() => {
    if (!hasPending) setExpanded(false)
  }, [hasPending])

  // Sits below the version preview bar when both show.
  const shifted = !!useVal(previewState.pointer)
  const barClass = shifted ? `${styles.bar} ${styles.shifted}` : styles.bar

  if (hasPending) {
    const edits = session.edits
    const destructive = edits.filter((e) => e.destructive).length
    return (
      <div className={barClass} role="status" data-testid="AiBar">
        <div className={styles.head}>
          <button
            type="button"
            className={styles.toggle}
            data-testid="AiBar-Toggle"
            title={expanded ? 'Hide the edits' : 'Show the edits'}
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            onClick={() => setExpanded(!expanded)}
          >
            <span className={styles.dot} />
            <span className={styles.text}>
              <strong>{agent}'s preview</strong> · {edits.length} edit
              {edits.length === 1 ? '' : 's'}
              {destructive > 0 && (
                <span className={styles.warning}>
                  {' '}
                  · {destructive} replace{destructive === 1 ? 's' : ''} existing
                  keyframes
                </span>
              )}
            </span>
            <span className={styles.chevron} aria-hidden>
              <ChevronDown width={12} height={12} />
            </span>
          </button>
          <span className={styles.actions}>
            <Button
              variant="quiet"
              data-testid="AiBar-Apply"
              title={`Apply ${agent}'s edits (one undo step)`}
              onClick={() => session.commit()}
            >
              Apply
            </Button>
            <Button
              variant="quiet"
              data-testid="AiBar-Discard"
              title={`Drop ${agent}'s edits and keep your own`}
              onClick={() => session.discard()}
            >
              Discard
            </Button>
          </span>
        </div>
        {expanded && (
          <ul id={listId} className={styles.list}>
            {edits.slice(0, MAX_LINES).map((e, i) => (
              <li
                key={i}
                className={e.destructive ? styles.warning : undefined}
              >
                {e.destructive ? 'Replaces: ' : ''}
                {e.summary}
              </li>
            ))}
            {edits.length > MAX_LINES && (
              <li>and {edits.length - MAX_LINES} more</li>
            )}
          </ul>
        )}
      </div>
    )
  }

  if (activity && now - activity.at < ACTIVITY_MS) {
    return (
      <div className={barClass} role="status" data-testid="AiBar-Activity">
        <div className={styles.head}>
          <span
            className={
              activity.kind === 'error'
                ? `${styles.dot} ${styles.dotError}`
                : styles.dot
            }
          />
          <span className={styles.text}>{activity.text}</span>
        </div>
      </div>
    )
  }

  return null
}

export default AiBar
