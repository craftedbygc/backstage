import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import type {BasicNumberInputNudgeFn} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import {getAnimationEntryForSheetObject} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {labelOfEasing} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/shared'
import {gsapClipCycleWhenResized} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/GsapClipTrack/gsapClipCycles'
import {previewGsapClipsAtCurrentPlayhead} from '@unseenco/backstage/studio/gsap/previewGsapClipsAtPlayhead'
import {readGsapClipOnSequence} from '@unseenco/backstage/studio/gsap/readGsapClipOnSequence'
import {useGsapClipEasingPopover} from '@unseenco/backstage/studio/gsap/useGsapClipEasingPopover'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import React, {useMemo} from 'react'
import styles from './GsapDetails.module.css'

type Clip = NonNullable<ReturnType<typeof readGsapClipOnSequence>>

/** What can be edited of an animation's clip, while it is on the sequence. */
const GsapClipSection: React.FC<{sheetObject: SheetObject}> = ({
  sheetObject,
}) => {
  const {clip, easingLabel, cycleDuration, isPageMode} = usePrism(() => {
    val(gsapStudioRegistryRevisionPointer)
    const clip = readGsapClipOnSequence(sheetObject)
    return {
      clip,
      easingLabel: clip?.trackData.ease
        ? labelOfEasing(clip.trackData.ease)
        : 'Linear',
      cycleDuration:
        clip &&
        gsapClipCycleWhenResized(
          clip.trackData,
          getAnimationEntryForSheetObject(sheetObject),
        ),
      isPageMode: isSheetInPageMode(sheetObject.sheet),
    }
  }, [sheetObject])
  const popover = useGsapClipEasingPopover(clip && {...clip, sheetObject})

  if (!clip) return null
  return (
    <section className={styles.blk}>
      <h3>Clip</h3>
      <dl className={styles.kv}>
        <dt>easing</dt>
        <dd className={styles.pills}>
          <button
            type="button"
            className={styles.tp}
            onClick={(e) => popover.toggle(e, e.currentTarget)}
          >
            {easingLabel}
          </button>
        </dd>
        {cycleDuration !== undefined && (
          <>
            <dt>cycle length</dt>
            <dd className={styles.field}>
              <CycleLengthInput
                key={clip.trackId}
                sheetObject={sheetObject}
                trackId={clip.trackId}
                sequenceVariant={clip.sequenceVariant}
                value={cycleDuration}
                unit={isPageMode ? '%' : 's'}
              />
            </dd>
          </>
        )}
      </dl>
      {popover.node}
    </section>
  )
}

const CYCLE_RANGE: [number, number] = [0.01, Infinity]
const nudge: BasicNumberInputNudgeFn = ({deltaX}) => deltaX * 0.01
const isValidCycle = (v: number) => isFinite(v) && v >= CYCLE_RANGE[0]

/** The speed of an animation that loops forever: its clip keeps its length. */
const CycleLengthInput: React.FC<{
  sheetObject: SheetObject
  trackId: Clip['trackId']
  sequenceVariant: Clip['sequenceVariant']
  value: number
  unit: string
}> = ({sheetObject, trackId, sequenceVariant, value, unit}) => {
  const fns = useMemo(() => {
    let temp: CommitOrDiscard | undefined
    const discard = () => {
      temp?.discard()
      temp = undefined
    }
    const set = (cycleDuration: number) => {
      discard()
      temp = getStudio().tempTransaction(({stateEditors}) => {
        stateEditors.coreByProject.historic.sheetsById.sequence.setGsapClipTrackTiming(
          {...sheetObject.address, trackId, cycleDuration, sequenceVariant},
        )
      })
      previewGsapClipsAtCurrentPlayhead(sheetObject)
    }
    return {
      temporarilySetValue: set,
      discardTemporaryValue() {
        discard()
        previewGsapClipsAtCurrentPlayhead(sheetObject)
      },
      permanentlySetValue(cycleDuration: number) {
        set(cycleDuration)
        temp?.commit()
        temp = undefined
      },
    }
  }, [sheetObject, trackId, sequenceVariant])

  return (
    <BasicNumberInput
      value={value}
      {...fns}
      range={CYCLE_RANGE}
      isValid={isValidCycle}
      nudge={nudge}
      unit={unit}
    />
  )
}

export default GsapClipSection
