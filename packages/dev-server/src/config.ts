import fs from 'fs'
import path from 'path'
import {DEV_SERVER_CONFIG_FILE} from './protocol'

/**
 * Contents of `backstage.config.json`.
 *
 * @example
 * ```json
 * {"projects": {"home": "src/backstage/home.json"}}
 * ```
 */
export interface DevServerConfig {
  /** Project id → state file, relative to the config file's folder. */
  projects: Record<string, string>
}

export type LoadedConfig =
  | {ok: true; config: DevServerConfig; root: string; file: string | undefined}
  | {ok: false; error: string; root: string; file: string | undefined}

/** Walks up from `startDir` to the filesystem root looking for the config file. */
export function findConfigFile(startDir: string): string | undefined {
  let dir = path.resolve(startDir)
  for (;;) {
    const candidate = path.join(dir, DEV_SERVER_CONFIG_FILE)
    if (fs.existsSync(candidate)) return candidate
    const parent = path.dirname(dir)
    if (parent === dir) return undefined
    dir = parent
  }
}

export function validateConfig(
  value: unknown,
): {ok: true; config: DevServerConfig} | {ok: false; error: string} {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {ok: false, error: 'The config must be a JSON object.'}
  }
  const projects = (value as {projects?: unknown}).projects
  if (!projects || typeof projects !== 'object' || Array.isArray(projects)) {
    return {
      ok: false,
      error: 'The config needs a "projects" object: {"<projectId>": "<path>"}.',
    }
  }
  for (const [id, file] of Object.entries(projects)) {
    if (typeof file !== 'string' || !file.endsWith('.json')) {
      return {
        ok: false,
        error: `projects["${id}"] must be a path to a .json file.`,
      }
    }
  }
  return {ok: true, config: {projects: projects as Record<string, string>}}
}

/**
 * Reads the config. With `inline`, uses that and `root` as given; otherwise
 * reads `configFile` (or the nearest `backstage.config.json` above `cwd`).
 * Paths in the config are relative to the folder the config file is in.
 */
export function loadConfig(opts: {
  inline?: DevServerConfig
  configFile?: string
  root?: string
  cwd: string
}): LoadedConfig {
  if (opts.inline) {
    const root = path.resolve(opts.root ?? opts.cwd)
    const checked = validateConfig(opts.inline)
    return checked.ok
      ? {ok: true, config: checked.config, root, file: undefined}
      : {ok: false, error: checked.error, root, file: undefined}
  }

  const file = opts.configFile
    ? path.resolve(opts.cwd, opts.configFile)
    : findConfigFile(opts.cwd)
  if (!file || !fs.existsSync(file)) {
    return {
      ok: false,
      error: `No ${DEV_SERVER_CONFIG_FILE} found${
        opts.configFile ? ` at ${opts.configFile}` : ` in ${opts.cwd} or above`
      }.`,
      root: path.resolve(opts.root ?? opts.cwd),
      file,
    }
  }

  const root = path.resolve(opts.root ?? path.dirname(file))
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    return {
      ok: false,
      error: `Couldn't parse ${file}: ${(e as Error).message}`,
      root,
      file,
    }
  }
  const checked = validateConfig(parsed)
  return checked.ok
    ? {ok: true, config: checked.config, root, file}
    : {ok: false, error: `${file}: ${checked.error}`, root, file}
}

/**
 * Resolves a project's state file, refusing anything that would land outside
 * `root` (for example `../../etc/passwd.json`).
 */
export function resolveStateFile(
  root: string,
  relativePath: string,
): string | undefined {
  const resolved = path.resolve(root, relativePath)
  const rel = path.relative(root, resolved)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return undefined
  if (!resolved.endsWith('.json')) return undefined
  return resolved
}
