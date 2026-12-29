import {sheetDisplayName} from '@unseenco/backstage-shared/utils/sharedObjects'
import {usePrism, useVal} from '@unseenco/backstage/react'
import React, {useEffect, useReducer, useRef, useState} from 'react'
import {aiBridgeState} from '@unseenco/backstage/studio/ai/bridge'
import {displayAgentName} from '@unseenco/backstage/studio/ai/callRunner'
import {getAiPreviewSession} from '@unseenco/backstage/studio/ai/previewSession'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {notify} from '@unseenco/backstage/studio/notify'
import {
  getAuthorName,
  getSavePlace,
  pendingProjectChanges,
  remoteVersionsConfig,
  saveVersion,
  saveVersionPhase,
  setSavePlace,
  signedInPerson,
  versionPlaces,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {
  Popover,
  PopoverFoot,
} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {
  FieldLabel,
  TextArea,
  TextInput,
} from '@unseenco/backstage/studio/primitives/Field/Field'
import {SegmentedControl} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'
import type {SegmentedOption} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'
import type {VersionPlace} from '@unseenco/backstage/studio/remoteVersions/types'
import type {ChangedProp} from '@unseenco/backstage/studio/remoteVersions/changedProps'
import styles from './SaveVersionPopover.module.css'

const Diamond = () => (
  <svg
    className={styles.dim}
    width="12"
    height="12"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M8 2.5 13.5 8 8 13.5 2.5 8 8 2.5Z" />
  </svg>
)

/** Rows the summary lists before "+ N more". */
const SUMMARY_ROWS = 4

/** The first changed props, then how many more and where. */
const ChangeList: React.FC<{props: ChangedProp[]}> = ({props}) => {
  const shown = props.slice(0, SUMMARY_ROWS)
  const rest = props.slice(SUMMARY_ROWS)
  const restSheets = [...new Set(rest.map((p) => sheetDisplayName(p.sheetId)))]
  return (
    <div className={styles.summaryList}>
      {shown.map((p, i) => {
        const sheet = sheetDisplayName(p.sheetId)
        const object = p.objectKey ?? sheet
        return (
          <div
            key={i}
            className={styles.change}
            title={`${sheet} › ${object} › ${p.path}: ${p.from} → ${p.to}`}
          >
            <span className={styles.object}>{object}</span>
            <span className={styles.prop}>{p.path}</span>
            <span className={styles.values}>
              {p.from} → <b>{p.to}</b>
            </span>
          </div>
        )
      })}
      {rest.length > 0 && (
        <div className={styles.more}>
          + {rest.length} more in{' '}
          {restSheets.length === 1
            ? restSheets[0]
            : `${restSheets.length} sheets`}
        </div>
      )}
    </div>
  )
}

const PLACE_OPTIONS: SegmentedOption<VersionPlace>[] = [
  {value: 'remote', label: 'Remote', className: styles.placeOption},
  {value: 'computer', label: 'This computer', className: styles.placeOption},
]

const SaveVersionForm: React.FC<{
  onClose: () => void
  labelRef: React.RefObject<HTMLInputElement | null>
}> = ({onClose, labelRef}) => {
  const [authorName, setAuthorName] = useState(getAuthorName)
  const [label, setLabel] = useState('')
  const [note, setNote] = useState('')
  const saving = useVal(saveVersionPhase.pointer).type === 'saving'
  const pending = usePrism(() => pendingProjectChanges(), [])
  const changed = pending.reduce((n, p) => n + p.changed, 0)
  const sheets = new Set(pending.flatMap((p) => p.sheets)).size
  const props = pending.flatMap((p) => p.props)

  const places = usePrism(versionPlaces, [])
  const [pickedPlace, setPickedPlace] = useState(getSavePlace)
  const place = places.includes(pickedPlace)
    ? pickedPlace
    : (places[0] ?? pickedPlace)
  const person = useVal(signedInPerson.pointer)
  const inBrowser = !!useVal(remoteVersionsConfig.pointer)?.provider.inBrowser
  // Nobody else sees a version on this computer or in this browser, so it
  // needs no name.
  const isPrivate = place === 'computer' || inBrowser
  const needsName = !isPrivate && !person
  // An agent's preview isn't part of the saved state, though it shows on the
  // page and in the summary: saving now would quietly leave it out.
  const aiPreview = getAiPreviewSession(getStudio())
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  useEffect(() => aiPreview.subscribe(rerender), [aiPreview])
  const agent = displayAgentName(useVal(aiBridgeState.pointer.mcpClient)?.name)

  const canSave =
    !saving &&
    !aiPreview.hasPending &&
    (!needsName || authorName.trim() !== '') &&
    label.trim() !== ''

  const submit = async () => {
    if (!canSave) return
    const saved = await saveVersion({
      label: label.trim(),
      note: note.trim() || undefined,
      authorName: needsName ? authorName.trim() : undefined,
      place,
    })
    if (saved) {
      onClose()
      notify.success(`Saved version “${label.trim()}”`, '', [], true)
    }
  }

  // Keep keys away from Studio's shortcuts. That also keeps Escape from
  // reaching the popover, so close here.
  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.type === 'keydown' && e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <form
      data-testid="SaveVersionPopover"
      onKeyDown={onKey}
      onKeyUp={onKey}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className={styles.body}>
        {places.length > 1 && (
          <div className={styles.field}>
            <FieldLabel>Save to</FieldLabel>
            <SegmentedControl
              aria-label="Save to"
              className={styles.places}
              options={PLACE_OPTIONS}
              value={place}
              onChange={(p: VersionPlace) => {
                setPickedPlace(p)
                setSavePlace(p)
              }}
            />
          </div>
        )}
        {isPrivate ? null : person ? (
          <span className={styles.help} data-testid="SaveVersionPopover-Author">
            Saving as {person.name}
          </span>
        ) : (
          <div className={styles.field}>
            <FieldLabel htmlFor="backstage-sv-author">Your name</FieldLabel>
            <TextInput
              id="backstage-sv-author"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              autoComplete="name"
            />
            <span className={styles.help}>Remembered on this browser.</span>
          </div>
        )}
        <div className={styles.field}>
          <FieldLabel htmlFor="backstage-sv-label">Version name</FieldLabel>
          <TextInput
            id="backstage-sv-label"
            ref={labelRef}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Hero intro, slower ease"
          />
        </div>
        <div className={styles.field}>
          <FieldLabel htmlFor="backstage-sv-note" aside="optional">
            Note
          </FieldLabel>
          <TextArea
            id="backstage-sv-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What changed, and why"
          />
        </div>
        <div
          className={styles.summary}
          data-testid="SaveVersionPopover-Summary"
        >
          <div className={styles.summaryHead}>
            <Diamond />
            <span>
              {changed} changed {changed === 1 ? 'prop' : 'props'} across{' '}
              {sheets} {sheets === 1 ? 'sheet' : 'sheets'}
            </span>
            <span className={styles.dim}>vs this build</span>
          </div>
          {props.length > 0 && <ChangeList props={props} />}
        </div>
        {aiPreview.hasPending && (
          <p className={styles.note} role="status">
            Apply or discard {agent}'s preview first: a preview isn’t saved with
            the version.
          </p>
        )}
        <p className={styles.note}>
          {place === 'computer'
            ? 'Kept on this computer, not in git. Your state file doesn’t change.'
            : inBrowser
              ? 'Kept in this browser. Only you see it, and the site doesn’t change.'
              : 'Everyone on this site will see it. The live site doesn’t change until a developer merges it.'}
        </p>
      </div>
      <PopoverFoot>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={!canSave}>
          Save version
        </Button>
      </PopoverFoot>
    </form>
  )
}

/**
 * Save version (Tray-Save-Version board): names the current state and keeps
 * it as a version, on the versions server or this computer, anchored under its toolbar button.
 */
const SaveVersionPopover: React.FC<{
  trigger: React.ReactElement
  /** The trigger's label is hidden: name it in a tooltip. */
  labelInTooltip: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}> = ({trigger, labelInTooltip, open, onOpenChange}) => {
  const labelRef = useRef<HTMLInputElement>(null)
  return (
    <Popover
      trigger={trigger}
      tooltip="Save version"
      tooltipDisabled={!labelInTooltip}
      open={open}
      onOpenChange={onOpenChange}
      side="bottom"
      align="end"
      width={372}
      title="Save version"
      closeButton
      initialFocus={labelRef}
      bare
    >
      <SaveVersionForm
        labelRef={labelRef}
        onClose={() => onOpenChange(false)}
      />
    </Popover>
  )
}

export default SaveVersionPopover
