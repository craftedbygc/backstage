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
  startSignIn,
  submitAccessKey,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'

const KEY_REASONS = {
  save: "Saving a version needs this site's access key.",
  view: "Seeing versions needs this site's access key.",
  connect: 'Connecting an AI agent needs you to sign in.',
}

const SIGN_IN_REASONS = {
  save: 'Sign in to save a version. Your name goes on it.',
  view: 'Sign in to see versions.',
  connect:
    'Sign in so an AI agent you use can edit this tab for you. It only reaches your own tabs.',
}

/**
 * Asks people to sign in, or for the site access key, while
 * `accessKeyRequest` is set. A key is checked with the server before it's
 * kept in the browser.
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
  const [wantsKey, setWantsKey] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // A key can't connect an agent, so that reason only offers sign-in.
  const showKey =
    !request.canSignIn || (wantsKey && request.reason !== 'connect')
  if (!showKey)
    return <SignInContent request={request} onKey={() => setWantsKey(true)} />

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
      data-testid="AccessKeyDialog"
      title="Enter access key"
      description={
        <>
          {KEY_REASONS[request.reason]} Ask whoever runs this site for its key.
          It's kept in this browser, so you only enter it once.
        </>
      }
      footer={
        <>
          {request.canSignIn && (
            <Button
              variant="quiet"
              className={styles.footerLeft}
              onClick={() => setWantsKey(false)}
            >
              Sign in instead
            </Button>
          )}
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

const SignInContent: React.FC<{
  request: NonNullable<ReturnType<typeof accessKeyRequest.get>>
  onKey: () => void
}> = ({request, onKey}) => (
  <Dialog
    open
    onOpenChange={(open) => !open && cancelAccessKey()}
    data-testid="SignInDialog"
    title="Sign in"
    description={SIGN_IN_REASONS[request.reason]}
    footer={
      <>
        {request.reason !== 'connect' && (
          <Button
            variant="quiet"
            className={styles.footerLeft}
            data-testid="SignInDialog-UseKey"
            onClick={onKey}
          >
            Use a key instead
          </Button>
        )}
        <Button variant="quiet" onClick={cancelAccessKey}>
          Cancel
        </Button>
        <Button
          variant="primary"
          data-testid="SignInDialog-Google"
          disabled={request.signingIn}
          onClick={() => void startSignIn()}
        >
          {request.signingIn ? 'Waiting for sign-in…' : 'Sign in with Google'}
        </Button>
      </>
    }
  >
    {request.error ? (
      <div className={styles.error} role="alert">
        {request.error}
      </div>
    ) : null}
    {request.reason !== 'connect' && (
      <div className={styles.tip}>
        A site key can save versions, but can't connect an AI agent.
      </div>
    )}
  </Dialog>
)

export default AccessKeyDialog
