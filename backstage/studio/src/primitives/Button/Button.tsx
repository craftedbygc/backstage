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
  /** Pins a state for the gallery. */
  'data-pin'?: PinnedState
}

/**
 * Studio's text button (tray.css `.btn`).
 *
 * ```tsx
 * <Button variant="primary" onClick={save}>Save version</Button>
 * ```
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {variant = 'secondary', selected, icon, className, children, ...props},
    ref,
  ) {
    return (
      <button
        ref={ref}
        type="button"
        {...props}
        className={cx(styles.button, className)}
        data-variant={variant}
        data-selected={selected ? '' : undefined}
        data-has-icon={icon ? '' : undefined}
        aria-pressed={selected === undefined ? props['aria-pressed'] : selected}
      >
        {icon && <span className={styles.icon}>{icon}</span>}
        {children}
      </button>
    )
  },
)
