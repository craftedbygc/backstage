import fs from 'fs'
import path from 'path'
import {
  DEV_SERVER_CONFIG_FILE,
  DEV_SERVER_PROJECT_SETTINGS,
  EASE_PRESET_NAME_MAX,
  isValidEase,
  isValidEasePresetName,
  isValidProjectSetting,
  readStudioTheme,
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
    if (key === 'easePresets') {
      const read = readEasePresets(v)
      if (Object.keys(read.presets).length > 0) settings[key] = read.presets
      problems.push(...read.problems)
    } else if (key === 'theme') {
      const read = readStudioTheme(v)
      if (Object.keys(read.theme).length > 0) settings[key] = read.theme
      problems.push(...read.problems.map((p) => `settings.${p}`))
    } else if (isValidProjectSetting(key, v)) settings[key] = v
    else problems.push(settingProblem(key))
  }
  return {
    settings: settings as DevServerProjectSettings,
    ...(problems.length > 0 ? {error: problems.join(' ')} : {}),
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** What's wrong with one preset, if anything. `null` is a delete in a request. */
function easePresetProblem(
  name: string,
  ease: unknown,
  allowNull = false,
): string | undefined {
  if (!isValidEasePresetName(name)) {
    return `settings.easePresets["${name}"] has a bad name: use 1 to ${EASE_PRESET_NAME_MAX} characters, with no line breaks or spaces at the ends.`
  }
  if (!(allowNull && ease === null) && !isValidEase(ease)) {
    return `settings.easePresets["${name}"] must be [x1, y1, x2, y2] with x1 and x2 from 0 to 1, {"type": "spring", "bounce": 0 to 0.95} or {"type": "bounce", "count": 1 to 8, "height": above 0 and up to 0.95}.`
  }
  return undefined
}

/** The valid presets of an `easePresets` block; each bad one is reported. */
function readEasePresets(value: unknown): {
  presets: Record<string, unknown>
  problems: string[]
} {
  if (!isPlainObject(value)) {
    return {
      presets: {},
      problems: ['settings.easePresets must be an object of named eases.'],
    }
  }
  const presets: Record<string, unknown> = {}
  const problems: string[] = []
  for (const [name, ease] of Object.entries(value)) {
    const problem = easePresetProblem(name, ease)
    if (problem) problems.push(problem)
    else presets[name] = ease
  }
  return {presets, problems}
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
    if (!known) return settingProblem(key)
    if (key === 'easePresets') {
      if (value === null) continue
      if (!isPlainObject(value)) {
        return 'settings.easePresets must be an object of named eases, or null.'
      }
      for (const [name, ease] of Object.entries(value)) {
        const problem = easePresetProblem(name, ease, true)
        if (problem) return problem
      }
    } else if (key === 'theme' && value !== null) {
      const [problem] = readStudioTheme(value).problems
      if (problem) return `settings.${problem}`
    } else if (value !== null && !isValidProjectSetting(key, value)) {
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
    if (key === 'easePresets' && value !== null) {
      const presets = isPlainObject(settings.easePresets)
        ? {...settings.easePresets}
        : {}
      for (const [name, ease] of Object.entries(
        value as Record<string, unknown>,
      )) {
        if (ease === null) delete presets[name]
        else presets[name] = ease
      }
      if (Object.keys(presets).length > 0) settings.easePresets = presets
      else delete settings.easePresets
    } else if (value === null) delete settings[key]
    else settings[key] = value
  }
  if (Object.keys(settings).length > 0) config.settings = settings
  else delete config.settings

  const indent = /^\s*\{\r?\n([ \t]+)/.exec(text)?.[1] ?? '  '
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const trailing = /\n\s*$/.test(text) ? '\n' : ''
  return (printConfig(config, indent) + trailing).replace(/\n/g, eol)
}

/** `JSON.stringify` on one line, with a space after commas and colons. */
function printInline(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(printInline).join(', ')}]`
  if (isPlainObject(value)) {
    return `{${Object.entries(value)
      .map(([k, v]) => `${JSON.stringify(k)}: ${printInline(v)}`)
      .join(', ')}}`
  }
  return JSON.stringify(value)
}

/**
 * Prints like `JSON.stringify(value, null, indent)`, except each ease preset
 * takes one line (a bezier would otherwise take six).
 */
function printConfig(value: unknown, indent: string): string {
  const unit = indent.slice(0, 10) // JSON.stringify caps indents at 10
  const print = (v: unknown, path: string[]): string => {
    if (
      path.length === 3 &&
      path[0] === 'settings' &&
      path[1] === 'easePresets'
    ) {
      return printInline(v)
    }
    const isArray = Array.isArray(v)
    if (!isArray && !isPlainObject(v)) return JSON.stringify(v)
    const items = isArray
      ? v.map((item, i) => print(item, [...path, String(i)]))
      : Object.entries(v).map(
          ([k, item]) => `${JSON.stringify(k)}: ${print(item, [...path, k])}`,
        )
    const [open, close] = isArray ? ['[', ']'] : ['{', '}']
    if (items.length === 0) return open + close
    const pad = unit.repeat(path.length)
    const inner = items.map((item) => `${pad}${unit}${item}`).join(',\n')
    return `${open}\n${inner}\n${pad}${close}`
  }
  return print(value, [])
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
