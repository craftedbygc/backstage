import React, {useCallback, useRef, useState} from 'react'
import {
  decorateRgba,
  parseHexKeepingAlpha,
  rgb2hex,
} from '@unseenco/backstage-shared/utils/color'
import {
  Checkbox,
  Popover,
  SegmentedControl,
} from '@unseenco/backstage/studio/primitives'
import {RgbaColorPicker} from '@unseenco/backstage/studio/uiComponents/colorPicker'
import BasicSelect from '@unseenco/backstage/studio/uiComponents/form/BasicSelect'
import BasicStringInput from '@unseenco/backstage/studio/uiComponents/form/BasicStringInput'
import type {SettingDef as AnySettingDef} from '@unseenco/backstage/studio/settings/definitions'
import styles from './SettingsPanel.module.css'

/** All but the ones with a control of their own in the pane. */
export type SettingDef = Exclude<AnySettingDef, {type: 'previewSizes'}>

type Value = string | number | boolean

/** More options than this go in a menu. */
const maxSegments = 3

/** The control for a setting, picked by its type. */
export const SettingControl: React.FC<{
  def: SettingDef
  value: Value
  onChange: (value: Value) => void
  /** A value to show but not save, or `undefined` to stop. */
  onPreview: (value: Value | undefined) => void
}> = ({def, value, onChange, onPreview}) => {
  switch (def.type) {
    case 'boolean':
      return (
        <Checkbox
          checked={value === true}
          onCheckedChange={onChange}
          aria-label={def.label}
        />
      )
    case 'color':
      return (
        <ColorControl
          label={def.label}
          value={String(value)}
          onChange={onChange}
          onPreview={onPreview}
        />
      )
    case 'choice': {
      const pick = (picked: string) => {
        const option = def.options.find((o) => String(o.value) === picked)
        if (option) onChange(option.value)
      }
      if (def.options.length <= maxSegments) {
        return (
          <SegmentedControl
            aria-label={def.label}
            value={String(value)}
            onChange={pick}
            options={def.options.map((o) => ({
              value: String(o.value),
              label: o.label,
            }))}
          />
        )
      }
      return (
        <div
          className={styles.field}
          data-kind="select"
          data-detail-prop-chip=""
        >
          <BasicSelect
            aria-label={def.label}
            value={String(value)}
            onChange={pick}
            options={Object.fromEntries(
              def.options.map((o) => [String(o.value), o.label]),
            )}
          />
        </div>
      )
    }
  }
}

/** A setting's value as text, where it can't be changed. */
export const FixedSettingValue: React.FC<{def: SettingDef; value: Value}> = ({
  def,
  value,
}) => {
  if (def.type === 'boolean') {
    return <span className={styles.fixed}>{value ? 'On' : 'Off'}</span>
  }
  if (def.type === 'color') {
    return (
      <span className={styles.fixed}>
        {value}
        <i className={styles.swatch} style={{background: String(value)}} />
      </span>
    )
  }
  const option = def.options.find((o) => o.value === value)
  return <span className={styles.fixed}>{option?.label ?? value}</span>
}

const hexPattern = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const isHex = (v: string) => hexPattern.test(v.trim())
const noop = () => {}

const ColorControl: React.FC<{
  label: string
  value: string
  onChange: (value: string) => void
  onPreview: (value: string | undefined) => void
}> = ({label, value, onChange, onPreview}) => {
  const swatchRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  // The press that closes the picker mustn't open it again.
  const closedAt = useRef(-Infinity)
  const onOpenChange = useCallback((next: boolean) => {
    if (!next) closedAt.current = performance.now()
    setOpen(next)
  }, [])

  return (
    <div className={styles.field}>
      <BasicStringInput
        aria-label={label}
        value={value}
        temporarilySetValue={noop}
        discardTemporaryValue={noop}
        permanentlySetValue={(v) =>
          onChange(`#${v.trim().replace(/^#/, '').toLowerCase()}`)
        }
        isValid={isHex}
        fitContent
      />
      <button
        ref={swatchRef}
        type="button"
        className={styles.swatch}
        style={{background: value}}
        aria-label={`Pick ${label.toLowerCase()}`}
        onClick={() =>
          setOpen((was) => !was && performance.now() - closedAt.current > 250)
        }
      />
      <Popover
        open={open}
        onOpenChange={onOpenChange}
        anchor={swatchRef}
        align="end"
        bare
      >
        <RgbaColorPicker
          opaque
          color={decorateRgba(
            parseHexKeepingAlpha(value, 1) ?? {r: 0, g: 0, b: 0, a: 1},
          )}
          temporarilySetValue={(c) => onPreview(rgb2hex(c))}
          permanentlySetValue={(c) => onChange(rgb2hex(c))}
          discardTemporaryValue={() => onPreview(undefined)}
        />
      </Popover>
    </div>
  )
}
