import React from 'react'
import {Checkbox as BaseCheckbox} from '@base-ui/react/checkbox'
import styles from './Checkbox.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {PinnedState} from '@unseenco/backstage/studio/primitives/utils'

export type CheckboxProps = {
  checked: boolean
  onCheckedChange?(checked: boolean): void
  /** Shows a dash instead of a tick, e.g. when only some children are ticked. */
  indeterminate?: boolean
  disabled?: boolean
  'aria-label'?: string
  title?: string
  className?: string
  /** Runs before the toggle, e.g. to stop a row from selecting on click. */
  onClick?(e: React.MouseEvent<HTMLElement>): void
  /** Pins a state for the gallery. */
  'data-pin'?: PinnedState
}

/**
 * Studio's checkbox: a 14px field-coloured box that fills with the accent
 * when ticked. States: hover, focus-visible, checked, indeterminate,
 * disabled (and checked + disabled).
 *
 * ```tsx
 * <Checkbox checked={on} onCheckedChange={setOn} aria-label="Paste here" />
 * ```
 */
export function Checkbox({
  checked,
  onCheckedChange,
  indeterminate,
  disabled,
  'aria-label': ariaLabel,
  title,
  className,
  onClick,
  'data-pin': pin,
}: CheckboxProps) {
  return (
    <BaseCheckbox.Root
      className={cx(styles.box, className)}
      checked={checked}
      indeterminate={indeterminate}
      disabled={disabled}
      onCheckedChange={(next) => onCheckedChange?.(next)}
      onClick={onClick}
      aria-label={ariaLabel}
      title={title}
      data-pin={pin}
    >
      <BaseCheckbox.Indicator className={styles.indicator}>
        {indeterminate ? <DashGlyph /> : <TickGlyph />}
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  )
}

const TickGlyph = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
    <path
      d="M2 5.2 4.1 7.2 8 2.9"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

const DashGlyph = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
    <path
      d="M2.5 5h5"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
)
