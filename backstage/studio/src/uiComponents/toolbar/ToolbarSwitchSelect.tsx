import type {ReactNode} from 'react'
import React, {useMemo} from 'react'
import {SegmentedControl} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'

interface Props<Option> {
  value: Option
  onChange: (value: Option) => void
  options: {
    value: Option
    label: string
    icon: ReactNode
  }[]
}

/** An icon-only segmented control; each option's label is its tooltip. */
const ToolbarSwitchSelect = <Option extends string | number>({
  value: valueOfSwitch,
  onChange,
  options,
}: Props<Option>) => {
  // The primitive works on strings; map back to the caller's values.
  const byKey = useMemo(
    () => new Map(options.map((o) => [String(o.value), o.value])),
    [options],
  )
  const segmentedOptions = useMemo(
    () =>
      options.map(({value, label, icon}) => ({
        value: String(value),
        label,
        icon,
        iconOnly: true,
      })),
    [options],
  )
  return (
    <SegmentedControl
      size="toolbar"
      value={String(valueOfSwitch)}
      onChange={(key) => onChange(byKey.get(key) as Option)}
      options={segmentedOptions}
    />
  )
}

export default ToolbarSwitchSelect
