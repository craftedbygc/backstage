import type {PageSize} from '@unseenco/backstage-shared/devServerProtocol'
import {TextInput} from '@unseenco/backstage/studio/primitives/Field/Field'
import React, {useRef, useState} from 'react'
import {clampSide} from './previewDevices'
import styles from './SizeInputs.module.css'

/**
 * A field that's done when you leave it or press Enter, and goes back on
 * Escape. `parse` returns undefined for what it can't take.
 */
export function CommitInput<T extends string | number>({
  value,
  parse,
  onCommit,
  ...props
}: {
  value: T
  parse: (text: string) => T | undefined
  onCommit: (value: T) => void
  'aria-label': string
  className?: string
  wrapperClassName?: string
  inputMode?: 'numeric'
}) {
  const [draft, setDraft] = useState<string>()
  const cancelled = useRef(false)

  const finish = () => {
    const next =
      draft === undefined || cancelled.current ? undefined : parse(draft)
    cancelled.current = false
    setDraft(undefined)
    if (next !== undefined && next !== value) onCommit(next)
  }

  return (
    <TextInput
      {...props}
      autoComplete="off"
      spellCheck={false}
      value={draft ?? String(value)}
      error={draft !== undefined && parse(draft) === undefined}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => event.target.select()}
      onBlur={finish}
      onKeyDown={(event) => {
        // Studio's shortcuts aren't meant for a field.
        event.stopPropagation()
        if (event.key !== 'Enter' && event.key !== 'Escape') return
        cancelled.current = event.key === 'Escape'
        event.currentTarget.blur()
      }}
    />
  )
}

function parseSide(text: string): number | undefined {
  const side = Number(text)
  return text.trim() && Number.isFinite(side) ? clampSide(side) : undefined
}

/** Width × height, each a field. `label` says of what. */
export const SizeInputs: React.FC<{
  label: string
  size: PageSize
  onChange: (size: PageSize) => void
  /** Plain text until you hover or edit it. */
  quiet?: boolean
}> = ({label, size, onChange, quiet}) => {
  const side = (name: 'width' | 'height') => (
    <CommitInput
      aria-label={`${label} ${name}`}
      inputMode="numeric"
      className={styles.side}
      wrapperClassName={quiet ? styles.quiet : undefined}
      value={size[name]}
      parse={parseSide}
      onCommit={(value) => onChange({...size, [name]: value})}
    />
  )
  return (
    <span className={styles.root} data-quiet={quiet ? '' : undefined}>
      {side('width')}
      <span aria-hidden>×</span>
      {side('height')}
    </span>
  )
}
