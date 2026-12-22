import fs from 'fs'
import path from 'path'
import {
  DEV_SERVER_CONFIG_FILE,
  DEV_SERVER_PROJECT_SETTINGS,
  isValidProjectSetting,
} from './protocol'
import type {
  DevServerProjectSettings,
  DevServerProjectSettingKey,
  DevServerSettingsRequest,
} from './protocol'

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
  /** Studio settings for everyone on the project; Studio's Settings pane edits them. */
  settings?: DevServerProjectSettings
}

export type LoadedConfig =
  | {
      ok: true
      config: DevServerConfig
      root: string
      file: string | undefined
      /** Which `settings` entries were ignored, and why. */
      settingsError?: string
    }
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

/**
 * The valid entries of a `settings` block. Bad ones are left out and reported,
 * so a typo there never stops Studio saving state files.
 */
function readSettings(value: unknown): {
  settings: DevServerProjectSettings
  error?: string
} {
  if (value === undefined) return {settings: {}}
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {settings: {}, error: '"settings" must be an object.'}
  }
  const settings: Record<string, unknown> = {}
  const problems: string[] = []
  for (const [key, v] of Object.entries(value)) {
    if (isValidProjectSetting(key, v)) settings[key] = v
    else problems.push(settingProblem(key))
  }
  return {
    settings: settings as DevServerProjectSettings,
    ...(problems.length > 0 ? {error: problems.join(' ')} : {}),
  }
}

function settingProblem(key: string): string {
  const known = Object.prototype.hasOwnProperty.call(
    DEV_SERVER_PROJECT_SETTINGS,
    key,
  )
  return known
    ? `settings.${key} must be ${
        DEV_SERVER_PROJECT_SETTINGS[key as DevServerProjectSettingKey].expected
      }.`
    : `settings.${key} isn't a setting.`
}

/** Checks the body of `PUT /settings`; returns what's wrong with it, if anything. */
export function settingsRequestProblem(body: unknown): string | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'The body must be a JSON object of settings.'
  }
  const entries: [string, unknown][] = Object.entries(body)
  if (entries.length === 0) return 'No settings to change.'
  for (const [key, value] of entries) {
    const known = Object.prototype.hasOwnProperty.call(
      DEV_SERVER_PROJECT_SETTINGS,
      key,
    )
    if (!known || (value !== null && !isValidProjectSetting(key, value))) {
      return settingProblem(key)
    }
  }
  return undefined
}

/**
 * The config file's text with `patch` applied to its `settings` block. The
 * rest of the file keeps its content, key order and indentation. `patch` must
 * have passed `settingsRequestProblem`.
 */
export function patchConfigSettings(
  text: string,
  patch: DevServerSettingsRequest,
): string {
  const config = JSON.parse(text) as Record<string, unknown>
  const current = config.settings
  const settings: Record<string, unknown> =
    current && typeof current === 'object' && !Array.isArray(current)
      ? {...current}
      : {}
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (value === null) delete settings[key]
    else settings[key] = value
  }
  if (Object.keys(settings).length > 0) config.settings = settings
  else delete config.settings

  const indent = /^\s*\{\r?\n([ \t]+)/.exec(text)?.[1] ?? '  '
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const trailing = /\n\s*$/.test(text) ? '\n' : ''
  return (JSON.stringify(config, null, indent) + trailing).replace(/\n/g, eol)
}

export function validateConfig(
  value: unknown,
):
  | {ok: true; config: DevServerConfig; settingsError?: string}
  | {ok: false; error: string} {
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
  const {settings, error} = readSettings(
    (value as {settings?: unknown}).settings,
  )
  return {
    ok: true,
    config: {projects: projects as Record<string, string>, settings},
    ...(error ? {settingsError: error} : {}),
  }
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
      ? {...checked, root, file: undefined}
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
    ? {...checked, root, file}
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
