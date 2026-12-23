import React, {useEffect, useRef, useState} from 'react'
import {Button, TextInput} from '@unseenco/backstage/studio/primitives'
import {easePresetNameProblem} from '@unseenco/backstage/studio/easing/editEasePresets'
import styles from './CurveEditorPopover.module.css'

/** Names a new preset, or renames one. */
const EasePresetNameField: React.FC<{
  /** The preset's name, when it has one. */
  current?: string
  onSubmit: (name: string) => void
  onCancel: () => void
}> = ({current, onSubmit, onCancel}) => {
  const [value, setValue] = useState(current ?? '')
  const [problem, setProblem] = useState<string | undefined>()
  const inputRef = useRef<HTMLInputElement>(null)

  // On the next frame, as a menu that opened this takes the focus back when it goes.
  useEffect(() => {
    const frame = requestAnimationFrame(() => inputRef.current?.select())
    return () => cancelAnimationFrame(frame)
  }, [])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const name = value.trim()
    const problem = easePresetNameProblem(name, current)
    if (problem) setProblem(problem)
    else onSubmit(name)
  }

  return (
    <form onSubmit={submit}>
      <div className={styles.settings}>
        <TextInput
          ref={inputRef}
          wrapperClassName={styles.name}
          value={value}
          placeholder="Preset name"
          aria-label="Preset name"
          spellCheck={false}
          autoComplete="off"
          error={!!problem}
          onChange={(e) => {
            setValue(e.target.value)
            setProblem(undefined)
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.stopPropagation()
            onCancel()
          }}
        />
        <Button variant="quiet" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit">
          {current === undefined ? 'Save' : 'Rename'}
        </Button>
      </div>
      {problem && (
        <div className={styles.problem} role="alert">
          {problem}
        </div>
      )}
    </form>
  )
}

export default EasePresetNameField
