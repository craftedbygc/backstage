/*
 * @jest-environment jsdom
 */
import '@unseenco/backstage/studio'
import {setCodeEasePresets} from './easePresets'
import {easePresetLine, easePresetNameProblem} from './editEasePresets'

test('names of presets', () => {
  setCodeEasePresets({'Card pop': {type: 'spring', bounce: 0.4}})
  try {
    expect(easePresetNameProblem('Soft land')).toBeUndefined()
    expect(easePresetNameProblem('')).toBe('Give it a name.')
    expect(easePresetNameProblem('x'.repeat(41))).toBe(
      'Use up to 40 characters.',
    )
    expect(easePresetNameProblem('__proto__')).toBe('That name can’t be used.')
    expect(easePresetNameProblem('card POP')).toBe('That name is taken.')
    expect(easePresetNameProblem('quad out')).toBe('That name is taken.')
    // Renaming it to itself, or in another case
    expect(easePresetNameProblem('Card Pop', 'Card pop')).toBeUndefined()
  } finally {
    setCodeEasePresets({})
  }
})

test('a line to paste', () => {
  expect(easePresetLine('Card pop', {type: 'spring', bounce: 0.4})).toBe(
    '"Card pop": {"type": "spring", "bounce": 0.4}',
  )
  expect(easePresetLine('A "b"', [0.2, 0.9, 0.3, 1.1])).toBe(
    '"A \\"b\\"": [0.2, 0.9, 0.3, 1.1]',
  )
})
