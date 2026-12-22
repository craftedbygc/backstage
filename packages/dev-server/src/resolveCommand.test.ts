import {spawnSync} from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {runResolve} from './resolveCommand'
import {stringifyProjectState} from './stringifyProjectState'
import {runValidate} from './validateCommand'

const state = (revisions: string[], x: number, y: number) => ({
  sheetsById: {
    Main: {
      staticOverrides: {
        byObject: {A: {x, pad1: 1, pad2: 2, pad3: 3}, B: {y}},
      },
    },
  },
  revisionHistory: revisions,
  definitionVersion: '0.4.0',
})
type State = ReturnType<typeof state>

let dir: string
let file: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-resolve-'))
  file = path.join(dir, 'home.json')
})
afterEach(() => fs.rmSync(dir, {recursive: true, force: true}))

/** Merges two edits of `base` with git, leaving its conflict markers. */
function gitMerge(base: State, ours: State, theirs: State, style?: string) {
  const write = (name: string, value: State) => {
    const to = path.join(dir, name)
    fs.writeFileSync(to, stringifyProjectState(value) + '\n')
    return to
  }
  const args = [
    write('ours', ours),
    write('base', base),
    write('theirs', theirs),
  ]
  const merged = spawnSync(
    'git',
    ['merge-file', '-p', ...(style ? [style] : []), ...args],
    {encoding: 'utf8'},
  ).stdout
  expect(merged).toContain('<<<<<<<')
  fs.writeFileSync(file, merged)
  return merged
}
const read = () => JSON.parse(fs.readFileSync(file, 'utf8')) as State
const run = () => runResolve({cwd: dir, files: ['home.json']})

test.each([undefined, '--diff3'])(
  "keeps both sides' edits and revisions under a new one (%s)",
  (style) => {
    gitMerge(
      state(['base'], 0, 0),
      state(['ours', 'base'], 5, 0),
      state(['theirs2', 'theirs1', 'base'], 0, 7),
      style,
    )
    expect(runValidate({cwd: dir, files: ['home.json']}).output[0]).toContain(
      'npx backstage resolve home.json',
    )

    const result = run()
    expect(result.exitCode).toBe(0)
    expect(result.output.join('\n')).toContain('git add home.json')
    const [added, ...rest] = read().revisionHistory
    expect(added).toMatch(/^[\w-]{16}$/)
    expect(rest).toEqual(['ours', 'theirs2', 'base', 'theirs1'])
    expect(read().sheetsById).toEqual(state([], 5, 7).sheetsById)
    expect(runValidate({cwd: dir, files: ['home.json']}).exitCode).toBe(0)
  },
)

test('handles Windows line endings and keeps at most 50 revisions', () => {
  const history = Array.from({length: 49}, (_, i) => `r${i}`)
  const merged = gitMerge(
    state(history, 0, 0),
    state(['ours', ...history], 5, 0),
    state(['theirs', ...history], 0, 7),
  )
  fs.writeFileSync(file, merged.replace(/\n/g, '\r\n'))
  expect(run().exitCode).toBe(0)
  expect(read().revisionHistory).toHaveLength(50)
  expect(read().revisionHistory.slice(1, 4)).toEqual(['ours', 'theirs', 'r0'])
})

test('leaves the file alone when animation data conflicts too', () => {
  const merged = gitMerge(
    state(['base'], 0, 0),
    state(['ours', 'base'], 5, 0),
    state(['theirs', 'base'], 6, 0),
  )
  const result = run()
  expect(result.exitCode).toBe(1)
  expect(result.output[0]).toContain(
    "couldn't merge some of the animation data",
  )
  expect(fs.readFileSync(file, 'utf8')).toBe(merged)
})

test('leaves the file alone when its markers are incomplete', () => {
  const text = '<<<<<<< HEAD\n{}\n'
  fs.writeFileSync(file, text)
  expect(run().exitCode).toBe(1)
  expect(fs.readFileSync(file, 'utf8')).toBe(text)
})

test('does nothing to a file without conflicts', () => {
  const text = JSON.stringify(state(['a'], 1, 1))
  fs.writeFileSync(file, text)
  const result = run()
  expect(result).toEqual({exitCode: 0, output: ['- home.json: no conflicts']})
  expect(fs.readFileSync(file, 'utf8')).toBe(text)
})

test('finds the files through backstage.config.json', () => {
  gitMerge(
    state(['base'], 0, 0),
    state(['ours', 'base'], 5, 0),
    state(['theirs', 'base'], 0, 7),
  )
  fs.writeFileSync(
    path.join(dir, 'backstage.config.json'),
    JSON.stringify({projects: {home: 'home.json'}}),
  )
  expect(runResolve({cwd: dir, files: []}).exitCode).toBe(0)
  expect(read().sheetsById).toEqual(state([], 5, 7).sheetsById)
})
