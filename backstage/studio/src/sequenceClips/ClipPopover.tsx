import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  Button,
  Checkbox,
  FieldLabel,
  PopoverFoot,
  PopoverHead,
  SegmentedControl,
} from '@unseenco/backstage/studio/primitives'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import type {AbsolutePlacementBoxConstraints} from '@unseenco/backstage/studio/uiComponents/Popover/PopoverPositioner'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import type {BasicNumberInputNudgeFn} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetClip} from '@unseenco/backstage-shared/sequence/sheetClips'
import React, {useId, useMemo, useRef} from 'react'
import {
  describeClipUses,
  getClipProblem,
  getClipsPlayingObject,
  labelOfClipSource,
  pluralClips,
  readClipRange,
  readClipSourceExtent,
} from './clipModel'
import {
  addressOfClip,
  editClip,
  isPageModeSheet,
  openClipSource,
  removeClip,
  withSourceRange,
} from './editClips'
import styles from './SequenceClips.module.css'

type ClipPatch = Partial<Omit<SequenceClipTrack, 'type'>>

/** The popover with everything there is to set on an animation clip. */
export function useClipPopover(
  sheetObject: SheetObject,
  clip: SequenceClip,
  getConstraints?: () => AbsolutePlacementBoxConstraints,
): ReturnType<typeof usePopover> {
  const popover = usePopover(
    () => ({debugName: 'SequenceClip', constraints: getConstraints?.()}),
    () => (
      <ClipPopover
        sheetObject={sheetObject}
        clip={clip}
        onRequestClose={() => popover.close('done')}
      />
    ),
  )
  return popover
}

const ClipPopover: React.FC<{
  sheetObject: SheetObject
  clip: SequenceClip
  onRequestClose: () => void
  /** Set by `PopoverPositioner`, which places the popover. */
  ref?: React.Ref<HTMLDivElement>
  style?: React.CSSProperties
}> = ({sheetObject, clip, onRequestClose, ref, style}) => {
  const {clip: track} = clip
  const {source, start, duration, cycleDuration} = track
  // A path is played in parts from 0 to 1, shown as percentages
  const isPath = !!source.pathProp
  const isSheet = isSheetClip(track)
  const sourceScale = isPath ? 100 : 1
  const {range, sourceEnd, problem, unit, sourceUnit, uses, sheetLength} =
    usePrism(() => {
      const {project} = sheetObject.template
      const isPageMode = isSheetInPageMode(sheetObject.sheet)
      return {
        range: readClipRange(project, track),
        // An object holds its last keyframe. A sheet has nothing after its end.
        sourceEnd: isPath
          ? 1
          : isSheet
            ? readClipSourceExtent(project, source).to
            : Infinity,
        problem: getClipProblem(sheetObject, clip),
        unit: isPageMode ? '%' : 's',
        sourceUnit:
          isPath || isPageModeSheet(sheetObject, source.sheetId) ? '%' : 's',
        uses: getClipsPlayingObject(project, source),
        // Only a page's length is fixed.
        sheetLength: isPageMode
          ? val(getStudioSequence(sheetObject.sheet).pointer.length)
          : Infinity,
      }
    }, [sheetObject, clip])

  const set = (patch: ClipPatch) =>
    getStudio().transaction((api) =>
      editClip(api, addressOfClip(sheetObject, clip), patch),
    )

  const field = (
    label: string,
    value: number,
    fieldUnit: string,
    limits: [min: number, max: number],
    toPatch: (value: number) => ClipPatch,
  ) => (
    <ClipNumberField
      // Another clip's field isn't this one, even while it is being edited.
      key={`${clip.trackId} ${label}`}
      {...{sheetObject, clip, label, value, limits, toPatch}}
      unit={fieldUnit}
    />
  )

  return (
    <BasicPopover ref={ref} style={style} className={styles.popover}>
      <PopoverHead>{labelOfClipSource(source)}</PopoverHead>
      <div className={styles.popoverBody} data-testid="sequence-clip-popover">
        {problem && <p className={styles.problem}>{problem}</p>}
        {!isSheet && (
          <div>
            <SegmentedControl
              aria-label="How the clip applies"
              className={styles.modes}
              value={track.mode ?? 'replace'}
              onChange={(mode) => set({mode})}
              options={[
                {value: 'replace', label: 'Replace values'},
                {value: 'add', label: 'Add to values'},
              ]}
            />
            <p className={styles.help}>
              {track.mode === 'add'
                ? isPath
                  ? 'Moves the object by as much as the path moves. It keeps its own rotation.'
                  : 'Adds the move to the values the object has. Numbers only.'
                : isPath
                  ? 'The path sets where the object is, and what it looks at.'
                  : 'The clip sets its props while it plays.'}
            </p>
          </div>
        )}
        <div className={styles.pair}>
          {field(
            'Start',
            start,
            unit,
            [0, Math.max(0, sheetLength - duration)],
            (v) => ({start: v}),
          )}
          {field(
            'Length',
            duration,
            unit,
            [MIN, Math.max(MIN, sheetLength - start)],
            (v) => ({duration: v}),
          )}
        </div>
        <div className={styles.pair}>
          {field(
            'Play from',
            range.from * sourceScale,
            sourceUnit,
            [0, Math.max(0, range.to * sourceScale - MIN)],
            (from) =>
              withSourceRange(track, range, {
                ...range,
                from: from / sourceScale,
              }),
          )}
          {field(
            'Play to',
            range.to * sourceScale,
            sourceUnit,
            [
              range.from * sourceScale + MIN,
              // A clip saved when the sheet was longer still plays past its end
              Math.max(sourceEnd, range.to) * sourceScale,
            ],
            (to) =>
              withSourceRange(track, range, {...range, to: to / sourceScale}),
          )}
        </div>
        <div className={styles.pair}>
          <label className={styles.loop}>
            <Checkbox
              checked={cycleDuration !== undefined}
              onCheckedChange={(loops) =>
                set(
                  loops
                    ? {cycleDuration: duration}
                    : // One cycle is left, at the speed it had.
                      {cycleDuration: undefined, duration: cycleDuration},
                )
              }
            />
            Loop
          </label>
          {cycleDuration !== undefined &&
            field(
              'Cycle length',
              cycleDuration,
              unit,
              [MIN, Infinity],
              (v) => ({
                cycleDuration: v,
              }),
            )}
        </div>
        {cycleDuration !== undefined && (
          <p className={styles.help}>
            Drag the clip’s end on the timeline to add cycles.
          </p>
        )}
        {uses.length > 1 && (
          <p className={styles.help} title={describeClipUses(uses, 20)}>
            {pluralClips(uses.length)} play this source. Editing it changes all
            of them.
          </p>
        )}
      </div>
      <PopoverFoot>
        <Button
          variant="quiet"
          onClick={() => {
            onRequestClose()
            removeClip(sheetObject, clip)
          }}
        >
          Remove
        </Button>
        <Button
          onClick={() => {
            onRequestClose()
            openClipSource(sheetObject, source)
          }}
        >
          Open source
        </Button>
      </PopoverFoot>
    </BasicPopover>
  )
}

const MIN = 0.01
const nudge: BasicNumberInputNudgeFn = ({deltaX}) => deltaX * 0.01

const ClipNumberField: React.FC<{
  sheetObject: SheetObject
  clip: SequenceClip
  label: string
  value: number
  unit: string
  limits: [min: number, max: number]
  toPatch: (value: number) => ClipPatch
}> = (props) => {
  const {label, value, unit} = props
  const id = useId()
  const propsRef = useRef(props)
  propsRef.current = props

  const fns = useMemo(() => {
    let temp: CommitOrDiscard | undefined
    // The clip as it was before the drag: each step starts from it again.
    let atStart: typeof props | undefined
    const discard = () => {
      temp?.discard()
      temp = undefined
    }
    const set = (next: number) => {
      atStart ??= propsRef.current
      const {
        limits: [min, max],
        toPatch,
        sheetObject,
        clip,
      } = atStart
      const patch = toPatch(Math.min(Math.max(next, min), max))
      discard()
      temp = getStudio().tempTransaction((api) =>
        editClip(api, addressOfClip(sheetObject, clip), patch),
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
      />
    </div>
  )
}
