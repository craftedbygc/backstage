import {useVal} from '@unseenco/backstage/react'
import React from 'react'
import styles from './PreviewBar.module.css'
import {Button} from '@unseenco/backstage/studio/primitives'
import {
  dismissEditingNotice,
  editFromPreviewedVersion,
  exitPreview,
  previewState,
} from '@unseenco/backstage/studio/remoteVersions/preview'
import {relativeTime} from '@unseenco/backstage/studio/remoteVersions/relativeTime'

/**
 * Shows while a saved version is previewed, and once after "Edit from this
 * version", so it's always clear whose animation is on screen.
 */
const PreviewBar: React.FC = () => {
  const state = useVal(previewState.pointer)
  if (!state) return null
  const {version} = state

  if (state.type === 'editing') {
    return (
      <div className={styles.bar} role="status" data-testid="PreviewBar">
        <span className={styles.dot} />
        <span className={styles.text}>
          Now editing from <strong>{version.label}</strong>. Save it as a new
          version when you're done.
        </span>
        <span className={styles.actions}>
          <Button variant="quiet" onClick={dismissEditingNotice}>
            OK
          </Button>
        </span>
      </div>
    )
  }

  return (
    <div className={styles.bar} role="status" data-testid="PreviewBar">
      <span className={styles.dot} />
      <span className={styles.text}>
        Previewing <strong>{version.label}</strong> ·{' '}
        {version.place === 'remote' ? `${version.author.name} · ` : null}
        {relativeTime(version.createdAt)} ·{' '}
        {state.deletedRemotely ? (
          <span className={styles.warning}>
            deleted, this preview is the last copy
          </span>
        ) : (
          'read-only, your edits are kept'
        )}
      </span>
      <span className={styles.actions}>
        <Button variant="quiet" onClick={editFromPreviewedVersion}>
          Edit from this version
        </Button>
        <Button
          variant="quiet"
          data-testid="PreviewBar-Exit"
          onClick={exitPreview}
        >
          Exit preview
        </Button>
      </span>
    </div>
  )
}

export default PreviewBar
