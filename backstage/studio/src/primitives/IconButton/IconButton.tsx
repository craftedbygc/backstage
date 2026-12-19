import React from 'react'
import styles from './IconButton.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {PinnedState} from '@unseenco/backstage/studio/primitives/utils'

export type IconButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label'
> & {
  /** What the button does. Its accessible name; wrap it in a `Tooltip` to show it. */
  label: string
  /** `md` is the control height (28px), `sm` is 26px. */
  size?: 'md' | 'sm'
  /** `play` is the filled action-colour button (transport, Publish-like). */
  variant?: 'default' | 'play'
  /** An on/off button that is on. Sets `aria-pressed`. */
  selected?: boolean
  /** A count or short text in the top-right corner, e.g. unread notifications. */
  badge?: React.ReactNode
  /** Pins a state for the gallery. */
  'data-pin'?: PinnedState
}

/**
 * Studio's icon-only button (tray.css `.ib`).
 *
 * ```tsx
 * <Tooltip content="Notifications">
 *   <IconButton label="Notifications" badge={3}><BellIcon /></IconButton>
 * </Tooltip>
 * ```
 */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      label,
      size = 'md',
      variant = 'default',
      selected,
      badge,
      className,
      children,
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type="button"
        {...props}
        aria-label={label}
        className={cx(styles.button, className)}
        data-size={size}
        data-variant={variant}
        data-selected={selected ? '' : undefined}
        aria-pressed={selected === undefined ? props['aria-pressed'] : selected}
      >
        {children}
        {badge !== undefined && badge !== null && badge !== false && (
          <span className={styles.badge} aria-hidden="true">
            {badge}
          </span>
        )}
      </button>
    )
  },
)
