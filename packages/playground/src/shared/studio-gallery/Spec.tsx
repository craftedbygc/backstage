import React from 'react'
import type {PinnedState} from '@unseenco/backstage/studio/primitives'

export const allStates = [
  'default',
  'hover',
  'focus',
  'active',
  'selected',
  'disabled',
] as const
export type SpecState = (typeof allStates)[number]

/** What a primitive needs to show one state. */
export type StateProps = {
  'data-pin'?: PinnedState
  selected?: boolean
  disabled?: boolean
}

type Cells = Partial<Record<SpecState, React.ReactNode>>

/** One cell per state, from a render function; `skip` leaves cells out. */
export function stateCells(
  render: (props: StateProps) => React.ReactNode,
  skip: readonly SpecState[] = [],
): Cells {
  const props: Record<SpecState, StateProps> = {
    default: {},
    hover: {'data-pin': 'hover'},
    focus: {'data-pin': 'focus'},
    active: {'data-pin': 'active'},
    selected: {selected: true},
    disabled: {disabled: true},
  }
  const cells: Cells = {}
  for (const state of allStates) {
    if (!skip.includes(state)) cells[state] = render(props[state])
  }
  return cells
}

export type SpecRow = {label: string; cells: Cells}

export const Section: React.FC<{
  title: string
  note?: React.ReactNode
  children: React.ReactNode
}> = ({title, note, children}) => (
  <section className="g-card g-section">
    <h2>{title}</h2>
    {note && <p className="g-note">{note}</p>}
    {children}
  </section>
)

/** Rows are variants, columns are states. */
export const SpecGrid: React.FC<{
  rows: SpecRow[]
  states?: readonly SpecState[]
}> = ({rows, states = allStates}) => (
  <div className="g-gridwrap">
    <div
      className="g-grid"
      style={{
        gridTemplateColumns: `112px repeat(${states.length}, minmax(max-content, 1fr))`,
      }}
    >
      <div className="g-head" />
      {states.map((state) => (
        <div key={state} className="g-head">
          {state}
        </div>
      ))}
      {rows.map((row) => (
        <React.Fragment key={row.label}>
          <div className="g-rowlabel">{row.label}</div>
          {states.map((state) => (
            <div
              key={state}
              className={row.cells[state] ? 'g-cell' : 'g-cell g-empty'}
            >
              {row.cells[state] ?? '–'}
            </div>
          ))}
        </React.Fragment>
      ))}
    </div>
  </div>
)
