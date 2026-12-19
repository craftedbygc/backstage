import React from 'react'
import styles from './Kbd.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

/** ⌘ drawn at cap height, so it lines up with the letters next to it. */
const CommandKey = () => (
  <svg
    className={styles.command}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    aria-hidden="true"
  >
    <path d="M6 6V4a2 2 0 1 0-2 2h8a2 2 0 1 0-2-2v8a2 2 0 1 0 2-2H4a2 2 0 1 0 2 2V6Z" />
  </svg>
)

export type KbdProps = React.HTMLAttributes<HTMLElement> & {
  /** The shortcut as text, e.g. `⌘S` or `Shift+D`. A `⌘` is drawn as an icon. */
  children: string
}

/** A keyboard shortcut (tray.css `.kbd`). */
export const Kbd: React.FC<KbdProps> = ({children, className, ...props}) => {
  const parts = children.split('⌘')
  return (
    <kbd {...props} className={cx(styles.kbd, className)} aria-label={children}>
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {i > 0 && <CommandKey />}
          {part}
        </React.Fragment>
      ))}
    </kbd>
  )
}
