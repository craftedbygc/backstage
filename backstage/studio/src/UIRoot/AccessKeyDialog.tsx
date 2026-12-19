import {useVal} from '@unseenco/backstage/react'
import React, {useEffect, useRef, useState} from 'react'
import styled from 'styled-components'
import {
  DialogActions as Actions,
  DialogBox,
  DialogButton as Button,
  DialogMessage as Message,
  DialogOverlay,
  DialogTitle as Title,
} from '@unseenco/backstage/studio/uiComponents/StudioDialog'
import {
  accessKeyRequest,
  cancelAccessKey,
  submitAccessKey,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'

const Overlay = styled(DialogOverlay)`
  background: var(--studio-overlay);
`

const Dialog = styled(DialogBox)`
  max-width: 380px;
  box-shadow: var(--studio-shadow-dialog);
`

const Label = styled.label`
  display: block;
  margin: 14px 0 6px;
  font-size: 11px;
  color: var(--studio-text-label);
`

const KeyInput = styled.input<{$invalid: boolean}>`
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid
    ${({$invalid}) =>
      $invalid ? 'var(--studio-conflict)' : 'var(--studio-border-hover)'};
  background: var(--studio-input-bg);
  color: var(--studio-text-focus);
  font-family: var(--studio-font-mono);
  font-size: 12px;
  outline: none;

  &:focus {
    border-color: ${({$invalid}) =>
      $invalid ? 'var(--studio-conflict)' : 'var(--studio-legacy-accent)'};
  }
`

const ErrorText = styled.div`
  margin-top: 6px;
  font-size: 11px;
  color: var(--studio-conflict);
`

const PrimaryButton = styled(Button)`
  background: var(--studio-legacy-accent);
  border-color: transparent;
  font-weight: 600;

  &:hover:not(:disabled) {
    background: var(--studio-accent-hover);
    border-color: transparent;
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`

const Tip = styled.div`
  margin-top: 14px;
  font-size: 11px;
  color: var(--studio-text-muted);

  & code {
    font-family: var(--studio-font-mono);
  }
`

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

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const canSubmit = !request.checking && value.trim() !== ''
  const submit = () => {
    if (canSubmit) void submitAccessKey(value)
  }

  // Keep keyboard input away from the studio's shortcuts and the page.
  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.type === 'keydown' && e.key === 'Escape') {
      e.preventDefault()
      cancelAccessKey()
    }
  }

  return (
    <Overlay
      onKeyDown={onKey}
      onKeyUp={onKey}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      data-testid="AccessKeyDialog"
    >
      <Dialog
        role="dialog"
        aria-modal="true"
        aria-label="Enter access key"
        aria-describedby="backstage-access-key-message"
      >
        <Title>Enter access key</Title>
        <Message id="backstage-access-key-message">
          {REASONS[request.reason]} Ask whoever runs this site for its key. It's
          kept in this browser, so you only enter it once.
        </Message>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <Label htmlFor="backstage-access-key-input">Access key</Label>
          <KeyInput
            id="backstage-access-key-input"
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="bs_site_…"
            spellCheck={false}
            autoComplete="off"
            $invalid={!!request.error}
            aria-invalid={!!request.error}
          />
          {request.error ? (
            <ErrorText role="alert">{request.error}</ErrorText>
          ) : null}
          <Actions>
            <Button type="button" onClick={cancelAccessKey}>
              Cancel
            </Button>
            <PrimaryButton type="submit" disabled={!canSubmit}>
              Continue
            </PrimaryButton>
          </Actions>
        </form>
        <Tip>
          Tip: a link with <code>?gui=bs_site_…</code> does this for you.
        </Tip>
      </Dialog>
    </Overlay>
  )
}

export default AccessKeyDialog
