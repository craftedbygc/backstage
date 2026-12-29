import React, {useEffect, useState} from 'react'
import type {
  StudioTheme,
  StudioThemeColors,
} from '@unseenco/backstage-shared/devServerProtocol'
import {STUDIO_THEME_RULES} from '@unseenco/backstage-shared/devServerProtocol'
import {
  Button,
  FieldLabel,
  SegmentedControl,
  TextInput,
} from '@unseenco/backstage/studio/primitives'
import {themeContrastProblems} from '@unseenco/backstage/studio/styles/theme'
import type {
  StudioTokenKnobs,
  StudioTokens,
} from '@unseenco/backstage/studio/styles/tokens'
import {knobsOf, themeToExport} from './knobState'
import type {GalleryState, ThemeColor, ThemeShape} from './knobState'

type Knob = keyof StudioTokenKnobs

type Control<Key extends string> = {key: Key; label: string} & (
  | {kind: 'colour'}
  | {kind: 'range'; min: number; max: number; step: number}
  | {kind: 'select'; options: string[]}
)

const colour = <Key extends string>(key: Key, label: string): Control<Key> => ({
  kind: 'colour',
  key,
  label,
})
const range = <Key extends string>(
  key: Key,
  label: string,
  min: number,
  max: number,
  step = 1,
): Control<Key> => ({kind: 'range', key, label, min, max, step})
const opacity = (key: Knob, label: string) => range(key, label, 0, 1, 0.005)

/** Each theme colour, and the knob that shows what it is when it isn't set. */
const themeColors: Array<[ThemeColor, string, Knob]> = [
  ['accent', 'Accent', 'selection'],
  ['keyframe', 'Keyframe', 'keyframe'],
  ['tray', 'Tray', 'trayBg'],
  ['panel', 'Panel', 'panelBg'],
  ['control', 'Control', 'controlBg'],
  ['field', 'Field', 'fieldBg'],
  ['popover', 'Popover', 'popoverBg'],
  ['unsaved', 'Unsaved', 'unsaved'],
  ['danger', 'Danger', 'danger'],
  ['success', 'Success', 'ok'],
]

const themeRange = (
  key: keyof typeof STUDIO_THEME_RULES.numbers,
  label: string,
  step?: number,
) => {
  const [min, max] = STUDIO_THEME_RULES.numbers[key]
  return range(key, label, min, max, step)
}

const themeShapes: Array<[Control<ThemeShape>, Knob]> = [
  [themeRange('radius', 'Radius'), 'controlRadius'],
  [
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
    'uiFont',
  ],
  [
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
    'monoFont',
  ],
  [themeRange('textSize', 'Text size', 0.5), 'textSize'],
  [themeRange('rowHeight', 'Row height'), 'rowHeight'],
  [themeRange('controlHeight', 'Control height'), 'controlHeight'],
  [themeRange('durationScale', 'Duration scale', 0.05), 'durationScale'],
]

/** The knobs that aren't part of a theme. */
const internalGroups: Array<{title: string; controls: Control<Knob>[]}> = [
  {
    title: 'Colour roles',
    controls: [
      colour('action', 'Action'),
      colour('selection', 'Selection'),
      colour('viewportBg', 'Viewport'),
      colour('sideRemote', 'Remote version'),
      colour('sideLocal', 'Local version'),
      colour('sidePublished', 'Published version'),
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
    title: 'Shape',
    controls: [
      range('paneRadius', 'Pane radius', 0, 24),
      range('popoverRadius', 'Popover radius', 0, 20),
      range('lineHeight', 'Line height', 14, 20),
      range('rowGap', 'Row gap', 0, 8),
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
  label: string
  value: string
  onChange(value: string): void
}> = ({label, value, onChange}) => {
  const [draft, setDraft] = useState(value)
  // follow changes made elsewhere (the picker, Reset)
  useEffect(() => setDraft(value), [value])
  return (
    <div className="g-ctl">
      <FieldLabel>{label}</FieldLabel>
      <div className="g-colour">
        <input
          type="color"
          aria-label={`${label} colour`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <TextInput
          aria-label={`${label} hex`}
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

const KnobControl: React.FC<{
  control: Control<string>
  value: string | number
  onChange(value: string | number): void
}> = ({control, value, onChange}) => {
  const {kind, label} = control
  if (kind === 'colour') {
    return (
      <ColourControl label={label} value={String(value)} onChange={onChange} />
    )
  }
  return (
    <div className="g-ctl">
      <FieldLabel aside={kind === 'range' ? String(value) : undefined}>
        {label}
      </FieldLabel>
      {kind === 'range' ? (
        <input
          type="range"
          aria-label={label}
          min={control.min}
          max={control.max}
          step={control.step}
          value={Number(value)}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      ) : (
        <select
          aria-label={label}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        >
          {control.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}

/** Text to copy, such as the theme for `studio.initialize()`. */
const Copyable: React.FC<{label: string; text: string; empty: boolean}> = ({
  label,
  text,
  empty,
}) => {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked: the text is selectable in the block
    }
  }
  return (
    <>
      <pre className="g-pre" aria-label={label}>
        {empty ? 'No changes.' : text}
      </pre>
      <Button onClick={copy} disabled={empty}>
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </>
  )
}

export const TokenPanel: React.FC<{
  state: GalleryState
  setState: React.Dispatch<React.SetStateAction<GalleryState>>
  changedVars: StudioTokens
}> = ({state, setState, changedVars}) => {
  const {scheme, theme} = state
  const knobs = knobsOf(state)

  const setTheme = (values: StudioTheme) =>
    setState((s) => ({...s, theme: {...s.theme, ...values}}))
  const setColor = (values: StudioThemeColors) =>
    setTheme({[scheme]: {...theme[scheme], ...values}})

  const exported = themeToExport(theme)
  // The exported one has both modes, so both are checked.
  const problems = themeContrastProblems(exported)
  const vars = Object.entries(changedVars).map(([k, v]) => `${k}: ${v};`)

  return (
    <aside className="g-panel">
      <div className="g-card">
        <h1>Studio gallery</h1>
        <p className="g-note">
          Make a Studio theme and see it on every control. Colours are set per
          colour mode. Saved in localStorage.
        </p>
        <div className="g-actions">
          <SegmentedControl
            aria-label="Colour mode"
            value={scheme}
            // The other knobs are for one mode, so they start again.
            onChange={(next) =>
              setState((s) => ({...s, scheme: next, knobs: {}}))
            }
            options={[
              {value: 'dark', label: 'Dark'},
              {value: 'light', label: 'Light'},
            ]}
          />
          <Button onClick={() => setState({scheme, theme: {}, knobs: {}})}>
            Reset
          </Button>
        </div>
      </div>
      <div className="g-card">
        <h3>Theme</h3>
        <Copyable
          label="Theme"
          text={JSON.stringify(exported, null, 2)}
          empty={Object.keys(exported).length === 0}
        />
        {problems.map((problem) => (
          <p className="g-note g-problem" key={problem}>
            {problem}
          </p>
        ))}
      </div>
      <div className="g-card">
        <h3>Theme colours, {scheme}</h3>
        {themeColors.map(([key, label, knob]) => (
          <KnobControl
            key={key}
            control={colour(key, label)}
            value={theme[scheme]?.[key] ?? knobs[knob]}
            onChange={(value) => setColor({[key]: value})}
          />
        ))}
      </div>
      <div className="g-card">
        <h3>Theme shape</h3>
        {themeShapes.map(([control, knob]) => (
          <KnobControl
            key={control.key}
            control={control}
            value={theme[control.key] ?? knobs[knob]}
            onChange={(value) => setTheme({[control.key]: value})}
          />
        ))}
      </div>
      <p className="g-note g-internal">
        Below: for working on Studio itself. Themes can’t set these.
      </p>
      {internalGroups.map((group) => (
        <div className="g-card" key={group.title}>
          <h3>{group.title}</h3>
          {group.controls.map((control) => (
            <KnobControl
              key={control.key}
              control={control}
              value={knobs[control.key]}
              onChange={(value) =>
                setState((s) => ({
                  ...s,
                  knobs: {...s.knobs, [control.key]: value},
                }))
              }
            />
          ))}
        </div>
      ))}
      <div className="g-card">
        <h3>Changed variables</h3>
        <Copyable
          label="Changed variables"
          text={vars.join('\n')}
          empty={vars.length === 0}
        />
      </div>
    </aside>
  )
}
