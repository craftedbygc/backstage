import React, {useRef, useState} from 'react'
import {
  AlertDialog,
  Button,
  Dialog,
  MenuHeader,
  MenuItem,
  MenuSeparator,
  PointerMenu,
} from '@unseenco/backstage/studio/primitives'
import type {
  Ease,
  EasePreset,
} from '@unseenco/backstage/studio/easing/easePresets'
import {
  deleteEasePreset,
  easePresetLine,
  saveEasePreset,
} from '@unseenco/backstage/studio/easing/editEasePresets'
import {notify} from '@unseenco/backstage/studio/notify'
import {copyText} from '@unseenco/backstage/studio/utils/copyText'
import styles from './CurveEditorPopover.module.css'

/** The right-click menu of one of the project's presets. */
export const EasePresetMenu: React.FC<{
  preset: EasePreset
  point: {clientX: number; clientY: number}
  canSave: boolean
  /** `null` while there is a hold, which can't be a preset. */
  currentEase: Ease | null
  onRename: () => void
  onDelete: () => void
  onClose: () => void
}> = ({preset, point, canSave, currentEase, onRename, onDelete, onClose}) => {
  if (preset.source === 'code' || !canSave) {
    return (
      <PointerMenu point={point} onClose={onClose}>
        <MenuHeader>
          {preset.source === 'code'
            ? 'Set in code, so change it there'
            : 'Can’t write to the config file'}
        </MenuHeader>
      </PointerMenu>
    )
  }
  const replace = async (ease: Ease) => {
    const result = await saveEasePreset(preset.name, ease)
    if (!result.ok) notify.error('Couldn’t replace the preset', result.message)
  }
  return (
    <PointerMenu point={point} onClose={onClose}>
      <MenuItem onClick={onRename}>Rename</MenuItem>
      <MenuItem
        disabled={!currentEase}
        onClick={() => currentEase && void replace(currentEase)}
      >
        Replace with current ease
      </MenuItem>
      <MenuSeparator />
      <MenuItem variant="danger" onClick={onDelete}>
        Delete
      </MenuItem>
    </PointerMenu>
  )
}

export const EasePresetDeleteDialog: React.FC<{
  preset: EasePreset
  onClose: () => void
}> = ({preset, onClose}) => {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const remove = async () => {
    onClose()
    const result = await deleteEasePreset(preset.name)
    if (!result.ok) notify.error('Couldn’t delete the preset', result.message)
  }
  return (
    <AlertDialog
      open
      onOpenChange={(open) => !open && onClose()}
      initialFocus={cancelRef}
      data-testid="EasePresetDeleteDialog"
      title={`Delete “${preset.name}”?`}
      description="This takes it out of backstage.config.json, and undo doesn’t bring it back. Tweens that use it keep their easing."
      footer={
        <>
          <Button ref={cancelRef} variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void remove()}>
            Delete preset
          </Button>
        </>
      }
    />
  )
}

/** Shows a preset to save by hand, when Studio can't write to the config file. */
export const EasePresetPasteDialog: React.FC<{
  name: string
  ease: Ease
  /** Why saving failed, when it was tried. */
  problem?: string
  onClose: () => void
}> = ({name, ease, problem, onClose}) => {
  const line = easePresetLine(name, ease)
  const copyRef = useRef<HTMLButtonElement>(null)
  const [copied, setCopied] = useState(false)
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      initialFocus={copyRef}
      width={400}
      data-testid="EasePresetPasteDialog"
      title="Add the preset to your project"
      description={
        problem
          ? `Studio couldn’t save it: ${problem} Paste this line instead:`
          : 'Studio needs the dev server to save it for you. Paste this line instead:'
      }
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Done
          </Button>
          <Button
            ref={copyRef}
            variant="primary"
            onClick={() => void copyText(line).then(setCopied)}
          >
            {copied ? 'Copied' : 'Copy line'}
          </Button>
        </>
      }
    >
      <pre className={styles.pasteLine}>{line}</pre>
      <ul className={styles.places}>
        <li>
          In <code>backstage.config.json</code>, inside{' '}
          <code>settings.easePresets</code>. Studio reads it through the dev
          server.
        </li>
        <li>
          Or in code, inside the <code>easePresets</code> of{' '}
          <code>studio.initialize()</code>. This works without a dev server.
        </li>
      </ul>
    </Dialog>
  )
}
