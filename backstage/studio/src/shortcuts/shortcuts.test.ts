/*
 * @jest-environment jsdom
 */
import {
  formatKeys,
  matchesKeys,
  matchesShortcut,
  setKeyboardShortcutsEnabled,
  shortcutLabel,
  shortcuts,
} from './shortcuts'
import {pickFilterField} from './filterFocus'
import {neighbourPosition} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/sequencePlayback'

const ev = (
  key: string,
  mods: Partial<{
    ctrlKey: boolean
    metaKey: boolean
    shiftKey: boolean
    altKey: boolean
    code: string
  }> = {},
) => ({
  key,
  code: mods.code ?? '',
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
})

describe('shortcut registry', () => {
  it('has unique ids and no two shortcuts on the same keys', () => {
    const ids = shortcuts.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    const seen = new Set<string>()
    for (const s of shortcuts) {
      for (const k of s.keys) {
        const sig = formatKeys(k, true)
        expect(seen.has(sig)).toBe(false)
        seen.add(sig)
      }
    }
  })

  it('uses Cmd on a Mac and Ctrl elsewhere', () => {
    const k = {key: 'z', mod: true}
    expect(matchesKeys(ev('z', {metaKey: true}), k, true)).toBe(true)
    expect(matchesKeys(ev('z', {ctrlKey: true}), k, true)).toBe(false)
    expect(matchesKeys(ev('z', {ctrlKey: true}), k, false)).toBe(true)
    expect(matchesKeys(ev('z', {metaKey: true}), k, false)).toBe(false)
  })

  it('needs modifiers to match exactly', () => {
    expect(matchesShortcut(ev('ArrowLeft'), 'prevFrame')).toBe(true)
    expect(
      matchesShortcut(ev('ArrowLeft', {shiftKey: true}), 'prevFrame'),
    ).toBe(false)
    expect(
      matchesShortcut(ev('ArrowLeft', {shiftKey: true}), 'prevKeyframe'),
    ).toBe(true)
    expect(matchesShortcut(ev('ArrowLeft', {altKey: true}), 'prevFrame')).toBe(
      false,
    )
    expect(matchesShortcut(ev(' '), 'playPause')).toBe(true)
    expect(matchesShortcut(ev(' ', {ctrlKey: true}), 'playPause')).toBe(false)
  })

  it('tells undo from redo', () => {
    const undo = ev('z', {ctrlKey: true})
    const redo = ev('Z', {ctrlKey: true, shiftKey: true})
    expect(matchesShortcut(undo, 'undo', false)).toBe(true)
    expect(matchesShortcut(undo, 'redo', false)).toBe(false)
    expect(matchesShortcut(redo, 'redo', false)).toBe(true)
    expect(matchesShortcut(redo, 'undo', false)).toBe(false)
    const ctrlY = ev('y', {ctrlKey: true})
    expect(matchesShortcut(ctrlY, 'redo', false)).toBe(true)
    expect(matchesShortcut(ctrlY, 'redo', true)).toBe(false)
  })

  it('matches Alt+digit and Alt+\\ on the physical key', () => {
    expect(
      matchesShortcut(ev('¡', {altKey: true, code: 'Digit1'}), 'toggleOutline'),
    ).toBe(true)
    expect(
      matchesShortcut(
        ev('«', {altKey: true, code: 'Backslash'}),
        'toggleStudio',
      ),
    ).toBe(true)
  })

  it('formats labels per platform', () => {
    expect(shortcutLabel('undo', true)).toBe('⌘Z')
    expect(shortcutLabel('undo', false)).toBe('Ctrl+Z')
    expect(shortcutLabel('nextKeyframe', false)).toBe('Shift+→')
    expect(shortcutLabel('nextKeyframe', true)).toBe('⇧→')
    expect(shortcutLabel('playPause', false)).toBe('Space')
    expect(shortcutLabel('toggleOutline', true)).toBe('⌥1')
    expect(shortcutLabel('toggleOutline', false)).toBe('Alt+1')
  })
})

describe('neighbourPosition', () => {
  const kfs = [0, 0.5, 1, 2]
  it('finds the next and previous keyframe', () => {
    expect(neighbourPosition(kfs, 0.5, 1)).toBe(1)
    expect(neighbourPosition(kfs, 0.5, -1)).toBe(0)
    expect(neighbourPosition(kfs, 0.7, -1)).toBe(0.5)
    expect(neighbourPosition(kfs, 2, 1)).toBeUndefined()
    expect(neighbourPosition(kfs, 0, -1)).toBeUndefined()
  })
})

describe('pickFilterField', () => {
  it('picks the field of the pane under the pointer', () => {
    document.body.innerHTML = `<div id="root"><section id="a"><div id="a1"></div><input id="fa"></section><section id="b"><div id="b1"></div><input id="fb"></section></div>`
    const q = (id: string) => document.getElementById(id)!
    const fields = [q('fa'), q('fb')] as HTMLInputElement[]
    const path = (id: string) => {
      const out: Element[] = []
      for (let el: Element | null = q(id); el; el = el.parentElement) {
        out.push(el)
      }
      return out
    }
    expect(pickFilterField(path('b1'), fields)).toBe(q('fb'))
    expect(pickFilterField(path('a1'), fields)).toBe(q('fa'))
    expect(pickFilterField([q('root')], fields)).toBeUndefined()
  })
})

test('turning the shortcuts off stops every one from matching', () => {
  const space = {
    key: ' ',
    code: 'Space',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
  }
  setKeyboardShortcutsEnabled(false)
  expect(matchesShortcut(space, 'playPause')).toBe(false)
  setKeyboardShortcutsEnabled(true)
  expect(matchesShortcut(space, 'playPause')).toBe(true)
})
