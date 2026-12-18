import fs from 'fs'
import os from 'os'
import path from 'path'
import {ensureEnvToken, readEnvValue, setEnvValue} from './envFile'

describe('readEnvValue', () => {
  test('reads plain, quoted, exported and commented values', () => {
    const content = [
      'OTHER=1',
      'export A=plain # comment',
      'B="double quoted"',
      "C='single'",
      'D=',
    ].join('\n')
    expect(readEnvValue(content, 'A')).toBe('plain')
    expect(readEnvValue(content, 'B')).toBe('double quoted')
    expect(readEnvValue(content, 'C')).toBe('single')
    expect(readEnvValue(content, 'D')).toBeUndefined()
    expect(readEnvValue(content, 'MISSING')).toBeUndefined()
  })

  test("doesn't match a key that only ends with the name", () => {
    expect(readEnvValue('XA=1\n', 'A')).toBeUndefined()
  })

  test('handles CRLF', () => {
    expect(readEnvValue('A=1\r\nB=2\r\n', 'A')).toBe('1')
  })
})

describe('setEnvValue', () => {
  test('appends to an empty file', () => {
    expect(setEnvValue('', 'A', 'x')).toBe('A=x\n')
  })

  test('appends after a last line with no newline', () => {
    expect(setEnvValue('B=1', 'A', 'x')).toBe('B=1\nA=x\n')
  })

  test('replaces the existing line and keeps the rest', () => {
    expect(setEnvValue('B=1\r\nA=old\r\nC=3\r\n', 'A', 'x')).toBe(
      'B=1\r\nA=x\r\nC=3\r\n',
    )
  })
})

describe('ensureEnvToken', () => {
  let dir: string
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-env-'))
  })
  afterEach(() => {
    fs.rmSync(dir, {recursive: true, force: true})
  })

  test('creates .env.local with a token, then reuses it', () => {
    const first = ensureEnvToken({dir, key: 'VITE_T'})
    expect(first.created).toBe(true)
    expect(first.token).toMatch(/^[0-9a-f]{48}$/)
    expect(fs.readFileSync(first.file, 'utf8')).toBe(`VITE_T=${first.token}\n`)

    const second = ensureEnvToken({dir, key: 'VITE_T'})
    expect(second).toEqual({...first, created: false})
  })

  test('keeps the other variables in an existing file', () => {
    const file = path.join(dir, '.env.local')
    fs.writeFileSync(file, 'API_URL=http://x\n')
    const {token} = ensureEnvToken({dir, key: 'VITE_T'})
    expect(fs.readFileSync(file, 'utf8')).toBe(
      `API_URL=http://x\nVITE_T=${token}\n`,
    )
  })
})
