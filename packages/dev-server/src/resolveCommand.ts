import {randomBytes} from 'crypto'
import fs from 'fs'
import path from 'path'
import {isDeepStrictEqual} from 'util'
import {stringifyProjectState} from './stringifyProjectState'
import {hasConflictMarkers, listStateFiles} from './validateCommand'
import type {ValidateResult} from './validateCommand'
import {formatStateProblems, validateProjectState} from './validateState'

/** As in Studio, which keeps this many revisions per project. */
const MAX_REVISIONS = 50

/**
 * Both sides of a file with git conflict markers, and the lines its conflicts
 * start on. Undefined when the markers don't pair up.
 */
function splitConflicts(
  text: string,
): {ours: string; theirs: string; lines: number[]} | undefined {
  const ours: string[] = []
  const theirs: string[] = []
  const lines: number[] = []
  // `base` is the common ancestor that merge.conflictStyle=diff3 adds.
  let side: 'both' | 'ours' | 'base' | 'theirs' = 'both'
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const marker = /^(<{7}|\|{7}|={7}|>{7})( |$)/.exec(line)?.[1][0]
    if (marker === '<') {
      if (side !== 'both') return undefined
      side = 'ours'
      lines.push(i + 1)
    } else if (marker === '|') {
      if (side !== 'ours') return undefined
      side = 'base'
    } else if (marker === '=') {
      if (side !== 'ours' && side !== 'base') return undefined
      side = 'theirs'
    } else if (marker === '>') {
      if (side !== 'theirs') return undefined
      side = 'both'
    } else {
      if (side === 'both' || side === 'ours') ours.push(line)
      if (side === 'both' || side === 'theirs') theirs.push(line)
    }
  }
  if (side !== 'both') return undefined
  return {ours: ours.join('\n'), theirs: theirs.join('\n'), lines}
}

/** A new revision, then both histories, newest first, without repeats. */
function joinRevisions(ours: string[], theirs: string[]): string[] {
  const joined = new Set([randomBytes(12).toString('base64url')])
  for (let i = 0; i < Math.max(ours.length, theirs.length); i++) {
    if (i < ours.length) joined.add(ours[i])
    if (i < theirs.length) joined.add(theirs[i])
  }
  return [...joined].slice(0, MAX_REVISIONS)
}

const isHistory = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((r) => typeof r === 'string')

/**
 * The file's new contents, or why it can't be resolved. Only conflicts in
 * `revisionHistory` are resolved: git has already merged everything else.
 */
export function resolveRevisionConflict(
  text: string,
): {ok: true; contents: string} | {ok: false; reason: string} {
  const sides = splitConflicts(text)
  if (!sides) {
    return {ok: false, reason: 'its conflict markers are incomplete'}
  }
  let ours: Record<string, unknown>
  let theirs: Record<string, unknown>
  try {
    ours = JSON.parse(sides.ours)
    theirs = JSON.parse(sides.theirs)
  } catch (e) {
    return {
      ok: false,
      reason: `one side isn't valid JSON: ${(e as Error).message}`,
    }
  }
  const {revisionHistory: ourRevisions, ...ourContent} = ours
  const {revisionHistory: theirRevisions, ...theirContent} = theirs
  if (!isDeepStrictEqual(ourContent, theirContent)) {
    return {
      ok: false,
      reason: `git couldn't merge some of the animation data either. Resolve it by hand (conflicts start on line ${sides.lines.join(
        ', ',
      )}), or keep one side's file and redo the other's edit in Studio`,
    }
  }
  if (!isHistory(ourRevisions) || !isHistory(theirRevisions)) {
    return {ok: false, reason: 'its revisionHistory is not a list of ids'}
  }
  const merged = {
    ...ours,
    revisionHistory: joinRevisions(ourRevisions, theirRevisions),
  }
  const validation = validateProjectState(merged)
  if (!validation.ok) {
    return {
      ok: false,
      reason: `the merged state isn't valid:\n${formatStateProblems(
        validation.errors,
      )}`,
    }
  }
  return {ok: true, contents: stringifyProjectState(merged) + '\n'}
}

/**
 * `backstage resolve [file...]`: resolves the conflict git reports in
 * `revisionHistory` whenever two branches both saved a state file. With no
 * files, looks at every project in `backstage.config.json`.
 */
export function runResolve(opts: {
  cwd: string
  files: string[]
  configFile?: string
}): ValidateResult {
  const listed = listStateFiles(opts)
  const output = [...listed.output]
  if (!listed.ok) return {exitCode: 1, output}

  let failed = 0
  const resolved: string[] = []
  for (const file of listed.files) {
    const shown = path.relative(opts.cwd, file) || file
    let text: string
    try {
      text = fs.readFileSync(file, 'utf8')
    } catch (e) {
      failed++
      output.push(`✗ ${shown}: ${(e as Error).message}`)
      continue
    }
    if (!hasConflictMarkers(text)) {
      output.push(`- ${shown}: no conflicts`)
      continue
    }
    const result = resolveRevisionConflict(text)
    if (!result.ok) {
      failed++
      output.push(`✗ ${shown}: not changed, ${result.reason}`)
      continue
    }
    fs.writeFileSync(file, result.contents, 'utf8')
    resolved.push(shown)
    output.push(`✓ ${shown}: kept both sides, with a new revision`)
  }
  if (resolved.length) {
    output.push(
      `\nNext: git add ${resolved
        .map((f) => (/\s/.test(f) ? `"${f}"` : f))
        .join(' ')}`,
    )
  }
  return {exitCode: failed ? 1 : 0, output}
}
