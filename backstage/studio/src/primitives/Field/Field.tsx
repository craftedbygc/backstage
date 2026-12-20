import React from 'react'
import styles from './Field.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {PinnedState} from '@unseenco/backstage/studio/primitives/utils'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Kbd} from '@unseenco/backstage/studio/primitives/Kbd/Kbd'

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
    ref?: React.Ref<HTMLInputElement>
  }

/**
 * Studio's single-line text field (tray.css `.field`). `ref` and every other
 * attribute go to the `<input>`.
 *
 * ```tsx
 * <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
 * ```
 */
export function TextInput({
  error,
  icon,
  end,
  wrapperClassName,
  className,
  disabled,
  'data-pin': pin,
  ref,
  ...props
}: TextInputProps) {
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
}

export type TextAreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> &
  FieldChrome & {
    ref?: React.Ref<HTMLTextAreaElement>
  }

/** Studio's multi-line text field (tray.css `.field.area`). */
export function TextArea({
  error,
  wrapperClassName,
  className,
  disabled,
  'data-pin': pin,
  ref,
  ...props
}: TextAreaProps) {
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
}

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
  /**
   * A key that focuses the field (handled by the caller), shown as a `Kbd`
   * hint while the field is empty and unfocused.
   */
  shortcut?: string
  ref?: React.Ref<HTMLInputElement>
}

/** Studio's search field (tray.css `.search`). */
export function SearchInput({
  onClear,
  shortcut,
  wrapperClassName,
  className,
  'data-pin': pin,
  ref,
  ...props
}: SearchInputProps) {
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
      {shortcut && !hasValue && (
        <Kbd className={styles.searchKbd} aria-hidden="true">
          {shortcut}
        </Kbd>
      )}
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
}

export type FieldLabelProps = React.LabelHTMLAttributes<HTMLLabelElement> & {
  /** Content at the right edge, e.g. a hint or a count. */
  aside?: React.ReactNode
  ref?: React.Ref<HTMLLabelElement>
}

/** A label above a field (tray.css `.flabel`). */
export function FieldLabel({
  aside,
  className,
  children,
  ref,
  ...props
}: FieldLabelProps) {
  return (
    <label ref={ref} {...props} className={cx(styles.flabel, className)}>
      <span>{children}</span>
      {aside !== undefined && aside !== null && aside !== false && (
        <span>{aside}</span>
      )}
    </label>
  )
}
