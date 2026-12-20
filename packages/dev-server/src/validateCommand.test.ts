import fs from 'fs'
import os from 'os'
import path from 'path'
import {runValidate} from './validateCommand'

const good = {
  sheetsById: {},
  revisionHistory: ['r1'],
  definitionVersion: '0.4.0',
}

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-validate-'))
})
afterEach(() => fs.rmSync(dir, {recursive: true, force: true}))

const write = (name: string, value: unknown) =>
  fs.writeFileSync(
    path.join(dir, name),
    typeof value === 'string' ? value : JSON.stringify(value),
  )

describe('runValidate', () => {
  test('passes valid files and fails invalid ones with pointers', () => {
    write('good.json', good)
    write('bad.json', {...good, definitionVersion: 4})
    const result = runValidate({cwd: dir, files: ['good.json', 'bad.json']})
    expect(result.exitCode).toBe(1)
    expect(result.output.join('\n')).toContain('✓ good.json')
    expect(result.output.join('\n')).toContain(
      '✗ bad.json\n  /definitionVersion: must be a string, got number',
    )
  })

  test('reports missing files and bad JSON', () => {
    write('broken.json', '{')
    const result = runValidate({cwd: dir, files: ['nope.json', 'broken.json']})
    expect(result.exitCode).toBe(1)
    const text = result.output.join('\n')
    expect(text).toContain('✗ nope.json\n  file not found')
    expect(text).toContain('✗ broken.json\n  not valid JSON')
  })

  test('lists warnings without failing', () => {
    write('extra.json', {...good, extra: true})
    const result = runValidate({cwd: dir, files: ['extra.json']})
    expect(result.exitCode).toBe(0)
    expect(result.output).toEqual([
      '✓ extra.json',
      '  warning /extra: is not a known property',
    ])
  })

  test('defaults to the projects in backstage.config.json', () => {
    write('backstage.config.json', {
      projects: {home: 'state/home.json', about: 'about.json'},
    })
    fs.mkdirSync(path.join(dir, 'state'))
    write('state/home.json', good)
    const result = runValidate({cwd: dir, files: []})
    expect(result.exitCode).toBe(0)
    expect(result.output).toEqual([
      '- about: about.json does not exist yet (nothing to check)',
      `✓ ${path.join('state', 'home.json')}`,
    ])
  })

  test('fails without files or a config', () => {
    const result = runValidate({cwd: dir, files: []})
    expect(result.exitCode).toBe(1)
    expect(result.output[0]).toMatch(/No backstage\.config\.json found/)
  })
})
