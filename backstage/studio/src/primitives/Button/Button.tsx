import React from 'react'
import styles from './Button.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {PinnedState} from '@unseenco/backstage/studio/primitives/utils'

export type ButtonVariant =
  | 'secondary'
  | 'primary'
  | 'ghost'
  | 'quiet'
  | 'danger'

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** `secondary` (a chip) by default. */
  variant?: ButtonVariant
  /**
   * An on/off button that is on. Sets `aria-pressed`, so only pass it to
   * buttons that toggle.
   */
  selected?: boolean
  /** An icon before the label. */
  icon?: React.ReactNode
  /**
   * Outlines a secondary button in a version side's colour, for actions that
   * take that side (the merge dialog's "Accept theirs").
   */
  tone?: 'remote' | 'local' | 'published'
  /** Pins a state for the gallery. */
  'data-pin'?: PinnedState
  ref?: React.Ref<HTMLButtonElement>
}

/**
 * Studio's text button (tray.css `.btn`).
 *
 * ```tsx
 * <Button variant="primary" onClick={save}>Save version</Button>
 * ```
 */
export function Button({
  variant = 'secondary',
  selected,
  icon,
  tone,
  className,
  children,
  ref,
  ...props
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      {...props}
      className={cx(styles.button, className)}
      data-variant={variant}
      data-selected={selected ? '' : undefined}
      data-tone={tone}
      data-has-icon={icon ? '' : undefined}
      aria-pressed={selected === undefined ? props['aria-pressed'] : selected}
    >
      {icon && <span className={styles.icon}>{icon}</span>}
      {children}
    </button>
  )
}
