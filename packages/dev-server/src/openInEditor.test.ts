import fs from 'fs'
import os from 'os'
import path from 'path'
import {editorArgs, findOnPath, pickEditor} from './openInEditor'
import {locateJsonPath} from './jsonLocate'

describe('locateJsonPath', () => {
  const text = JSON.stringify(
    {
      sheetsById: {
        Scene: {
          staticOverrides: {byObject: {Box: {x: 1}, 'Odd "key"': {y: 2}}},
          sequence: {tracksByObject: {Ball: {trackData: {}}}},
        },
      },
      revisionHistory: ['a', 'b'],
    },
    null,
    2,
  )
  const lineOf = (needle: string) =>
    text.split('\n').findIndex((l) => l.includes(needle)) + 1

  it('finds a full path', () => {
    const at = locateJsonPath(text, [
      'sheetsById',
      'Scene',
      'staticOverrides',
      'byObject',
      'Box',
    ])
    expect(at).toMatchObject({line: lineOf('"Box"'), depth: 5})
    expect(at!.column).toBe(text.split('\n')[at!.line - 1].indexOf('"') + 1)
  })

  it('handles escaped keys', () => {
    const at = locateJsonPath(text, [
      'sheetsById',
      'Scene',
      'staticOverrides',
      'byObject',
      'Odd "key"',
    ])
    expect(at).toMatchObject({line: lineOf('Odd'), depth: 5})
  })

  it('falls back to the deepest prefix that exists', () => {
    const at = locateJsonPath(text, [
      'sheetsById',
      'Scene',
      'staticOverrides',
      'byObject',
      'Missing',
    ])
    expect(at).toMatchObject({line: lineOf('"byObject"'), depth: 4})
  })

  it("doesn't match the same key under another parent", () => {
    const at = locateJsonPath(text, ['sheetsById', 'Ball'])
    expect(at).toMatchObject({line: lineOf('"sheetsById"'), depth: 1})
  })

  it('returns undefined when nothing matches', () => {
    expect(locateJsonPath(text, ['nope'])).toBeUndefined()
  })
})

describe('editor choice', () => {
  let bin: string
  beforeEach(() => {
    bin = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-editors-'))
  })
  afterEach(() => fs.rmSync(bin, {recursive: true, force: true}))

  const install = (name: string) => {
    const file = path.join(
      bin,
      process.platform === 'win32' ? `${name}.cmd` : name,
    )
    fs.writeFileSync(file, '')
    if (process.platform !== 'win32') fs.chmodSync(file, 0o755)
    return file
  }
  const env = (extra: NodeJS.ProcessEnv = {}) => ({
    PATH: bin,
    PATHEXT: '.EXE;.CMD',
    ...extra,
  })

  it('uses BACKSTAGE_EDITOR, dropping --wait', () => {
    const code = install('code')
    install('cursor')
    expect(
      pickEditor(undefined, env({BACKSTAGE_EDITOR: 'code --wait'})),
    ).toEqual({command: code, args: []})
  })

  it('skips terminal editors in EDITOR', () => {
    install('vim')
    const code = install('code')
    expect(pickEditor(undefined, env({EDITOR: 'vim'}))?.command).toBe(code)
  })

  it('prefers the editor whose terminal runs the server', () => {
    install('code')
    const cursor = install('cursor')
    const fromVsCode = env({
      TERM_PROGRAM: 'vscode',
      VSCODE_GIT_ASKPASS_NODE: 'C:\\Program Files\\Microsoft VS Code\\Code.exe',
    })
    expect(pickEditor(undefined, fromVsCode)?.command).toBe(
      findOnPath('code', fromVsCode),
    )
    expect(pickEditor(undefined, env())?.command).toBe(cursor)
  })

  it('finds nothing when no editor is installed', () => {
    expect(pickEditor(undefined, env())).toBeUndefined()
  })

  it('builds each family’s arguments', () => {
    expect(editorArgs('/usr/bin/code', '/p/s.json', 3, 5)).toEqual([
      '-g',
      '/p/s.json:3:5',
    ])
    expect(editorArgs('C:\\bin\\webstorm64.exe', 'C:\\s.json', 3, 5)).toEqual([
      '--line',
      '3',
      '--column',
      '5',
      'C:\\s.json',
    ])
    expect(editorArgs('zed', 's.json', 3, 5)).toEqual(['s.json:3:5'])
    expect(editorArgs('gedit', 's.json', 3, 5)).toEqual(['s.json'])
  })
})
