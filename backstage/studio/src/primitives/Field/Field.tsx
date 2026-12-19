import React from 'react'
import styles from './Field.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {PinnedState} from '@unseenco/backstage/studio/primitives/utils'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'

type FieldChrome = {
  /** Draws the error outline. */
  error?: boolean
  /** Pins a state for the gallery (on the wrapper). */
  'data-pin'?: PinnedState
  /** Class for the wrapper; `className` goes to the native element. */
  wrapperClassName?: string
}

export type TextInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'children'
> &
  FieldChrome & {
    /** A leading icon. */
    icon?: React.ReactNode
    /** A trailing slot, e.g. a unit or a small button. */
    end?: React.ReactNode
  }

/**
 * Studio's single-line text field (tray.css `.field`). `ref` and every other
 * attribute go to the `<input>`.
 *
 * ```tsx
 * <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
 * ```
 */
export const TextInput = React.forwardRef<HTMLInputElement, TextInputProps>(
  function TextInput(
    {
      error,
      icon,
      end,
      wrapperClassName,
      className,
      disabled,
      'data-pin': pin,
      ...props
    },
    ref,
  ) {
    return (
      <div
        className={cx(styles.field, wrapperClassName)}
        aria-disabled={disabled ? true : undefined}
        data-error={error ? '' : undefined}
        data-pin={pin}
      >
        {icon && <span className={styles.icon}>{icon}</span>}
        <input
          ref={ref}
          type="text"
          {...props}
          disabled={disabled}
          aria-invalid={error ? true : props['aria-invalid']}
          className={cx(styles.input, className)}
        />
        {end && <span className={styles.end}>{end}</span>}
      </div>
    )
  },
)

export type TextAreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> &
  FieldChrome

/** Studio's multi-line text field (tray.css `.field.area`). */
export const TextArea = React.forwardRef<HTMLTextAreaElement, TextAreaProps>(
  function TextArea(
    {error, wrapperClassName, className, disabled, 'data-pin': pin, ...props},
    ref,
  ) {
    return (
      <div
        className={cx(styles.field, styles.area, wrapperClassName)}
        aria-disabled={disabled ? true : undefined}
        data-error={error ? '' : undefined}
        data-pin={pin}
      >
        <textarea
          ref={ref}
          rows={3}
          {...props}
          disabled={disabled}
          aria-invalid={error ? true : props['aria-invalid']}
          className={cx(styles.input, className)}
        />
      </div>
    )
  },
)

export type SearchInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'children'
> & {
  /** Shows a clear button while the field has a value. */
  onClear?: () => void
  /** Pins a state for the gallery (on the wrapper). */
  'data-pin'?: PinnedState
  /** Class for the wrapper; `className` goes to the native element. */
  wrapperClassName?: string
}

/** Studio's search field (tray.css `.search`). */
export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  function SearchInput(
    {onClear, wrapperClassName, className, 'data-pin': pin, ...props},
    ref,
  ) {
    const hasValue =
      props.value !== undefined && props.value !== null && props.value !== ''
    return (
      <div className={cx(styles.search, wrapperClassName)} data-pin={pin}>
        <svg
          className={styles.searchIcon}
          width="13"
          height="13"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="7" cy="7" r="4.75" />
          <path d="m10.5 10.5 3.25 3.25" />
        </svg>
        <input
          ref={ref}
          {...props}
          type="search"
          className={cx(styles.input, className)}
        />
        {hasValue && onClear && (
          <IconButton label="Clear search" size="sm" onClick={onClear}>
            <svg
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="m4 4 8 8M12 4l-8 8" />
            </svg>
          </IconButton>
        )}
      </div>
    )
  },
)

export type FieldLabelProps = React.LabelHTMLAttributes<HTMLLabelElement> & {
  /** Content at the right edge, e.g. a hint or a count. */
  aside?: React.ReactNode
}

/** A label above a field (tray.css `.flabel`). */
export const FieldLabel = React.forwardRef<HTMLLabelElement, FieldLabelProps>(
  function FieldLabel({aside, className, children, ...props}, ref) {
    return (
      <label ref={ref} {...props} className={cx(styles.flabel, className)}>
        <span>{children}</span>
        {aside !== undefined && aside !== null && aside !== false && (
          <span>{aside}</span>
        )}
      </label>
    )
  },
)
