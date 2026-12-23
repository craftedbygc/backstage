import {
  findSequencingModules,
  findStaleRules,
  listSourceFiles,
} from './checkLiteBundles'
import {foldLiteChecks} from './foldLiteChecks'

describe('foldLiteChecks()', () => {
  test('turns the calls into `true` and keeps the columns', () => {
    const source = 'if (!isBackstageLiteStudio()) play(isBackstageLiteMode())'
    const folded = foldLiteChecks(source)
    expect(folded).toMatch(/^if \(!true +\) play\(true +\)$/)
    expect(folded).toHaveLength(source.length)
  })

  test('leaves the functions themselves and their imports alone', () => {
    const source = [
      "import {isBackstageLiteStudioLocked} from './backstageLiteMode'",
      'export function isBackstageLiteStudio(): boolean {}',
    ].join('\n')
    expect(foldLiteChecks(source)).toBe(source)
  })
})

describe('findSequencingModules()', () => {
  const sequence = 'backstage/core/src/sequences/Sequence.ts'
  const variants = 'backstage/shared/src/sequence/sequenceVariants.ts'

  test('finds sequencing modules that have code in the bundle', () => {
    expect(
      findSequencingModules([
        {file: 'backstage/core/src/sheets/Sheet.ts', bytes: 3000},
        {file: sequence, bytes: 10},
      ]),
    ).toEqual([expect.stringContaining(sequence)])
    expect(findSequencingModules([{file: sequence, bytes: 0}])).toEqual([])
  })

  test('allows what Lite needs, up to its limit', () => {
    expect(findSequencingModules([{file: variants, bytes: 1500}])).toEqual([])
    expect(findSequencingModules([{file: variants, bytes: 9000}])).toEqual([
      expect.stringContaining(variants),
    ])
  })
})

describe('findStaleRules()', () => {
  test('every rule matches a file on disk, imported by Lite or not', () => {
    expect(findStaleRules(listSourceFiles())).toEqual([])
  })

  test('finds the rules of a file that was renamed', () => {
    const file = 'backstage/studio/src/ai/easing.ts'
    const files = listSourceFiles()
    expect(files).toContain(file)
    expect(findStaleRules(files.filter((f) => f !== file))).toEqual([
      expect.stringContaining('easing'),
    ])
  })
})
