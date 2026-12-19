import {usePrism} from '@unseenco/backstage/react'
import React, {useEffect, useRef, useState} from 'react'
import styled from 'styled-components'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import {notify} from '@unseenco/backstage/studio/notify'
import {
  getAuthorName,
  pendingProjectChanges,
  saveVersion,
  saveVersionPhase,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {useVal} from '@unseenco/backstage/react'

const Popover = styled.div`
  ${pointerEventsAutoInNormalMode};
  position: absolute;
  top: 40px;
  right: 0;
  z-index: 10000;
  width: 320px;
  box-sizing: border-box;
  padding: 14px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid var(--studio-border-hover);
  background: var(--studio-popover-bg, #282b2f);
  box-shadow: var(--studio-shadow-dialog);
  color: var(--studio-text-value);
  font-family: var(--studio-font-ui);
  font-size: 12px;
  cursor: default;
`

const Title = styled.h2`
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--studio-text-root);
`

const Field = styled.div`
  margin-bottom: 10px;
`

const Label = styled.label`
  display: block;
  margin-bottom: 4px;
  font-size: 11px;
  color: var(--studio-text-label);
`

const inputCss = `
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 7px 9px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid var(--studio-border-hover);
  background: var(--studio-input-bg);
  color: var(--studio-text-focus);
  font-family: inherit;
  font-size: 12px;
  outline: none;

  &:focus {
    border-color: var(--studio-legacy-accent);
  }
`

const Input = styled.input`
  ${inputCss}
`

const TextArea = styled.textarea`
  ${inputCss}
  resize: vertical;
`

const Helper = styled.div`
  margin-top: 3px;
  font-size: 11px;
  color: var(--studio-text-muted);
`

const Summary = styled.div`
  margin: 12px 0;
  padding: 8px 10px;
  border-radius: var(--studio-legacy-radius);
  background: var(--studio-surface-subtle);
  line-height: 1.45;
  color: var(--studio-text-label);

  & strong {
    font-weight: 600;
    color: var(--studio-text-value);
  }
`

const Actions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
`

const Button = styled.button`
  padding: 7px 12px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid var(--studio-border-hover);
  background: var(--studio-surface);
  color: var(--studio-text-focus);
  font: inherit;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    background: var(--studio-surface-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: 2px;
  }
`

const PrimaryButton = styled(Button)`
  background: var(--studio-legacy-accent);
  border-color: transparent;
  font-weight: 600;

  &:hover:not(:disabled) {
    background: var(--studio-accent-hover);
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`

/**
 * Anchored under the Save version button. Closes on Escape or a click
 * outside `anchorRef`'s wrapper.
 */
const SaveVersionPopover: React.FC<{onClose: () => void}> = ({onClose}) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const [authorName, setAuthorName] = useState(getAuthorName)
  const [label, setLabel] = useState('')
  const [note, setNote] = useState('')
  const saving = useVal(saveVersionPhase.pointer).type === 'saving'
  const pending = usePrism(() => pendingProjectChanges(), [])
  const changed = pending.reduce((n, p) => n + p.changed, 0)
  const sheets = new Set(pending.flatMap((p) => p.sheets)).size

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const wrapper = rootRef.current?.parentElement
      if (wrapper && !e.composedPath().includes(wrapper)) onClose()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () =>
      document.removeEventListener('pointerdown', onPointerDown, true)
  }, [onClose])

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

  // Keep keys away from the studio's shortcuts.
  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.type === 'keydown' && e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <Popover
      ref={rootRef}
      role="dialog"
      aria-label="Save version"
      data-testid="SaveVersionPopover"
      onKeyDown={onKey}
      onKeyUp={onKey}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Title>Save version</Title>
        <Field>
          <Label htmlFor="backstage-sv-author">Your name</Label>
          <Input
            id="backstage-sv-author"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            autoComplete="name"
          />
          <Helper>Remembered on this browser.</Helper>
        </Field>
        <Field>
          <Label htmlFor="backstage-sv-label">Version name</Label>
          <Input
            id="backstage-sv-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Hero intro, slower ease"
            autoFocus
          />
        </Field>
        <Field>
          <Label htmlFor="backstage-sv-note">Note (optional)</Label>
          <TextArea
            id="backstage-sv-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <Summary>
          <strong>
            {changed} changed {changed === 1 ? 'prop' : 'props'} across {sheets}{' '}
            {sheets === 1 ? 'sheet' : 'sheets'}
          </strong>
          , compared with this build.
          <br />
          Everyone on this site will see it. The live site doesn't change until
          a developer merges it.
        </Summary>
        <Actions>
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
          <PrimaryButton type="submit" disabled={!canSave}>
            Save version
          </PrimaryButton>
        </Actions>
      </form>
    </Popover>
  )
}

export default SaveVersionPopover
