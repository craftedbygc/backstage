import {useVal} from '@unseenco/backstage/react'
import React, {useEffect, useRef, useState} from 'react'
import {
  Button,
  FieldLabel,
  TextArea,
  TextInput,
} from '@unseenco/backstage/studio/primitives'
import {
  getAuthorName,
  signedInPerson,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {requestPublish} from '@unseenco/backstage/studio/remoteVersions/publishRequests'
import type {PlacedVersion} from '@unseenco/backstage/studio/remoteVersions/types'
import styles from './VersionsPanel.module.css'

const MAX_NOTE_LENGTH = 2000

/** Asks the developers to publish a version, with an optional note. */
const RequestCard: React.FC<{
  version: PlacedVersion
  onDone: () => void
}> = ({version, onDone}) => {
  const person = useVal(signedInPerson.pointer)
  const [authorName, setAuthorName] = useState(getAuthorName)
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const canSend = !sending && (!!person || authorName.trim() !== '')

  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>(person || authorName ? 'textarea' : 'input')
      ?.focus()
  }, [])

  const submit = async () => {
    if (!canSend) return
    setSending(true)
    const ok = await requestPublish(version, {
      note,
      authorName: person ? undefined : authorName,
    })
    setSending(false)
    if (ok) onDone()
  }

  return (
    <form
      ref={formRef}
      className={styles.card}
      aria-label="Request publish"
      data-testid="VersionsPanel-RequestCard"
      onKeyDown={(e) => {
        // Keep typed keys away from Studio's shortcuts.
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          onDone()
        }
      }}
      onKeyUp={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <p className={styles.cardText}>
        Ask the developers to publish “{version.label}”? You’ll be told here
        when it’s live.
      </p>
      {person ? null : (
        <div>
          <FieldLabel htmlFor="backstage-request-author">Your name</FieldLabel>
          <TextInput
            id="backstage-request-author"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            autoComplete="name"
          />
        </div>
      )}
      <div>
        <FieldLabel htmlFor="backstage-request-note" aside="optional">
          Note
        </FieldLabel>
        <TextArea
          id="backstage-request-note"
          rows={2}
          maxLength={MAX_NOTE_LENGTH}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className={styles.cardActions}>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!canSend}>
          Request publish
        </Button>
      </div>
    </form>
  )
}

export default RequestCard
