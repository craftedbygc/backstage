import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  checkPublishedDeclarations,
  collectSpecifiers,
  resolveExportTypes,
} from './publishedDeclarations'

function makePackage(files: Record<string, string>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'published-dts-'))
  for (const [file, text] of Object.entries(files)) {
    const abs = path.join(root, file)
    fs.mkdirSync(path.dirname(abs), {recursive: true})
    fs.writeFileSync(abs, text)
  }
  return root
}

const packageJson = JSON.stringify({
  name: '@unseenco/backstage',
  exports: {
    '.': {types: './dist/core/index.d.ts'},
    './studio': {types: './dist/studio/index.d.ts'},
    './browser-bundles/*': './dist/browser-bundles/*',
  },
  peerDependencies: {three: '*'},
})

describe('collectSpecifiers', () => {
  test('finds imports, re-exports, import types and type references', () => {
    const text = [
      '/// <reference types="node" />',
      "import {A} from './a'",
      "export {B} from '@unseenco/backstage/studio'",
      "export * from './c'",
      "type D = import('three').Object3D",
      '/** @example import {x} from "@theatre/core" */',
      'declare const e: number',
    ].join('\n')
    expect(collectSpecifiers('x.d.ts', text).sort()).toEqual(
      ['./a', './c', '@unseenco/backstage/studio', 'node', 'three'].sort(),
    )
  })
})

describe('resolveExportTypes', () => {
  test('matches exact subpaths and patterns', () => {
    const exportsField = JSON.parse(packageJson).exports
    expect(resolveExportTypes(exportsField, './studio')).toEqual({
      found: true,
      types: './dist/studio/index.d.ts',
    })
    expect(resolveExportTypes(exportsField, './browser-bundles/x.js')).toEqual({
      found: true,
      types: undefined,
    })
    expect(resolveExportTypes(exportsField, './sheets/Sheet').found).toBe(false)
  })
})

describe('checkPublishedDeclarations', () => {
  test('passes when every import resolves', () => {
    const root = makePackage({
      'package.json': packageJson,
      'dist/core/index.d.ts':
        "export * from './types'\nexport type {Object3D} from 'three'\n",
      'dist/core/types.d.ts': 'export type A = 1\n',
      'dist/studio/index.d.ts':
        "import type {A} from '@unseenco/backstage'\nexport type B = A\n",
    })
    expect(checkPublishedDeclarations(root)).toEqual([])
  })

  test('reports deep self-imports, private packages, missing files and tests', () => {
    const root = makePackage({
      'package.json': packageJson,
      'dist/core/index.d.ts': [
        "import {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'",
        "import {x} from '@unseenco/backstage-shared/utils/assets'",
        "import {y} from './missing'",
        'export type Z = ISheet | typeof x | typeof y',
      ].join('\n'),
      'dist/core/index.test.d.ts': 'export {}\n',
    })
    const problems = checkPublishedDeclarations(root)
    expect(problems.map((p) => [p.file, p.specifier])).toEqual(
      expect.arrayContaining([
        ['package.json', './studio'],
        ['dist/core/index.d.ts', '@unseenco/backstage/sheets/BackstageSheet'],
        ['dist/core/index.d.ts', '@unseenco/backstage-shared/utils/assets'],
        ['dist/core/index.d.ts', './missing'],
        ['dist/core/index.test.d.ts', undefined],
      ]),
    )
    expect(problems).toHaveLength(5)
  })
})
