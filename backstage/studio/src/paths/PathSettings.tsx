import {
  clearTimes,
  hasSameShape,
  relaxPath,
  withShapeOf,
} from '@unseenco/backstage-shared/paths/editPath'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {
  Button,
  Checkbox,
  FieldLabel,
  SegmentedControl,
} from '@unseenco/backstage/studio/primitives'
import React from 'react'
import {PathNumberField} from './PathNumberField'
import type {PathEditing} from './PathNumberField'
import styles from './PathSettings.module.css'

/** What a path is like as a whole. Its points are edited in the timeline and the viewport. */
export const PathSettings: React.FC<{
  value: PathValue
  /** The one in the code. */
  defaultValue: PathValue | undefined
  editing: PathEditing
  set: (path: PathValue) => void
}> = ({value, defaultValue, editing, set}) => {
  const share = (
    label: string,
    name: 'easeIn' | 'easeOut',
  ): React.ReactElement => (
    <PathNumberField
      editing={editing}
      label={label}
      value={value[name] * 100}
      unit="%"
      limits={[0, 100]}
      precision={0}
      step={0.5}
      edit={(path, v) => ({...path, [name]: v / 100})}
    />
  )

  return (
    <div
      className={styles.body}
      data-testid="path-settings"
      // What happens in here is not for the row around it
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <label className={styles.check}>
        <Checkbox
          checked={value.closed}
          disabled={value.points.length < 3}
          aria-label="Closed"
          onCheckedChange={(closed) => set({...value, closed})}
        />
        Closed: goes back to its first point
      </label>
      <div>
        <FieldLabel>Speed</FieldLabel>
        <SegmentedControl
          aria-label="Speed"
          className={styles.wide}
          value={value.timing}
          onChange={(timing) => set({...value, timing})}
          options={[
            {value: 'points', label: 'By points'},
            {value: 'even', label: 'Even'},
          ]}
        />
      </div>
      <div className={styles.pair}>
        {share('Ease in', 'easeIn')}
        {share('Ease out', 'easeOut')}
      </div>
      <PathNumberField
        editing={editing}
        label="Lean into corners"
        value={value.lean * 100}
        unit="%"
        limits={[-200, 200]}
        precision={0}
        step={0.5}
        edit={(path, lean) => ({...path, lean: lean / 100})}
      />
      <div className={styles.pair}>
        <Button onClick={() => set(relaxPath(value))}>Smooth line</Button>
        <Button
          disabled={value.points.every((p) => p.at === undefined)}
          onClick={() => set(clearTimes(value))}
        >
          Reset timing
        </Button>
      </div>
      {defaultValue && !hasSameShape(value, defaultValue) && (
        <div>
          <Button onClick={() => set(withShapeOf(value, defaultValue))}>
            Take line from code
          </Button>
          <p className={styles.help}>
            The line was changed here or in the code. This takes the one in the
            code, and keeps your times and look keys.
          </p>
        </div>
      )}
    </div>
  )
}
