import {usePrism, useVal} from '@unseenco/backstage/react'
import React, {useRef, useState} from 'react'
import {notify} from '@unseenco/backstage/studio/notify'
import {
  getAuthorName,
  pendingProjectChanges,
  saveVersion,
  saveVersionPhase,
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

  const canSave = !saving && authorName.trim() !== '' && label.trim() !== ''

  const submit = async () => {
    if (!canSave) return
    const saved = await saveVersion({
      label: label.trim(),
      note: note.trim() || undefined,
      authorName: authorName.trim(),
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
        <div className={styles.summary}>
          <Diamond />
          <span>
            {changed} changed {changed === 1 ? 'prop' : 'props'} across {sheets}{' '}
            {sheets === 1 ? 'sheet' : 'sheets'}
          </span>
          <span className={styles.dim}>vs this build</span>
        </div>
        <p className={styles.note}>
          Everyone on this site will see it. The live site doesn’t change until
          a developer merges it.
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
 * Save version (Tray-Save-Version board): names the current state and
 * uploads it as a version, anchored under its toolbar button.
 */
const SaveVersionPopover: React.FC<{
  trigger: React.ReactElement
  open: boolean
  onOpenChange: (open: boolean) => void
}> = ({trigger, open, onOpenChange}) => {
  const labelRef = useRef<HTMLInputElement>(null)
  return (
    <Popover
      trigger={trigger}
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
