import React, {useEffect, useRef} from 'react'
import {Toggle} from '@base-ui/react/toggle'
import {ToggleGroup} from '@base-ui/react/toggle-group'
import styles from './SegmentedControl.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {PinnedState} from '@unseenco/backstage/studio/primitives/utils'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'

export type SegmentedOption<T extends string> = {
  value: T
  /** The visible text, or the accessible name of an icon-only option. */
  label: string
  /** An icon before the label. */
  icon?: React.ReactNode
  /** Shows only the icon; `label` becomes its `aria-label` and tooltip. */
  iconOnly?: boolean
  disabled?: boolean
  /** Pins a state for the gallery. */
  'data-pin'?: PinnedState
}

export type SegmentedControlProps<T extends string> = {
  value: T
  onChange(value: T): void
  options: SegmentedOption<T>[]
  /** `toolbar` (default) and `row` (in a property row) are boxed; `bare` has no frame. */
  size?: 'toolbar' | 'row' | 'bare'
  disabled?: boolean
  /** Focuses the selected option when it mounts. */
  autoFocus?: boolean
  'aria-label'?: string
  className?: string
}

/**
 * Studio's segmented control (tray.css `.seg`). Exactly one option is always
 * selected: pressing the selected option again does nothing.
 *
 * ```tsx
 * <SegmentedControl
 *   value={mode}
 *   onChange={setMode}
 *   options={[{value: 'a', label: 'A'}, {value: 'b', label: 'B'}]}
 * />
 * ```
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = 'toolbar',
  disabled,
  autoFocus,
  'aria-label': ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!autoFocus) return
    rootRef.current?.querySelector<HTMLElement>('[data-pressed]')?.focus()
    // only on mount
  }, [])

  return (
    <ToggleGroup
      ref={rootRef}
      value={[value]}
      onValueChange={(groupValue) => {
        // Base UI deselects on a second press; keep one option selected.
        const next = groupValue.find((v) => v !== value)
        if (next !== undefined) onChange(next as T)
      }}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cx(styles.root, className)}
      data-size={size}
    >
      {options.map((option) => {
        const toggle = (
          <Toggle
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            aria-label={option.iconOnly ? option.label : undefined}
            className={styles.option}
            data-pin={option['data-pin']}
          >
            {option.icon}
            {!option.iconOnly && option.label}
          </Toggle>
        )
        // An icon-only option names itself in a tooltip.
        return option.iconOnly ? (
          <Tooltip key={option.value} content={option.label}>
            {toggle}
          </Tooltip>
        ) : (
          toggle
        )
      })}
    </ToggleGroup>
  )
}
