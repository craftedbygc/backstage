import React, {useCallback} from 'react'
import type {SegmentedOption} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'
import {SegmentedControl} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import styles from './BasicToggle.module.css'

const options: SegmentedOption<'off' | 'on'>[] = [
  {value: 'off', label: 'Off'},
  {value: 'on', label: 'On'},
]

export default function BasicToggle({
  value,
  onChange,
  autoFocus,
  className,
}: {
  /** `null` for several values that aren't the same: neither is pressed. */
  value: boolean | null
  onChange: (value: boolean) => void
  autoFocus?: boolean
  className?: string
}) {
  const onSegmentChange = useCallback(
    (next: 'off' | 'on') => onChange(next === 'on'),
    [onChange],
  )

  return (
    <span
      className={cx(styles.root, className)}
      // The chip around it also toggles on click; don't toggle twice.
      onClick={(e) => e.stopPropagation()}
    >
      <SegmentedControl
        size="row"
        aria-label="Toggle"
        allowEmpty
        value={value === null ? null : value ? 'on' : 'off'}
        onChange={onSegmentChange}
        options={options}
        autoFocus={autoFocus}
      />
    </span>
  )
}
