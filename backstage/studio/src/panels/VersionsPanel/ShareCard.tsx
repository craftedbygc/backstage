import {useVal} from '@unseenco/backstage/react'
import React, {useEffect, useRef, useState} from 'react'
import {
  Button,
  FieldLabel,
  TextInput,
} from '@unseenco/backstage/studio/primitives'
import {
  getAuthorName,
  signedInPerson,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {shareVersion} from '@unseenco/backstage/studio/remoteVersions/shareVersion'
import type {PlacedVersion} from '@unseenco/backstage/studio/remoteVersions/types'
import styles from './VersionsPanel.module.css'

/** Confirms moving a version from this computer to the versions server. */
const ShareCard: React.FC<{
  version: PlacedVersion
  onDone: () => void
}> = ({version, onDone}) => {
  const person = useVal(signedInPerson.pointer)
  const [authorName, setAuthorName] = useState(getAuthorName)
  const [sharing, setSharing] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const canShare = !sharing && (!!person || authorName.trim() !== '')

  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('input, button[type="submit"]')
      ?.focus()
  }, [])

  const submit = async () => {
    if (!canShare) return
    setSharing(true)
    const ok = await shareVersion(version, person ? '' : authorName)
    // On success the row goes with the version.
    setSharing(false)
    if (ok) onDone()
  }

  return (
    <form
      ref={formRef}
      className={styles.card}
      aria-label="Share version"
      data-testid="VersionsPanel-ShareCard"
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
        Move “{version.label}” to the versions server? Everyone on this site
        will see it.
      </p>
      {person ? null : (
        <div>
          <FieldLabel htmlFor="backstage-share-author">Your name</FieldLabel>
          <TextInput
            id="backstage-share-author"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            autoComplete="name"
          />
        </div>
      )}
      <div className={styles.cardActions}>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!canShare}>
          Share
        </Button>
      </div>
    </form>
  )
}

export default ShareCard
