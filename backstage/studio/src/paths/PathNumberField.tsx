import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {FieldLabel} from '@unseenco/backstage/studio/primitives'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import type {BasicNumberInputNudgeFn} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import {clamp} from 'lodash-es'
import React, {useId, useMemo, useRef} from 'react'

/** How a field reads the path, and changes it while it is being dragged. */
export type PathEditing = {
  read: () => PathValue | undefined
  setTemporarily: (path: PathValue) => CommitOrDiscard
}

type Props = {
  editing: PathEditing
  label: string
  value: number
  unit?: string
  limits?: [min: number, max: number]
  precision?: number
  /** How much a px of dragging changes it. */
  step?: number
  edit: (path: PathValue, value: number) => PathValue
}

/** A number of a path. */
export const PathNumberField: React.FC<Props> = (props) => {
  const {label, value, unit, precision} = props
  const id = useId()
  const latest = useRef(props)
  latest.current = props

  const fns = useMemo(() => {
    let temp: CommitOrDiscard | undefined
    let atStart: PathValue | undefined
    const discard = () => {
      temp?.discard()
      temp = undefined
    }
    const set = (next: number) => {
      const {editing, edit, limits} = latest.current
      discard()
      atStart ??= editing.read()
      if (!atStart) return
      temp = editing.setTemporarily(
        edit(atStart, limits ? clamp(next, ...limits) : next),
      )
    }
    return {
      temporarilySetValue: set,
      discardTemporaryValue() {
        discard()
        atStart = undefined
      },
      permanentlySetValue(next: number) {
        set(next)
        temp?.commit()
        temp = undefined
        atStart = undefined
      },
    }
  }, [])

  const nudge: BasicNumberInputNudgeFn = ({deltaX, magnitude}) =>
    deltaX * magnitude * (latest.current.step ?? 0.05)

  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <BasicNumberInput
        id={id}
        value={value}
        {...fns}
        isValid={isFinite}
        nudge={nudge}
        unit={unit}
        precision={precision}
      />
    </div>
  )
}
