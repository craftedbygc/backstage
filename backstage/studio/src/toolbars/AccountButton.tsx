import {useVal} from '@unseenco/backstage/react'
import React, {useRef, useState} from 'react'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Popover} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {
  cancelSignIn,
  remoteVersionsConfig,
  signedInPerson,
  signInToStudio,
  signOutOfStudio,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {Person} from '@unseenco/backstage/studio/uiComponents/icons'
import {initialsOf} from './initials'
import styles from './people.module.css'

const SignInForm: React.FC = () => {
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState<string | undefined>()
  // Straight from the click: the browser blocks the sign-in window otherwise.
  const signIn = async () => {
    if (waiting) return
    setWaiting(true)
    setError(undefined)
    setError(await signInToStudio())
    setWaiting(false)
  }
  return (
    <>
      <p>
        Put your name on the versions you save, and let an AI agent you use edit
        this tab.
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <Button
        variant="primary"
        data-testid="GlobalToolbar-SignInWithGoogle"
        aria-busy={waiting}
        onClick={() => void signIn()}
      >
        {waiting ? 'Waiting for sign-in…' : 'Sign in with Google'}
      </Button>
    </>
  )
}

/**
 * Who is signed in to the versions server, with Sign out; or Sign in, which is
 * what lets an agent connect. Only where the provider has sign-in.
 */
const AccountButton: React.FC = () => {
  const config = useVal(remoteVersionsConfig.pointer)
  const person = useVal(signedInPerson.pointer)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  if (!config?.provider.signIn) return null

  const name = person && (person.name || person.email)
  const label = name ? `Signed in as ${name}` : 'Sign in'
  const popover = {
    open,
    onOpenChange: (next: boolean) => {
      // Closing it gives up on a sign-in window that's still open.
      if (!next && !person) cancelSignIn()
      setOpen(next)
    },
    anchor: buttonRef,
    finalFocus: buttonRef,
    side: 'bottom',
    align: 'end',
  } as const

  return (
    <>
      <Tooltip content={label} disabled={open}>
        <IconButton
          ref={buttonRef}
          label={label}
          data-testid={
            person ? 'GlobalToolbar-Account' : 'GlobalToolbar-SignIn'
          }
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          {name ? (
            <span className={styles.avatar}>{initialsOf(name)}</span>
          ) : (
            <Person />
          )}
        </IconButton>
      </Tooltip>
      {person ? (
        <Popover {...popover} width={300} aria-label="Account" bare>
          <div className={styles.row}>
            <span className={styles.avatar} data-size="lg" aria-hidden="true">
              {initialsOf(name!)}
            </span>
            <div className={styles.who}>
              <strong>{name}</strong>
              {person.name && <span>{person.email}</span>}
            </div>
            <Button
              variant="ghost"
              data-testid="GlobalToolbar-SignOut"
              onClick={() => {
                setOpen(false)
                void signOutOfStudio()
              }}
            >
              Sign out
            </Button>
          </div>
        </Popover>
      ) : (
        <Popover {...popover} width={272} title="Sign in" closeButton>
          <SignInForm />
        </Popover>
      )}
    </>
  )
}

export default AccountButton
