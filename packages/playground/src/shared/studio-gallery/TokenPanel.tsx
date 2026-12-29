import React, {useEffect, useState} from 'react'
import {
  Button,
  FieldLabel,
  SegmentedControl,
  TextInput,
} from '@unseenco/backstage/studio/primitives'
import type {
  StudioColorScheme,
  StudioTokenKnobs,
  StudioTokens,
} from '@unseenco/backstage/studio/styles/tokens'

type Knob = keyof StudioTokenKnobs

type Control =
  | {kind: 'colour'; key: Knob; label: string}
  | {
      kind: 'range'
      key: Knob
      label: string
      min: number
      max: number
      step: number
    }
  | {kind: 'select'; key: Knob; label: string; options: string[]}

const colour = (key: Knob, label: string): Control => ({
  kind: 'colour',
  key,
  label,
})
const range = (
  key: Knob,
  label: string,
  min: number,
  max: number,
  step = 1,
): Control => ({kind: 'range', key, label, min, max, step})
const opacity = (key: Knob, label: string) => range(key, label, 0, 1, 0.005)

const groups: Array<{title: string; controls: Control[]}> = [
  {
    title: 'Colour roles',
    controls: [
      colour('action', 'Action'),
      colour('selection', 'Selection'),
      colour('keyframe', 'Keyframe'),
    ],
  },
  {
    title: 'Status',
    controls: [
      colour('unsaved', 'Unsaved'),
      colour('danger', 'Danger'),
      colour('ok', 'OK'),
    ],
  },
  {
    title: 'Version sides',
    controls: [
      colour('sideRemote', 'Remote'),
      colour('sideLocal', 'Local'),
      colour('sidePublished', 'Published'),
    ],
  },
  {
    title: 'Backgrounds',
    controls: [
      colour('trayBg', 'Tray'),
      colour('panelBg', 'Panel'),
      colour('controlBg', 'Control'),
      colour('fieldBg', 'Field'),
      colour('popoverBg', 'Popover'),
      colour('viewportBg', 'Viewport'),
    ],
  },
  {
    title: 'Text & lines',
    controls: [
      opacity('textPrimary', 'Text primary'),
      opacity('textSecondary', 'Text secondary'),
      opacity('textTertiary', 'Text tertiary'),
      opacity('textDisabled', 'Text disabled'),
      opacity('line', 'Line'),
      opacity('hover', 'Hover'),
      opacity('edge', 'Edge'),
      opacity('edgeStrong', 'Edge strong'),
    ],
  },
  {
    title: 'Radii',
    controls: [
      range('paneRadius', 'Pane radius', 0, 20),
      range('controlRadius', 'Control radius', 0, 14),
      range('popoverRadius', 'Popover radius', 0, 16),
    ],
  },
  {
    title: 'Type',
    controls: [
      {
        kind: 'select',
        key: 'uiFont',
        label: 'UI font',
        options: [
          'Geist',
          'Inter',
          'DM Sans',
          'Manrope',
          'IBM Plex Sans',
          'Instrument Sans',
          'System UI',
        ],
      },
      {
        kind: 'select',
        key: 'monoFont',
        label: 'Mono font',
        options: [
          'Geist Mono',
          'JetBrains Mono',
          'DM Mono',
          'IBM Plex Mono',
          'Fira Code',
          'System mono',
        ],
      },
      range('textSize', 'Text size', 11, 13, 0.5),
      range('lineHeight', 'Line height', 14, 18),
    ],
  },
  {
    title: 'Density',
    controls: [
      range('rowHeight', 'Row height', 20, 32),
      range('rowGap', 'Row gap', 0, 8),
      range('controlHeight', 'Control height', 22, 32),
    ],
  },
  {
    title: 'Layout',
    controls: [
      range('toolbarHeight', 'Toolbar height', 32, 56),
      range('paneGap', 'Pane gap', 0, 16),
      range('outlineWidth', 'Outline width', 180, 360),
      range('detailsWidth', 'Details width', 260, 480),
      range('sequencerHeight', 'Sequencer height', 160, 480),
    ],
  },
  {
    title: 'Motion',
    controls: [range('durationScale', 'Duration scale', 0, 2, 0.05)],
  },
]

const hexRe = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

/** `#abc` or `abc` → `#aabbcc`; undefined if it isn't a hex colour. */
function normaliseHex(text: string): string | undefined {
  const m = hexRe.exec(text.trim())
  if (!m) return undefined
  let x = m[1].toLowerCase()
  if (x.length === 3) x = x[0] + x[0] + x[1] + x[1] + x[2] + x[2]
  return '#' + x
}

const ColourControl: React.FC<{
  control: Control
  value: string
  onChange(value: string): void
}> = ({control, value, onChange}) => {
  const [draft, setDraft] = useState(value)
  // follow changes made elsewhere (the picker, Reset)
  useEffect(() => setDraft(value), [value])
  return (
    <div className="g-ctl">
      <FieldLabel>{control.label}</FieldLabel>
      <div className="g-colour">
        <input
          type="color"
          aria-label={`${control.label} colour`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <TextInput
          aria-label={`${control.label} hex`}
          spellCheck={false}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            const hex = normaliseHex(e.target.value)
            if (hex) onChange(hex)
          }}
          onBlur={() => setDraft(value)}
        />
      </div>
    </div>
  )
}

export const TokenPanel: React.FC<{
  knobs: StudioTokenKnobs
  onChange(key: Knob, value: string | number): void
  onReset(): void
  /** Starts again from the scheme's own knobs. */
  onScheme(scheme: StudioColorScheme): void
  changedKnobs: Array<[Knob, string | number]>
  changedVars: StudioTokens
}> = ({knobs, onChange, onReset, onScheme, changedKnobs, changedVars}) => {
  const [copied, setCopied] = useState(false)

  const varLines = Object.entries(changedVars).map(
    ([name, value]) => `${name}: ${value};`,
  )
  const knobLines = changedKnobs.map(([key, value]) => `${key}: ${value}`)
  const changedText = knobLines.length
    ? `/* knobs */\n${knobLines.join('\n')}\n\n/* variables */\n${varLines.join(
        '\n',
      )}`
    : 'No changes.'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(changedText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked: the text is selectable in the block
    }
  }

  return (
    <aside className="g-panel">
      <div className="g-card">
        <h1>Studio gallery</h1>
        <p className="g-note">
          Token knobs for each colour mode. Saved in localStorage.
        </p>
        <div className="g-actions">
          <SegmentedControl
            aria-label="Colour mode"
            value={knobs.scheme}
            onChange={onScheme}
            options={[
              {value: 'dark', label: 'Dark'},
              {value: 'light', label: 'Light'},
            ]}
          />
          <Button onClick={onReset}>Reset</Button>
        </div>
      </div>
      {groups.map((group) => (
        <div className="g-card" key={group.title}>
          <h3>{group.title}</h3>
          {group.controls.map((control) => {
            const value = knobs[control.key]
            if (control.kind === 'colour')
              return (
                <ColourControl
                  key={control.key}
                  control={control}
                  value={String(value)}
                  onChange={(v) => onChange(control.key, v)}
                />
              )
            if (control.kind === 'range')
              return (
                <div className="g-ctl" key={control.key}>
                  <FieldLabel aside={String(value)}>{control.label}</FieldLabel>
                  <input
                    type="range"
                    aria-label={control.label}
                    min={control.min}
                    max={control.max}
                    step={control.step}
                    value={Number(value)}
                    onChange={(e) =>
                      onChange(control.key, Number(e.target.value))
                    }
                  />
                </div>
              )
            return (
              <div className="g-ctl" key={control.key}>
                <FieldLabel>{control.label}</FieldLabel>
                <select
                  aria-label={control.label}
                  value={String(value)}
                  onChange={(e) => onChange(control.key, e.target.value)}
                >
                  {control.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            )
          })}
        </div>
      ))}
      <div className="g-card">
        <h3>Changed</h3>
        <pre className="g-pre" aria-label="Changed">
          {changedText}
        </pre>
        <Button onClick={copy} disabled={!changedKnobs.length}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </aside>
  )
}
