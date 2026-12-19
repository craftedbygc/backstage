import fs from 'fs'
import path from 'path'
import {
  DEV_SERVER_API_VERSION,
  DEV_SERVER_BASE_PATH,
  DEV_SERVER_EXPECT_REVISION_HEADER,
  DEV_SERVER_REQUEST_HEADER,
  DEV_SERVER_TOKEN_HEADER,
} from './protocol'
import type {
  DevServerError,
  DevServerHealth,
  DevServerOpenRequest,
  DevServerOpenResult,
  DevServerWriteResult,
} from './protocol'
import type {DevServerConfig} from './config'
import {loadConfig, resolveStateFile} from './config'
import {DEFAULT_BACKUP_COUNT, backupBeforeWrite} from './backups'
import {locateJsonPath} from './jsonLocate'
import {createEditorLauncher} from './openInEditor'
import type {LaunchEditor} from './openInEditor'

export interface DevStateHandlerOptions {
  /**
   * Use this config instead of reading `backstage.config.json`. Paths are then
   * relative to `root`.
   */
  config?: DevServerConfig
  /** Path to the config file. Default: nearest `backstage.config.json` above `cwd`. */
  configFile?: string
  /** Folder state file paths are relative to. Default: the config file's folder. */
  root?: string
  /** Where to start looking for the config file. Default: `process.cwd()`. */
  cwd?: string
  /** Default: `/__backstage`. */
  basePath?: string
  /**
   * Extra origins allowed to call the server. Origins on `localhost`,
   * `127.0.0.1` and `[::1]` (any port) are always allowed.
   */
  allowedOrigins?: string[]
  /**
   * Extra `Host` header values to accept, e.g. a LAN address. `localhost`,
   * `127.0.0.1`, `[::1]` and `*.localhost` are always accepted.
   */
  allowedHosts?: string[]
  /** When set, every request must send it in `x-backstage-token`. */
  token?: string
  /** Largest state file accepted, in bytes. Default: 32 MiB. */
  maxBodyBytes?: number
  /** Called after a state file is written, with its absolute path. */
  onWrite?: (absolutePath: string, projectId: string) => void
  /**
   * Earlier copies of each state file to keep in `.backstage/backups/`, next
   * to the config file, whenever a write replaces it. `0` turns backups off.
   * Default: 10.
   */
  backups?: number
  /**
   * Editor command for "Open in editor", e.g. `code` or `webstorm`. Default:
   * `BACKSTAGE_EDITOR`, `LAUNCH_EDITOR`, `VISUAL` or `EDITOR`, else the editor
   * whose terminal runs the server, else the first known one on PATH.
   */
  editor?: string
  /** Replaces how editors are started; `false` turns "Open in editor" off. */
  launchEditor?: LaunchEditor | false
}

/** A web-standard handler: works anywhere `Request`/`Response` exist (Node 18+). */
export type DevStateHandler = (request: Request) => Promise<Response>

export const DEFAULT_MAX_BODY_BYTES = 32 * 1024 * 1024

const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

function isLoopbackHostname(hostname: string): boolean {
  const h = hostname.toLowerCase()
  return LOOPBACK_HOSTNAMES.has(h) || h.endsWith('.localhost')
}

/** `Host` header without its port, keeping IPv6 brackets. */
function hostnameOfHostHeader(host: string): string {
  if (host.startsWith('[')) {
    const end = host.indexOf(']')
    return end === -1 ? host : host.slice(0, end + 1)
  }
  return host.split(':')[0]
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

type OnDiskStateLike = {
  sheetsById: Record<string, unknown>
  revisionHistory: string[]
  definitionVersion: string
}

function isOnDiskState(value: unknown): value is OnDiskStateLike {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v = value as Partial<OnDiskStateLike>
  return (
    !!v.sheetsById &&
    typeof v.sheetsById === 'object' &&
    !Array.isArray(v.sheetsById) &&
    Array.isArray(v.revisionHistory) &&
    v.revisionHistory.every((r) => typeof r === 'string') &&
    typeof v.definitionVersion === 'string'
  )
}

function readHeadRevision(file: string): string | undefined {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    const head = parsed?.revisionHistory?.[0]
    return typeof head === 'string' ? head : undefined
  } catch {
    return undefined
  }
}

/**
 * Head revisions by file, re-read only when the file's size or modified time
 * changes, so Studio can poll `/health` without the server parsing large state
 * files every time.
 */
const revisionCache = new Map<
  string,
  {mtimeMs: number; size: number; revision: string | null}
>()

function headRevisionOnDisk(file: string): string | null {
  let stat: fs.Stats
  try {
    stat = fs.statSync(file)
  } catch {
    revisionCache.delete(file)
    return null
  }
  const cached = revisionCache.get(file)
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.revision
  }
  const revision = readHeadRevision(file) ?? null
  revisionCache.set(file, {mtimeMs: stat.mtimeMs, size: stat.size, revision})
  return revision
}

/** Writes via a temp file and a rename, so a reader never sees half a file. */
function writeFileAtomic(file: string, contents: string) {
  fs.mkdirSync(path.dirname(file), {recursive: true})
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, contents, 'utf8')
  try {
    fs.renameSync(tmp, file)
  } catch (e) {
    fs.rmSync(tmp, {force: true})
    throw e
  }
}

/**
 * Creates the dev server's request handler. Mount it at `basePath` on any
 * server; `toNodeMiddleware` adapts it to Connect/Express/Vite.
 *
 * Routes, relative to `basePath`:
 * - `GET /health`: which projects are configured
 * - `GET /state/:projectId`: the state file as it is on disk
 * - `PUT /state/:projectId`: replace the state file
 * - `POST /open/:projectId`: open the state file in the developer's editor
 */
export function createDevStateHandler(
  options: DevStateHandlerOptions = {},
): DevStateHandler {
  const basePath = (options.basePath ?? DEV_SERVER_BASE_PATH).replace(/\/$/, '')
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
  const extraOrigins = new Set(
    (options.allowedOrigins ?? []).map((o) => o.replace(/\/$/, '')),
  )
  const extraHosts = new Set(
    (options.allowedHosts ?? []).map((h) => h.toLowerCase()),
  )
  const launchEditor =
    options.launchEditor === false
      ? undefined
      : options.launchEditor ?? createEditorLauncher(options.editor)

  const isAllowedOrigin = (origin: string): boolean => {
    if (extraOrigins.has(origin)) return true
    try {
      const url = new URL(origin)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
      return (
        isLoopbackHostname(url.hostname) ||
        extraHosts.has(url.hostname.toLowerCase())
      )
    } catch {
      return false
    }
  }

  const isAllowedHost = (host: string | null): boolean => {
    if (!host) return false
    const hostname = hostnameOfHostHeader(host).toLowerCase()
    return isLoopbackHostname(hostname) || extraHosts.has(hostname)
  }

  return async (request) => {
    const origin = request.headers.get('origin')
    const originAllowed = origin !== null && isAllowedOrigin(origin)

    const corsHeaders = (): Record<string, string> => {
      if (!origin || !originAllowed) return {}
      return {
        'access-control-allow-origin': origin,
        vary: 'Origin',
      }
    }

    const json = (status: number, body: unknown): Response =>
      new Response(JSON.stringify(body), {
        status,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          ...corsHeaders(),
        },
      })

    const fail = (
      status: number,
      error: DevServerError['error'],
      message: string,
      extra: Partial<DevServerError> = {},
    ) => json(status, {ok: false, error, message, ...extra} as DevServerError)

    const url = new URL(request.url)
    if (url.pathname !== basePath && !url.pathname.startsWith(basePath + '/')) {
      return fail(404, 'not-found', 'Not a Backstage dev server route.')
    }
    const route = url.pathname.slice(basePath.length) || '/'

    // DNS rebinding: a hostile domain that resolves to 127.0.0.1 still sends
    // its own name in Host.
    if (!isAllowedHost(request.headers.get('host'))) {
      return fail(
        403,
        'forbidden',
        'Host not allowed. Add it to allowedHosts if you reach the dev server by another name.',
      )
    }

    if (origin !== null && !originAllowed) {
      return fail(
        403,
        'forbidden',
        `Origin ${origin} is not allowed. Add it to allowedOrigins.`,
      )
    }

    if (request.method === 'OPTIONS') {
      const headers: Record<string, string> = {
        ...corsHeaders(),
        'access-control-allow-methods': 'GET, PUT, POST, OPTIONS',
        'access-control-allow-headers': [
          'content-type',
          DEV_SERVER_REQUEST_HEADER,
          DEV_SERVER_TOKEN_HEADER,
          DEV_SERVER_EXPECT_REVISION_HEADER,
        ].join(', '),
        'access-control-max-age': '600',
      }
      // Chrome's Private Network Access preflight for public → local requests.
      if (request.headers.get('access-control-request-private-network')) {
        headers['access-control-allow-private-network'] = 'true'
      }
      return new Response(null, {status: 204, headers})
    }

    if (request.headers.get(DEV_SERVER_REQUEST_HEADER) !== '1') {
      return fail(
        400,
        'bad-request',
        `Missing the ${DEV_SERVER_REQUEST_HEADER}: 1 header.`,
      )
    }

    if (options.token !== undefined) {
      const sent = request.headers.get(DEV_SERVER_TOKEN_HEADER) ?? ''
      if (!safeEqual(sent, options.token)) {
        return fail(403, 'forbidden', 'Missing or wrong dev server token.')
      }
    }

    const loaded = loadConfig({
      inline: options.config,
      configFile: options.configFile,
      root: options.root,
      cwd: options.cwd ?? process.cwd(),
    })

    if (route === '/health' && request.method === 'GET') {
      const revisions: Record<string, string | null> = {}
      if (loaded.ok) {
        for (const [id, rel] of Object.entries(loaded.config.projects)) {
          const file = resolveStateFile(loaded.root, rel)
          revisions[id] = file ? headRevisionOnDisk(file) : null
        }
      }
      const body: DevServerHealth = {
        ok: true,
        name: 'backstage-dev-server',
        apiVersion: DEV_SERVER_API_VERSION,
        projects: loaded.ok ? Object.keys(loaded.config.projects) : [],
        ...(loaded.ok ? {revisions} : {configError: loaded.error}),
      }
      return json(200, body)
    }

    const stateMatch = /^\/(state|open)\/([^/]+)$/.exec(route)
    if (!stateMatch) {
      return fail(404, 'not-found', `No route ${request.method} ${route}.`)
    }

    if (!loaded.ok) return fail(500, 'config', loaded.error)

    let projectId: string
    try {
      projectId = decodeURIComponent(stateMatch[2])
    } catch {
      return fail(400, 'bad-request', 'Malformed project id.')
    }
    const relativePath = Object.prototype.hasOwnProperty.call(
      loaded.config.projects,
      projectId,
    )
      ? loaded.config.projects[projectId]
      : undefined
    if (relativePath === undefined) {
      return fail(
        404,
        'unknown-project',
        `Project "${projectId}" isn't in the dev server config.`,
      )
    }
    const file = resolveStateFile(loaded.root, relativePath)
    if (!file) {
      return fail(
        500,
        'config',
        `The path for "${projectId}" must be a .json file inside ${loaded.root}.`,
      )
    }
    const displayPath = path
      .relative(loaded.root, file)
      .split(path.sep)
      .join('/')

    if (stateMatch[1] === 'open') {
      if (request.method !== 'POST') {
        return fail(
          405,
          'bad-request',
          `${request.method} isn't supported here.`,
        )
      }
      if (!launchEditor) {
        return fail(404, 'not-found', 'Opening files is turned off.')
      }
      if (!fs.existsSync(file)) {
        return fail(404, 'not-found', `${displayPath} doesn't exist yet.`)
      }
      let target: DevServerOpenRequest = {}
      const raw = await request.text()
      if (raw.length > 4096) {
        return fail(413, 'too-large', 'The request is too large.')
      }
      if (raw.trim()) {
        try {
          target = JSON.parse(raw)
        } catch {
          return fail(400, 'bad-request', 'The body must be JSON.')
        }
      }
      let position = {line: 1, column: 1}
      if (typeof target.sheetId === 'string') {
        const text = fs.readFileSync(file, 'utf8')
        const sheet = ['sheetsById', target.sheetId]
        const key = typeof target.objectKey === 'string' ? target.objectKey : ''
        const candidates = key
          ? [
              [...sheet, 'staticOverrides', 'byObject', key],
              [...sheet, 'sequence', 'tracksByObject', key],
            ]
          : []
        const found =
          candidates
            .map((p) => {
              const at = locateJsonPath(text, p)
              return at && at.depth === p.length ? at : undefined
            })
            .find(Boolean) ?? locateJsonPath(text, sheet)
        if (found) position = {line: found.line, column: found.column}
      }
      const launched = launchEditor(file, position.line, position.column)
      if (!launched.ok) return fail(500, 'no-editor', launched.message)
      const body: DevServerOpenResult = {
        ok: true,
        path: displayPath,
        line: position.line,
        editor: launched.editor,
      }
      return json(200, body)
    }

    if (request.method === 'GET') {
      if (!fs.existsSync(file)) {
        return fail(404, 'not-found', `${displayPath} doesn't exist yet.`)
      }
      try {
        return new Response(fs.readFileSync(file, 'utf8'), {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            ...corsHeaders(),
          },
        })
      } catch (e) {
        return fail(500, 'write-failed', (e as Error).message)
      }
    }

    if (request.method !== 'PUT') {
      return fail(405, 'bad-request', `${request.method} isn't supported here.`)
    }

    const declaredLength = Number(request.headers.get('content-length') ?? 0)
    if (declaredLength > maxBodyBytes) {
      return fail(
        413,
        'too-large',
        `State is larger than ${maxBodyBytes} bytes.`,
      )
    }
    const text = await request.text()
    if (Buffer.byteLength(text, 'utf8') > maxBodyBytes) {
      return fail(
        413,
        'too-large',
        `State is larger than ${maxBodyBytes} bytes.`,
      )
    }

    let state: unknown
    try {
      state = JSON.parse(text)
    } catch {
      return fail(400, 'bad-request', 'The body must be JSON.')
    }
    if (!isOnDiskState(state)) {
      return fail(
        400,
        'bad-request',
        'The body must be a Backstage project state (sheetsById, revisionHistory, definitionVersion).',
      )
    }

    const expected = request.headers.get(DEV_SERVER_EXPECT_REVISION_HEADER)
    if (expected !== null && fs.existsSync(file)) {
      const onDisk = readHeadRevision(file)
      if (onDisk !== expected) {
        return fail(
          409,
          'changed-on-disk',
          `${displayPath} changed on disk since it was loaded.`,
          {revision: onDisk},
        )
      }
    }

    const contents = JSON.stringify(state, null, 2) + '\n'
    try {
      backupBeforeWrite({
        root: loaded.root,
        projectId,
        file,
        nextContents: contents,
        keep: options.backups ?? DEFAULT_BACKUP_COUNT,
      })
    } catch (e) {
      // A failed backup shouldn't stop Studio saving; git still has history.
      console.warn(
        `Backstage dev server: couldn't back up ${displayPath} before writing it: ${
          (e as Error).message
        }`,
      )
    }
    try {
      writeFileAtomic(file, contents)
    } catch (e) {
      return fail(500, 'write-failed', (e as Error).message)
    }
    options.onWrite?.(file, projectId)

    const body: DevServerWriteResult = {
      ok: true,
      projectId,
      path: displayPath,
      bytes: Buffer.byteLength(contents, 'utf8'),
      revision: state.revisionHistory[0],
    }
    return json(200, body)
  }
}
