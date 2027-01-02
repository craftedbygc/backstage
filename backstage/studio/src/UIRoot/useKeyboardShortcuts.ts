import {isPanelShown} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanes'
import {
  detailPanelId,
  outlinePanelId,
  sequencerPanelId,
} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import {
  isDetailsOnly,
  isSinglePane,
} from '@unseenco/backstage/studio/utils/studioLayout'
import {useEffect} from 'react'
import {val} from '@unseenco/backstage/dataverse'
import {
  isBackstageLiteStudio,
  isBackstageLiteStudioLocked,
} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getSelectedSequence} from '@unseenco/backstage/studio/selectors'
import {
  jumpToEnd,
  jumpToKeyframe,
  jumpToStart,
  stepFrame,
  toggleSequencePlayback,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/sequencePlayback'
import {
  focusFilter,
  trackPointerPath,
} from '@unseenco/backstage/studio/shortcuts/filterFocus'
import type {ShortcutId} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {
  isShortcutTurnedOff,
  matchesShortcut,
  setShortcutTurnedOff,
  shortcuts,
} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {
  toggleVersionsPanel,
  versionPlaces,
  versionsPanelOpen,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {
  settingsPaneOpen,
  shortcutsDialogOpen,
  toggleSettingsPane,
} from '@unseenco/backstage/studio/settings/settingsStore'

export {getIsPlayheadAttachedToFocusRange} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/sequencePlayback'

export function disablePlayPauseKeyboardShortcut() {
  setShortcutTurnedOff('playPause', true)
}

export function enablePlayPauseKeyboardShortcut() {
  setShortcutTurnedOff('playPause', false)
}

export function disableVisibilityToggleKeyboardShortcut() {
  setShortcutTurnedOff('toggleStudio', true)
}

export function enableVisibilityToggleKeyboardShortcut() {
  setShortcutTurnedOff('toggleStudio', false)
}

/**
 * True when the event target is a text-editable field where browser-native
 * editing shortcuts (e.g. Ctrl+Z for text) should take precedence over
 * studio shortcuts. Non-text inputs like checkboxes must not block undo/redo.
 */
export function isTextEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false

  if (target.tagName === 'TEXTAREA') return true

  if (target.tagName === 'INPUT') {
    const type = (target as HTMLInputElement).type
    return (
      type !== 'checkbox' &&
      type !== 'radio' &&
      type !== 'button' &&
      type !== 'submit' &&
      type !== 'reset' &&
      type !== 'file' &&
      type !== 'color' &&
      type !== 'range'
    )
  }

  return target.isContentEditable
}

const STUDIO_ROOT_IDS = [
  'backstagejs-studio-root',
  'backstagejs-faux-shadow-root',
]

/**
 * Whether a key press is Studio's to take: focus is on the page body (nothing
 * focused) or inside Studio. A focused control of the host page keeps its keys.
 */
export function isStudioOrBodyTarget(path: readonly EventTarget[]): boolean {
  const target = path[0]
  if (!(target instanceof Element)) return true
  if (target === document.body || target === document.documentElement) {
    return true
  }
  return isInStudio(path)
}

const isInStudio = (path: readonly EventTarget[]) =>
  path.some((el) => el instanceof Element && STUDIO_ROOT_IDS.includes(el.id))

/** Controls that use the arrow, Home and End keys themselves. */
const OWNS_ARROWS =
  'input,select,textarea,[role=slider],[role=spinbutton],[role=menu],[role=listbox],[role=radiogroup],[role=tablist],[role=grid],[role=tree],[role=combobox]'

/**
 * Whether a site's visitor can use the shortcut in `layout: 'details-only'`.
 * The page keeps its own undo unless the focus is in the pane.
 */
const isForVisitors = (id: ShortcutId, path: readonly EventTarget[]) =>
  id === 'toggleStudio' ||
  ((id === 'undo' || id === 'redo') && isInStudio(path))

export function targetOwnsArrowKeys(target: EventTarget | undefined): boolean {
  return target instanceof Element && target.closest(OWNS_ARROWS) !== null
}

function setPin(
  key: 'pinOutline' | 'pinSequenceEditor' | 'pinDetails',
  visible: boolean,
) {
  getStudio().transaction(({stateEditors}) => {
    const ed = stateEditors.studio.ahistoric
    if (key === 'pinOutline') ed.setPinOutline(visible)
    else if (key === 'pinSequenceEditor') ed.setPinSequenceEditor(visible)
    else ed.setPinDetails(visible)
  })
}

type Handler = (e: KeyboardEvent) => boolean

const withSequence =
  (run: (seq: NonNullable<ReturnType<typeof getSelectedSequence>>) => void) =>
  (): boolean => {
    const seq = getSelectedSequence()
    // Page mode scrubs with the page's own scroll; its arrows are the page's
    if (!seq || seq._sheet.getSequenceMode() === 'page') return false
    run(seq)
    return true
  }

/** Studio Lite, which has no sequencer, is built without these. */
const sequenceHandlers = (): Partial<Record<ShortcutId, Handler>> => ({
  playPause: () => {
    if (isShortcutTurnedOff('playPause')) return false
    const seq = getSelectedSequence()
    if (!seq) return false
    toggleSequencePlayback(seq)
    return true
  },
  prevFrame: withSequence((seq) => stepFrame(seq, -1)),
  nextFrame: withSequence((seq) => stepFrame(seq, 1)),
  jumpToStart: withSequence(jumpToStart),
  jumpToEnd: withSequence(jumpToEnd),
  prevKeyframe: withSequence((seq) => void jumpToKeyframe(seq, -1)),
  nextKeyframe: withSequence((seq) => void jumpToKeyframe(seq, 1)),
})

/** What each registry entry does; false means it didn't apply. */
const handlers: Partial<Record<ShortcutId, Handler>> = {
  undo: () => (getStudio().undo(), true),
  redo: () => (getStudio().redo(), true),
  toggleStudio: () => {
    if (isShortcutTurnedOff('toggleStudio')) return false
    getStudio().transaction(({stateEditors, drafts}) => {
      stateEditors.studio.ahistoric.setVisibilityState(
        drafts.ahistoric.visibilityState === 'everythingIsHidden'
          ? 'everythingIsVisible'
          : 'everythingIsHidden',
      )
    })
    return true
  },
  focusFilter,
  showShortcuts: () => (shortcutsDialogOpen.set(true), true),
  toggleOutline: () => {
    if (isSinglePane()) return false
    setPin('pinOutline', !isPanelShown(outlinePanelId))
    return true
  },
  toggleSequencer: () => {
    if (isBackstageLiteStudio()) return false
    setPin('pinSequenceEditor', !isPanelShown(sequencerPanelId))
    return true
  },
  toggleDetails: () => {
    const versionsShown = versionsPanelOpen.get() && versionPlaces().length > 0
    if (versionsShown || settingsPaneOpen.get()) {
      toggleVersionsPanel(false)
      toggleSettingsPane(false)
      setPin('pinDetails', true)
    } else {
      setPin('pinDetails', !isPanelShown(detailPanelId))
    }
    return true
  },
  toggleVersions: () => {
    if (versionPlaces().length === 0) return false
    if (
      versionsPanelOpen.get() &&
      !settingsPaneOpen.get() &&
      isPanelShown(detailPanelId)
    ) {
      setPin('pinDetails', false)
    } else {
      toggleVersionsPanel(true)
      toggleSettingsPane(false)
      setPin('pinDetails', true)
    }
    return true
  },
  ...(isBackstageLiteStudioLocked() ? {} : sequenceHandlers()),
}

/** Shortcuts that act wherever focus is, as before the registry. */
const ANYWHERE: ReadonlySet<ShortcutId> = new Set([
  'undo',
  'redo',
  'toggleStudio',
])
const NEEDS_ARROW_KEYS: ReadonlySet<ShortcutId> = new Set([
  'prevFrame',
  'nextFrame',
  'jumpToStart',
  'jumpToEnd',
  'prevKeyframe',
  'nextKeyframe',
])

export default function useKeyboardShortcuts() {
  const studio = getStudio()
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      const path = e.composedPath()
      if (isTextEditableTarget(path[0] ?? null)) return
      const hidden =
        val(studio.atomP.ahistoric.visibilityState) === 'everythingIsHidden'
      for (const def of shortcuts) {
        const id = def.id
        const handler = handlers[id]
        if (!handler || !matchesShortcut(e, id)) continue
        if (hidden && id !== 'toggleStudio') return
        if (isDetailsOnly() && !isForVisitors(id, path)) return
        if (!ANYWHERE.has(id) && !isStudioOrBodyTarget(path)) return
        if (NEEDS_ARROW_KEYS.has(id) && targetOwnsArrowKeys(path[0])) return
        if (!handler(e)) return
        e.preventDefault()
        e.stopPropagation()
        return
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('pointermove', trackPointerPath, {passive: true})
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('pointermove', trackPointerPath)
    }
  }, [])
}
