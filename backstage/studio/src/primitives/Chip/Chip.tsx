import React from 'react'
import styles from './Chip.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {PinnedState} from '@unseenco/backstage/studio/primitives/utils'

export type ChipProps = Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'children'
> & {
  /** The property name, on the left. */
  label?: React.ReactNode
  /** The value, on the right. */
  value?: React.ReactNode
  /**
   * Sets the value in the mono face with tabular figures (tray `.val.mono`).
   * Defaults to on when `value` is a number or a numeric string.
   */
  numeric?: boolean
  /** Draws a bar behind the content from the left edge, `0` to `1` wide. */
  fill?: number
  /** `editing` is the focused look (an input is open); `dragging` is a scrub in progress. */
  state?: 'editing' | 'dragging'
  /** The row's property is selected. */
  selected?: boolean
  disabled?: boolean
  /** The compact form used inside vector rows (tray `.mini`). */
  compact?: boolean
  /** Compact only: the property has a keyframe here. */
  keyframed?: boolean
  /** Pins a state for the gallery. */
  'data-pin'?: PinnedState
  /** Rendered after the value, e.g. an input while editing. */
  children?: React.ReactNode
}

/**
 * The value chip of a details row (tray.css `.chip`; `compact` is `.mini`).
 *
 * ```tsx
 * <Chip label="Opacity" value="0.8" fill={0.8} />
 * ```
 */
export const Chip = React.forwardRef<HTMLDivElement, ChipProps>(function Chip(
  {
    label,
    value,
    numeric,
    fill,
    state,
    selected,
    disabled,
    compact,
    keyframed,
    className,
    children,
    ...props
  },
  ref,
) {
  const hasValue = value !== undefined && value !== null && value !== false
  const isNumeric = numeric ?? isNumberLike(value)
  return (
    <div
      ref={ref}
      {...props}
      className={cx(styles.chip, className)}
      data-state={state}
      data-selected={selected ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      data-compact={compact ? '' : undefined}
      data-keyframed={compact && keyframed ? '' : undefined}
      aria-disabled={disabled ? true : props['aria-disabled']}
    >
      {fill !== undefined && (
        <span
          className={styles.fill}
          style={{width: `${Math.min(Math.max(fill, 0), 1) * 100}%`}}
          aria-hidden="true"
        />
      )}
      {label !== undefined && label !== null && label !== false && (
        <span className={styles.lbl}>{label}</span>
      )}
      {hasValue && (
        <span className={cx(styles.val, isNumeric && styles.mono)}>
          {value}
        </span>
      )}
      {children}
    </div>
  )
})

const isNumberLike = (value: React.ReactNode): boolean =>
  typeof value === 'number' ||
  (typeof value === 'string' &&
    value.trim() !== '' &&
    Number.isFinite(Number(value)))

/** The text caret drawn in a chip's value while it is being edited. */
export function Caret() {
  return <span className={styles.caret} aria-hidden="true" />
}
