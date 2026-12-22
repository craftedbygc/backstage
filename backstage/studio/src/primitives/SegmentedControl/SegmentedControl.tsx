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
  /**
   * Whether the label also shows in a tooltip: for a control whose container
   * hides `[data-label]` when it's short of room. Pass `false`, not nothing,
   * while it isn't, so the option isn't remounted.
   */
  labelInTooltip?: boolean
  disabled?: boolean
  /** Extra classes for this option, e.g. a colour of its own. */
  className?: string
  /** Pins a state for the gallery. */
  'data-pin'?: PinnedState
}

type CommonProps<T extends string> = {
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

export type SegmentedControlProps<T extends string> = CommonProps<T> &
  (
    | {value: T; allowEmpty?: false}
    | {
        /** `null` while nothing is picked yet. */
        value: T | null
        /**
         * Nothing may be selected (`value: null`) until an option is pressed,
         * e.g. a merge row waiting for a side.
         */
        allowEmpty: true
      }
  )

/**
 * Studio's segmented control (tray.css `.seg`). One option is selected; with
 * `allowEmpty`, none may be until one is pressed. Pressing the selected option
 * again does nothing.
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
    const root = rootRef.current
    const target =
      root?.querySelector<HTMLElement>('[data-pressed]') ??
      root?.querySelector<HTMLElement>('button:not(:disabled)')
    target?.focus()
    // only on mount
  }, [])

  return (
    <ToggleGroup
      ref={rootRef}
      value={value === null ? [] : [value]}
      onValueChange={(groupValue) => {
        // Base UI deselects on a second press; keep the selection.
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
            className={cx(styles.option, option.className)}
            data-pin={option['data-pin']}
          >
            {option.icon}
            {!option.iconOnly && <span data-label>{option.label}</span>}
          </Toggle>
        )
        // An icon-only option names itself in a tooltip.
        return option.iconOnly || option.labelInTooltip !== undefined ? (
          <Tooltip
            key={option.value}
            content={option.label}
            disabled={!option.iconOnly && !option.labelInTooltip}
          >
            {toggle}
          </Tooltip>
        ) : (
          toggle
        )
      })}
    </ToggleGroup>
  )
}
