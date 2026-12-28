/**
 * Wire protocol of the dev server. Studio has its own copy in
 * `backstage/shared/src/devServerProtocol.ts` (this package can't import the
 * private shared package at runtime); `protocol.test.ts` keeps them equal.
 *
 * Wire protocol shared by `@unseenco/backstage/dev-server` and Studio.
 *
 * The dev server is a local process (standalone, or mounted in the app's own
 * dev server) that writes a project's state file when Studio asks it to.
 */

/** Path the dev server is mounted at, on its own port or on the app's origin. */
export const DEV_SERVER_BASE_PATH = '/__backstage'

/** Port `backstage dev` listens on when run standalone. */
export const DEV_SERVER_DEFAULT_PORT = 4718

/** Bumped when the routes or payloads change incompatibly. */
export const DEV_SERVER_API_VERSION = 1

/**
 * Every request except a CORS preflight must carry this header (value `1`).
 * A custom header forces browsers to preflight cross-origin requests, so a
 * random website can't write files through the dev server.
 */
export const DEV_SERVER_REQUEST_HEADER = 'x-backstage-dev'

/** Optional shared secret, when the dev server is started with a token. */
export const DEV_SERVER_TOKEN_HEADER = 'x-backstage-token'

/**
 * Sent with a write: the revision Studio believes is on disk. The dev server
 * answers 409 if the file's latest revision is different (it changed on disk
 * since the page loaded it). Leave it out to overwrite regardless.
 */
export const DEV_SERVER_EXPECT_REVISION_HEADER = 'x-backstage-expect-revision'

/** Config file the dev server reads, looked up from the working directory upwards. */
export const DEV_SERVER_CONFIG_FILE = 'backstage.config.json'

export type DevServerHealth = {
  ok: true
  name: 'backstage-dev-server'
  apiVersion: number
  /** Project ids that have a state file configured. */
  projects: string[]
  /** Set when the config file is missing or invalid. */
  configError?: string
  /**
   * Each configured project's latest revision on disk (`null` when the file
   * doesn't exist or can't be read). Studio polls this to notice files that
   * change outside it, such as after a git pull.
   */
  revisions?: Record<string, string | null>
  /** Set when the server relays Claude's MCP calls to Studio tabs. */
  bridge?: boolean
  /** Set when the server keeps local versions, under `/versions`. */
  versions?: boolean
  /** Each configured project's state file, relative to the config file's folder. */
  files?: Record<string, string>
  /** The config's `settings` block. Missing from servers without settings. */
  settings?: DevServerProjectSettings
  /** False when there is no config file to save settings in. */
  settingsWritable?: boolean
  /** Says which entries of the `settings` block were ignored, and why. */
  settingsError?: string
}

/** A page size in CSS px. */
export type PageSize = {width: number; height: number}

/** Sizes to preview the page at, by the name Studio shows. */
export type PreviewSizes = Record<string, PageSize>

/** Studio settings a project keeps in its config file, for everyone on it. */
export type DevServerProjectSettings = {
  /** Studio's accent colour, `#rgb` or `#rrggbb`. */
  accentHex?: string
  /** Outline folders start collapsed. */
  collapseOutlineFolders?: boolean
  /** Decimal places for numbers in projects that don't set their own. */
  numberPrecision?: number
  /** Sizes to preview the page at, on top of Studio's Phone and Tablet. */
  previewSizes?: PreviewSizes
  /** Custom eases in Studio's ease selector, by name. */
  easePresets?: Record<string, DevServerEase>
}

/**
 * An ease a project keeps: a cubic bezier as `[x1, y1, x2, y2]`, a spring
 * (`bounce` 0 to 0.95) or a bounce (`count` bounces, each `height` of the last).
 */
export type DevServerEase =
  | [x1: number, y1: number, x2: number, y2: number]
  | {type: 'spring'; bounce: number}
  | {type: 'bounce'; count: number; height: number}

/** Longest name an ease preset can have. */
export const EASE_PRESET_NAME_MAX = 40

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

const hasOnlyKeys = (o: object, keys: string[]) =>
  Object.keys(o).every((k) => keys.includes(k))

/** Whether `value` is a bezier, spring or bounce ease with in-range numbers. */
export function isValidEase(value: unknown): value is DevServerEase {
  if (Array.isArray(value)) {
    return (
      value.length === 4 &&
      value.every(isFiniteNumber) &&
      value[0] >= 0 &&
      value[0] <= 1 &&
      value[2] >= 0 &&
      value[2] <= 1
    )
  }
  if (!value || typeof value !== 'object') return false
  const o = value as Record<string, unknown>
  if (o.type === 'spring') {
    return (
      hasOnlyKeys(o, ['type', 'bounce']) &&
      isFiniteNumber(o.bounce) &&
      o.bounce >= 0 &&
      o.bounce <= 0.95
    )
  }
  if (o.type === 'bounce') {
    return (
      hasOnlyKeys(o, ['type', 'count', 'height']) &&
      isFiniteNumber(o.count) &&
      Number.isInteger(o.count) &&
      o.count >= 1 &&
      o.count <= 8 &&
      isFiniteNumber(o.height) &&
      o.height > 0 &&
      o.height <= 0.95
    )
  }
  return false
}

/** Whether `name` can name an ease preset. */
export function isValidEasePresetName(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name === name.trim() &&
    name.length <= EASE_PRESET_NAME_MAX &&
    !/[\r\n]/.test(name) &&
    name !== '__proto__'
  )
}

/** Whether `value` maps valid preset names to valid eases. */
function isValidEasePresets(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value).every(
    ([name, ease]) => isValidEasePresetName(name) && isValidEase(ease),
  )
}

export type DevServerProjectSettingKey = keyof DevServerProjectSettings

/** What each project setting accepts. Both sides check values against it. */
export const DEV_SERVER_PROJECT_SETTINGS = {
  accentHex: {
    pattern: /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/,
    expected: 'a hex colour such as #617a8d',
  },
  collapseOutlineFolders: {expected: 'true or false'},
  numberPrecision: {min: 0, max: 10, expected: 'a whole number from 0 to 10'},
  previewSizes: {
    min: 200,
    max: 4000,
    maxNameLength: 40,
    maxCount: 30,
    expected:
      'up to 30 sizes by name, such as {"Phone": {"width": 390, "height": 844}}, with whole numbers from 200 to 4000',
  },
  easePresets: {
    expected: `an object of named eases (names up to ${EASE_PRESET_NAME_MAX} characters): [x1, y1, x2, y2] with x1 and x2 from 0 to 1, {"type": "spring", "bounce": 0 to 0.95} or {"type": "bounce", "count": 1 to 8, "height": above 0 and up to 0.95}`,
  },
} as const

/** Whether `value` can be the width or height of a preview. */
export function isValidPreviewSide(value: unknown): value is number {
  const {min, max} = DEV_SERVER_PROJECT_SETTINGS.previewSizes
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  )
}

export function isValidPreviewSizes(value: unknown): value is PreviewSizes {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const {maxNameLength, maxCount} = DEV_SERVER_PROJECT_SETTINGS.previewSizes
  const entries: [string, unknown][] = Object.entries(value)
  return (
    entries.length <= maxCount &&
    entries.every(([name, size]) => {
      const {width, height} = (size ?? {}) as Partial<PageSize>
      return (
        name.trim() !== '' &&
        name.length <= maxNameLength &&
        isValidPreviewSide(width) &&
        isValidPreviewSide(height)
      )
    })
  )
}

/** Whether `key` is a project setting and `value` is valid for it. */
export function isValidProjectSetting(key: string, value: unknown): boolean {
  switch (key) {
    case 'accentHex':
      return (
        typeof value === 'string' &&
        DEV_SERVER_PROJECT_SETTINGS.accentHex.pattern.test(value)
      )
    case 'collapseOutlineFolders':
      return typeof value === 'boolean'
    case 'numberPrecision':
      return (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= DEV_SERVER_PROJECT_SETTINGS.numberPrecision.min &&
        value <= DEV_SERVER_PROJECT_SETTINGS.numberPrecision.max
      )
    case 'previewSizes':
      return isValidPreviewSizes(value)
    case 'easePresets':
      return isValidEasePresets(value)
    default:
      return false
  }
}

/**
 * Body of `PUT /settings`: the settings to change. `null` takes one out of the
 * config file; settings left out stay as they are. `easePresets` is merged by
 * name: a preset set to `null` is deleted, and `null` for the whole deletes all.
 */
export type DevServerSettingsRequest = {
  [K in Exclude<DevServerProjectSettingKey, 'easePresets'>]?:
    DevServerProjectSettings[K] | null
} & {
  easePresets?: Record<string, DevServerEase | null> | null
}

export type DevServerSettingsResult = {
  ok: true
  /** The whole `settings` block as it now is in the file. */
  settings: DevServerProjectSettings
}

export type DevServerWriteResult = {
  ok: true
  projectId: string
  /** Path of the written file, relative to the config file's folder. */
  path: string
  bytes: number
  revision: string | undefined
}

/**
 * Body of `POST /open/:projectId`, which opens the project's state file in the
 * developer's editor. With an object, the editor jumps to that object's entry
 * (its static overrides, else its tracks, else its sheet).
 */
export type DevServerOpenRequest = {
  sheetId?: string
  objectKey?: string
}

export type DevServerOpenResult = {
  ok: true
  /** Path of the opened file, relative to the config file's folder. */
  path: string
  /** 1-based line the editor was sent to. */
  line: number
  /** Command name of the editor that was started, e.g. `code`. */
  editor: string
}

export type DevServerError = {
  ok: false
  error:
    | 'bad-request'
    | 'forbidden'
    | 'not-found'
    | 'unknown-project'
    | 'changed-on-disk'
    | 'too-large'
    | 'config'
    | 'write-failed'
    | 'no-editor'
  message: string
  /** For `forbidden`: which check refused a Studio request. */
  refused?: 'host' | 'origin' | 'token'
  /** For `changed-on-disk`: the latest revision in the file. */
  revision?: string
}

// --- Claude over MCP (AI support, local proof of concept) -----------------
//
// `POST /mcp` is the MCP endpoint (streamable HTTP, JSON responses only). It
// runs no tools itself: each call is relayed to an open Studio tab, which
// long-polls `POST /bridge/poll`, runs the call on its action layer and
// answers with `POST /bridge/result`.

/** Longest a bridge poll is held open before it returns with no calls. */
export const DEV_SERVER_BRIDGE_POLL_MS = 25_000

/** A tool call relayed to a Studio tab. */
export type BridgeCall = {
  id: string
  name: string
  args: unknown
}

/** What a Studio tab tells the dev server about itself on every poll. */
export type BridgeSessionInfo = {
  pageUrl: string
  title: string
  projects: string[]
  /** When the tab last had focus (ms since epoch), 0 if never. */
  focusedAt: number
}

export type BridgePollRequest = {
  sessionId: string
  info: BridgeSessionInfo
}

export type BridgePollResponse = {
  ok: true
  calls: BridgeCall[]
  /** The MCP client that last called the dev server, if any. */
  mcpClient?: {name: string; lastSeenAt: number}
}

export type BridgeToolResult =
  | {ok: true; result: unknown}
  | {
      ok: false
      error: {code: string; message: string; path?: string; hint?: string}
    }

export type BridgeResultRequest = {
  sessionId: string
  callId: string
  result: BridgeToolResult
}

/** Sent when the tab gains focus or closes. */
export type BridgeEventRequest = {
  sessionId: string
  event: 'focus' | 'bye'
}
