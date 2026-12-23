import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {usePrism} from '@unseenco/backstage/react'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import React from 'react'
import {getClipProblem, getClipsOfObject, labelOfClipSource} from './clipModel'
import {useClipPopover} from './ClipPopover'
import styles from './SequenceClips.module.css'

/** The animation clips on an object, in the details pane. */
const ClipsSection: React.FC<{sheetObject: SheetObject}> = ({sheetObject}) => {
  const clips = usePrism(
    () =>
      getClipsOfObject(
        sheetObject,
        getStudioActiveSequenceVariant(sheetObject.sheet.address),
      ),
    [sheetObject],
  )
  if (clips.length === 0) return null
  return (
    <section className={styles.section} data-testid="clips-section">
      <h3>Clips</h3>
      {clips.map((clip) => (
        <ClipButton key={clip.trackId} sheetObject={sheetObject} clip={clip} />
      ))}
    </section>
  )
}

const ClipButton: React.FC<{sheetObject: SheetObject; clip: SequenceClip}> = ({
  sheetObject,
  clip,
}) => {
  const {start, duration, mode, source} = clip.clip
  const {problem, unit} = usePrism(
    () => ({
      problem: getClipProblem(sheetObject, clip),
      unit: isSheetInPageMode(sheetObject.sheet) ? '%' : 's',
    }),
    [sheetObject, clip],
  )
  const popover = useClipPopover(sheetObject, clip)
  return (
    <>
      <button
        type="button"
        className={styles.clip}
        data-broken={problem ? '' : undefined}
        onClick={(e) => popover.toggle(e, e.currentTarget)}
      >
        <span className={styles.sourceName}>{labelOfClipSource(source)}</span>
        <span className={styles.sourceInfo}>
          {mode === 'add' ? 'adds · ' : ''}
          {start.toFixed(2)}–{(start + duration).toFixed(2)}
          {unit}
        </span>
      </button>
      {problem && <p className={styles.problem}>{problem}</p>}
      {popover.node}
    </>
  )
}

export default ClipsSection
