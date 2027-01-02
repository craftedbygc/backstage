import {isMac} from '@unseenco/backstage/studio/utils/isMac'

/**
 * Studio's keyboard shortcuts: one place that says which keys do what, so the
 * key handler matches against it, tooltips print the key from it, and the
 * shortcuts dialog and the guide list it. The handlers live in `useKeyboardShortcuts`.
 */

type ShortcutKeys = {
  /** `KeyboardEvent.key`, matched case-insensitively. */
  key: string
  /** Cmd on macOS, Ctrl elsewhere. */
  mod?: boolean
  shift?: boolean
  alt?: boolean
}

type ShortcutScope = 'global' | 'sequencer'

/** The headings the shortcuts dialog and the guide list them under. */
export const shortcutGroups = [
  {scope: 'global', name: 'Studio-wide'},
  {scope: 'sequencer', name: 'Sequencer'},
] as const satisfies readonly {scope: ShortcutScope; name: string}[]

type ShortcutDef = {
  id: string
  label: string
  scope: ShortcutScope
  /** More than one means any of them triggers it; the first is shown. */
  keys: readonly ShortcutKeys[]
}

const defineShortcuts = <T extends readonly ShortcutDef[]>(defs: T): T => defs

export const shortcuts = defineShortcuts([
  {
    id: 'undo',
    label: 'Undo',
    scope: 'global',
    keys: [{key: 'z', mod: true}],
  },
  {
    id: 'redo',
    label: 'Redo',
    scope: 'global',
    keys: [
      {key: 'z', mod: true, shift: true},
      // Ctrl+Y is Windows' redo; on a Mac it's the Emacs "yank"
      ...(isMac ? [] : [{key: 'y', mod: true}]),
    ],
  },
  {
    id: 'toggleStudio',
    label: 'Hide or show Studio',
    scope: 'global',
    keys: [{key: '\\', alt: true}],
  },
  {
    id: 'focusFilter',
    label: 'Filter the pane',
    scope: 'global',
    keys: [{key: '/'}],
  },
  {
    id: 'showShortcuts',
    label: 'Show keyboard shortcuts',
    scope: 'global',
    // The typed character: where it is depends on the keyboard layout
    keys: [{key: '?'}],
  },
  {
    id: 'toggleOutline',
    label: 'Show or hide the outline',
    scope: 'global',
    keys: [{key: '1', alt: true}],
  },
  {
    id: 'toggleSequencer',
    label: 'Show or hide the sequencer',
    scope: 'global',
    keys: [{key: '2', alt: true}],
  },
  {
    id: 'toggleDetails',
    label: 'Show or hide the details pane',
    scope: 'global',
    keys: [{key: '3', alt: true}],
  },
  {
    id: 'toggleVersions',
    label: 'Show or hide the versions pane',
    scope: 'global',
    keys: [{key: '4', alt: true}],
  },
  {
    id: 'playPause',
    label: 'Play or pause',
    scope: 'sequencer',
    keys: [{key: ' '}],
  },
  {
    id: 'prevFrame',
    label: 'Previous frame',
    scope: 'sequencer',
    keys: [{key: 'ArrowLeft'}],
  },
  {
    id: 'nextFrame',
    label: 'Next frame',
    scope: 'sequencer',
    keys: [{key: 'ArrowRight'}],
  },
  {
    id: 'jumpToStart',
    label: 'Jump to start',
    scope: 'sequencer',
    keys: [{key: 'Home'}],
  },
  {
    id: 'jumpToEnd',
    label: 'Jump to end',
    scope: 'sequencer',
    keys: [{key: 'End'}],
  },
  {
    id: 'prevKeyframe',
    label: 'Previous keyframe',
    scope: 'sequencer',
    keys: [{key: 'ArrowLeft', shift: true}],
  },
  {
    id: 'nextKeyframe',
    label: 'Next keyframe',
    scope: 'sequencer',
    keys: [{key: 'ArrowRight', shift: true}],
  },
  {
    id: 'nudgeKeyframesLeft',
    label: 'Move selected keyframes back 1 frame',
    scope: 'sequencer',
    keys: [{key: 'ArrowLeft', alt: true}],
  },
  {
    id: 'nudgeKeyframesRight',
    label: 'Move selected keyframes forward 1 frame',
    scope: 'sequencer',
    keys: [{key: 'ArrowRight', alt: true}],
  },
  {
    id: 'nudgeKeyframesLeft10',
    label: 'Move selected keyframes back 10 frames',
    scope: 'sequencer',
    keys: [{key: 'ArrowLeft', alt: true, shift: true}],
  },
  {
    id: 'nudgeKeyframesRight10',
    label: 'Move selected keyframes forward 10 frames',
    scope: 'sequencer',
    keys: [{key: 'ArrowRight', alt: true, shift: true}],
  },
  {
    id: 'deleteKeyframes',
    label: 'Delete selected keyframes',
    scope: 'sequencer',
    keys: [{key: 'Delete'}, {key: 'Backspace'}],
  },
] as const)

export type ShortcutId = (typeof shortcuts)[number]['id']

const byId = new Map<string, ShortcutDef>(shortcuts.map((s) => [s.id, s]))

function getShortcut(id: ShortcutId): ShortcutDef {
  return byId.get(id)!
}

type KeyEventLike = Pick<
  KeyboardEvent,
  'key' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'
>

/**
 * Does the event press these keys? Modifiers must match exactly, so Shift+←
 * never triggers ←. `mod` is Cmd on a Mac and Ctrl elsewhere; the other of the
 * two never counts. Digits and `\` are matched on the physical key as well,
 * since Alt changes what `key` says on a Mac.
 */
export function matchesKeys(
  e: KeyEventLike,
  keys: ShortcutKeys,
  mac: boolean = isMac,
): boolean {
  const mod = mac ? e.metaKey : e.ctrlKey
  const otherMod = mac ? e.ctrlKey : e.metaKey
  if (!!keys.mod !== mod || otherMod) return false
  if (!!keys.alt !== e.altKey) return false
  // Shift is part of what makes `/` or `[` on some layouts, so only check it
  // for keys that can't be typed with it.
  if (!!keys.shift !== e.shiftKey && !isShiftTyped(keys.key)) return false
  if (e.key.toLowerCase() === keys.key.toLowerCase()) return true
  if (keys.alt) {
    if (/^\d$/.test(keys.key)) return e.code === `Digit${keys.key}`
    if (keys.key === '\\') {
      return e.code === 'Backslash' || e.code === 'IntlBackslash'
    }
  }
  return false
}

function isShiftTyped(key: string): boolean {
  return key.length === 1 && /[^a-z0-9\\ ]/i.test(key) && key !== '\\'
}

let enabled = true
/** `studio.enableKeyboardShortcuts()` and `disableKeyboardShortcuts()`. */
export function setKeyboardShortcutsEnabled(value: boolean): void {
  enabled = value
}

export function areKeyboardShortcutsEnabled(): boolean {
  return enabled
}

const turnedOff = new Set<ShortcutId>()
/** For the shortcuts that can be turned off on their own, such as play/pause. */
export function setShortcutTurnedOff(id: ShortcutId, off: boolean): void {
  if (off) turnedOff.add(id)
  else turnedOff.delete(id)
}

/** Turned off on its own, or along with all the others. */
export function isShortcutTurnedOff(id: ShortcutId): boolean {
  return !enabled || turnedOff.has(id)
}

/**
 * The shortcuts to list to someone, by group: those this Studio has, whether or
 * not they're turned off.
 */
export function listShortcuts(has: {
  sequencer: boolean
  outline: boolean
  versions: boolean
}) {
  const missing: Partial<Record<ShortcutId, boolean>> = {
    toggleSequencer: !has.sequencer,
    toggleOutline: !has.outline,
    toggleVersions: !has.versions,
  }
  return shortcutGroups
    .filter(({scope}) => has.sequencer || scope !== 'sequencer')
    .map((group) => ({
      ...group,
      shortcuts: shortcuts.filter(
        (s) => s.scope === group.scope && !missing[s.id],
      ),
    }))
}

/** False for every shortcut while they're turned off. */
export function matchesShortcut(
  e: KeyEventLike,
  id: ShortcutId,
  mac: boolean = isMac,
): boolean {
  if (!enabled) return false
  return getShortcut(id).keys.some((k) => matchesKeys(e, k, mac))
}

const KEY_NAMES: Record<string, string> = {
  ' ': 'Space',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Delete: 'Del',
  Backspace: '⌫',
  Home: 'Home',
  End: 'End',
}

/** `⌘Z` on a Mac, `Ctrl+Z` elsewhere. */
export function formatKeys(keys: ShortcutKeys, mac: boolean = isMac): string {
  const key = KEY_NAMES[keys.key] ?? keys.key.toUpperCase()
  if (mac) {
    return (
      (keys.mod ? '⌘' : '') +
      (keys.alt ? '⌥' : '') +
      (keys.shift ? '⇧' : '') +
      key
    )
  }
  return [keys.mod && 'Ctrl', keys.alt && 'Alt', keys.shift && 'Shift', key]
    .filter(Boolean)
    .join('+')
}

/** The label for a tooltip or menu: the first of the shortcut's keys. */
export function shortcutLabel(id: ShortcutId, mac: boolean = isMac): string {
  return formatKeys(getShortcut(id).keys[0], mac)
}
