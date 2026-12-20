import fs from 'fs'
import path from 'path'
import {loadConfig, resolveStateFile} from './config'
import {formatStateProblems, validateProjectState} from './validateState'

export type ValidateResult = {
  exitCode: number
  /** Lines for stdout. */
  output: string[]
}

const indent = (text: string) =>
  text
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n')

/**
 * `backstage validate [file...]`: checks state files against the project
 * state schema. With no files, checks every project in `backstage.config.json`
 * whose state file exists.
 */
export function runValidate(opts: {
  cwd: string
  files: string[]
  configFile?: string
}): ValidateResult {
  const output: string[] = []
  let files = opts.files.map((file) => path.resolve(opts.cwd, file))

  if (files.length === 0) {
    const loaded = loadConfig({cwd: opts.cwd, configFile: opts.configFile})
    if (!loaded.ok) {
      return {
        exitCode: 1,
        output: [`${loaded.error} Pass state files to check them directly.`],
      }
    }
    for (const [id, relative] of Object.entries(loaded.config.projects)) {
      const file = resolveStateFile(loaded.root, relative)
      if (!file) {
        output.push(
          `✗ ${id}: "${relative}" is not a .json file inside ${loaded.root}`,
        )
        return {exitCode: 1, output}
      }
      if (fs.existsSync(file)) files.push(file)
      else
        output.push(
          `- ${id}: ${relative} does not exist yet (nothing to check)`,
        )
    }
    if (files.length === 0) {
      output.push('No state files to check.')
      return {exitCode: 0, output}
    }
  }

  let failed = 0
  for (const file of files) {
    const shown = path.relative(opts.cwd, file) || file
    let state: unknown
    try {
      state = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch (e) {
      failed++
      const reason =
        (e as NodeJS.ErrnoException).code === 'ENOENT'
          ? 'file not found'
          : `not valid JSON: ${(e as Error).message}`
      output.push(`✗ ${shown}\n  ${reason}`)
      continue
    }
    const result = validateProjectState(state)
    if (!result.ok) failed++
    output.push(`${result.ok ? '✓' : '✗'} ${shown}`)
    if (result.errors.length)
      output.push(indent(formatStateProblems(result.errors)))
    if (result.warnings.length) {
      output.push(
        indent(
          formatStateProblems(result.warnings)
            .split('\n')
            .map((line) => `warning ${line}`)
            .join('\n'),
        ),
      )
    }
  }
  if (failed) {
    output.push(
      `\n${failed} of ${files.length} state file(s) invalid. Hand-edit static values only (staticOverrides); let Studio write sequences and keyframes.`,
    )
  }
  return {exitCode: failed ? 1 : 0, output}
}
