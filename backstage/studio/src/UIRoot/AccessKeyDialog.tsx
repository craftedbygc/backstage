import {useVal} from '@unseenco/backstage/react'
import React, {useRef, useState} from 'react'
import {
  Button,
  Dialog,
  FieldLabel,
  TextInput,
} from '@unseenco/backstage/studio/primitives'
import styles from './AccessKeyDialog.module.css'
import {
  accessKeyRequest,
  cancelAccessKey,
  submitAccessKey,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'

const REASONS = {
  save: "Saving a version needs this site's access key.",
  view: "Seeing versions needs this site's access key.",
}

/**
 * Asks for the site access key while `accessKeyRequest` is set. The key is
 * checked with the server before it's kept in the browser.
 */
const AccessKeyDialog: React.FC = () => {
  const request = useVal(accessKeyRequest.pointer)
  if (!request) return null
  return <Content request={request} />
}

const Content: React.FC<{
  request: NonNullable<ReturnType<typeof accessKeyRequest.get>>
}> = ({request}) => {
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const canSubmit = !request.checking && value.trim() !== ''
  const submit = () => {
    if (canSubmit) void submitAccessKey(value)
  }

  return (
    <Dialog
      open
      // Escape and the backdrop cancel.
      onOpenChange={(open) => !open && cancelAccessKey()}
      initialFocus={inputRef}
      width={360}
      data-testid="AccessKeyDialog"
      title="Enter access key"
      description={
        <>
          {REASONS[request.reason]} Ask whoever runs this site for its key. It's
          kept in this browser, so you only enter it once.
        </>
      }
      footer={
        <>
          <Button variant="quiet" onClick={cancelAccessKey}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="backstage-access-key-form"
            disabled={!canSubmit}
          >
            Continue
          </Button>
        </>
      }
    >
      <form
        id="backstage-access-key-form"
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <FieldLabel htmlFor="backstage-access-key-input">Access key</FieldLabel>
        <TextInput
          id="backstage-access-key-input"
          ref={inputRef}
          className={styles.key}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="bs_site_…"
          spellCheck={false}
          autoComplete="off"
          error={!!request.error}
        />
        {request.error ? (
          <div className={styles.error} role="alert">
            {request.error}
          </div>
        ) : null}
      </form>
      <div className={styles.tip}>
        Tip: a link with <code>?gui=bs_site_…</code> does this for you.
      </div>
    </Dialog>
  )
}

export default AccessKeyDialog
