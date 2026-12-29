import {Atom} from '@unseenco/backstage/dataverse'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  DEV_SERVER_API_VERSION,
  DEV_SERVER_BASE_PATH,
  DEV_SERVER_DEFAULT_PORT,
  DEV_SERVER_EXPECT_REVISION_HEADER,
  DEV_SERVER_REQUEST_HEADER,
  DEV_SERVER_TOKEN_HEADER,
} from '@unseenco/backstage-shared/devServerProtocol'
import type {
  DevServerError,
  DevServerHealth,
  DevServerOpenRequest,
  DevServerOpenResult,
  DevServerProjectSettings,
  DevServerSettingsRequest,
  DevServerSettingsResult,
  DevServerWriteResult,
} from '@unseenco/backstage-shared/devServerProtocol'

/**
 * `studio.initialize({devServer})`:
 * - omitted: look for a dev server only when the page is on localhost
 * - `true`: always look for one
 * - `false`: never (Publish downloads the state file on local pages)
 * - `{url, token}`: use this dev server (url includes `/__backstage`)
 */
type DevServerOption = boolean | {url?: string; token?: string}

let option: DevServerOption | undefined

export function setDevServerOption(value: DevServerOption | undefined) {
  option = value
  lastCheckAt = 0
  if (started) void checkDevServer()
}

export type DevServerStatus =
  | {state: 'disabled'}
  | {state: 'checking'}
  | {state: 'absent'}
  | {
      state: 'connected'
      url: string
      projects: string[]
      configError?: string
      /** Each project's latest revision on disk; `null` when it has no file. */
      revisions: Record<string, string | null>
      /** The server relays Claude's MCP calls to Studio tabs. */
      bridge: boolean
      /** Each project's state file, relative to the config file's folder. */
      files?: Record<string, string>
      /** The config file's settings; missing when the server predates them. */
      settings?: DevServerProjectSettings
      /** Whether the server can save settings (it has a config file). */
      settingsWritable?: boolean
      /** Entries of the settings block the server ignored, and why. */
      settingsError?: string
    }

export const devServerStatus = new Atom<DevServerStatus>({state: 'disabled'})

/**
 * The dev server that keeps versions on this computer. It stays set when that
 * server stops answering, so the Versions pane says so rather than vanish.
 */
export const localVersionsUrl = new Atom<string | undefined>(undefined)

/**
 * Whether the Publish button exists: with a connected dev server (it writes
 * the state file), or on a local page without one (it downloads the file).
 * Never on a hosted page such as staging or production.
 */
export function canPublish(
  status: DevServerStatus,
  localPage: boolean = isLocalPage(),
): boolean {
  return status.state === 'connected' || localPage
}

/** A page on an address the dev server always accepts. */
function isLoopbackPage(): boolean {
  if (typeof location === 'undefined') return false
  const h = location.hostname.toLowerCase()
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '[::1]' ||
    h === '::1' ||
    h.endsWith('.localhost')
  )
}

/**
 * A page served for development. A `*.local` name can belong to another machine,
 * so the dev server refuses it until it is allowed.
 */
export function isLocalPage(): boolean {
  if (typeof location === 'undefined') return false
  return isLoopbackPage() || location.hostname.toLowerCase().endsWith('.local')
}

function candidateUrls(): string[] {
  if (option === false) return []
  if (typeof option === 'object' && option.url) {
    return [option.url.replace(/\/$/, '')]
  }
  if (option === undefined && !isLocalPage()) return []
  const urls: string[] = []
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) {
    urls.push(location.origin + DEV_SERVER_BASE_PATH)
  }
  urls.push(
    `http://127.0.0.1:${DEV_SERVER_DEFAULT_PORT}${DEV_SERVER_BASE_PATH}`,
  )
  return urls
}

/** Headers every dev server request carries (and the token, when set). */
export function devServerRequestHeaders(
  extra: Record<string, string> = {},
): Record<string, string> {
  return requestHeaders(extra)
}

function requestHeaders(extra: Record<string, string> = {}) {
  const headers: Record<string, string> = {
    [DEV_SERVER_REQUEST_HEADER]: '1',
    ...extra,
  }
  if (typeof option === 'object' && option.token) {
    headers[DEV_SERVER_TOKEN_HEADER] = option.token
  }
  return headers
}

/** `fetch` that gives up after `ms`. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  ms: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, {...init, signal: controller.signal})
  } finally {
    clearTimeout(timer)
  }
}

const warnedRefused = new Set<string>()

function warnRefused(url: string, why: string) {
  if (warnedRefused.has(url)) return
  warnedRefused.add(url)
  console.warn(`Backstage: ${why}`)
}

/** A dev server that answers 403 would otherwise look absent. */
function warnForbidden(url: string, res: Response) {
  if (warnedRefused.has(url)) return
  void res
    .clone()
    .json()
    .then((body: Partial<DevServerError>) => {
      if (body?.error !== 'forbidden') return
      if (body.refused === 'host') {
        const {hostname} = new URL(url, location.href)
        warnRefused(
          url,
          `the dev server at ${url} doesn't accept the host name ${hostname}. If this page's address is one you trust, add it to the server's options, e.g. backstageDevServer({allowedHosts: ['${hostname}']}).`,
        )
      } else if (body.refused === 'token') {
        warnRefused(
          url,
          `the dev server at ${url} wants a token and Studio sent none or the wrong one. Pass it with studio.initialize({devServer: {token}}), e.g. token: import.meta.env.VITE_BACKSTAGE_DEV_TOKEN after \`backstage dev --token\`.`,
        )
      }
    })
    .catch(() => {})
}

/**
 * A server that refuses this page's origin answers the preflight without CORS
 * headers, so the browser hides it from {@link probe}. A `no-cors` request still
 * succeeds when something is listening there.
 */
async function warnIfListening(url: string): Promise<void> {
  // The server accepts every loopback page, so there is nothing to explain.
  if (warnedRefused.has(url) || isLoopbackPage()) return
  if (typeof location === 'undefined') return
  const {origin, protocol} = location
  if (!/^https?:$/.test(protocol)) return
  if (new URL(url, location.href).origin === origin) return
  try {
    await fetchWithTimeout(
      `${url}/health`,
      {mode: 'no-cors', cache: 'no-store'},
      1500,
    )
  } catch {
    return
  }
  warnRefused(
    url,
    `something is listening at ${url}, but this page may not read its answer. If it is the Backstage dev server, it doesn't accept ${origin}: if you trust that address, restart it with \`backstage dev --origin ${origin}\` (or add it to allowedOrigins).`,
  )
}

async function probe(url: string): Promise<DevServerHealth | undefined> {
  try {
    const res = await fetchWithTimeout(
      `${url}/health`,
      {headers: requestHeaders(), cache: 'no-store'},
      1500,
    )
    if (res.status === 403) warnForbidden(url, res)
    if (!res.ok) return undefined
    // An app's SPA fallback answers any path with HTML; only trust our JSON.
    const body = (await res.json()) as Partial<DevServerHealth>
    if (body?.name !== 'backstage-dev-server') return undefined
    if (body.apiVersion !== DEV_SERVER_API_VERSION) {
      console.warn(
        `Backstage: the dev server at ${url} speaks API v${body.apiVersion}, Studio expects v${DEV_SERVER_API_VERSION}. Update @unseenco/backstage so both match.`,
      )
      return undefined
    }
    return body as DevServerHealth
  } catch (e) {
    // A timeout is a slow server, not a refusal.
    if ((e as Error).name !== 'AbortError') await warnIfListening(url)
    return undefined
  }
}

let started = false
let checking: Promise<DevServerStatus> | undefined
let lastCheckAt = 0

/**
 * How long to wait before each look for a server that stopped answering. It may
 * only have been slow, or be restarting; after these, only focus looks again.
 */
const LOST_RETRY_MS = [3000, 6000, 12000, 24000, 48000]
let lostRetries: number[] = []

/** Looks for a dev server and updates {@link devServerStatus}. */
export function checkDevServer(): Promise<DevServerStatus> {
  if (checking) return checking
  const urls = candidateUrls()
  if (urls.length === 0) {
    devServerStatus.set({state: 'disabled'})
    localVersionsUrl.set(undefined)
    return Promise.resolve(devServerStatus.get())
  }
  const wasConnected = devServerStatus.get().state === 'connected'
  if (!wasConnected) devServerStatus.set({state: 'checking'})
  checking = (async () => {
    for (const url of urls) {
      const health = await probe(url)
      if (health) {
        const status: DevServerStatus = {
          state: 'connected',
          url,
          projects: health.projects,
          configError: health.configError,
          revisions: health.revisions ?? {},
          bridge: health.bridge === true,
          files: health.files,
          settings: health.settings,
          settingsWritable: health.settingsWritable,
          settingsError: health.settingsError,
        }
        const versionsUrl = health.versions ? url : undefined
        if (localVersionsUrl.get() !== versionsUrl) {
          localVersionsUrl.set(versionsUrl)
        }
        // Polling mostly finds nothing new; don't wake every subscriber.
        const prev = devServerStatus.get()
        if (JSON.stringify(prev) === JSON.stringify(status)) return prev
        devServerStatus.set(status)
        return status
      }
    }
    if (wasConnected) lostRetries = [...LOST_RETRY_MS]
    const status: DevServerStatus = {state: 'absent'}
    devServerStatus.set(status)
    return status
  })().finally(() => {
    checking = undefined
    lastCheckAt = Date.now()
  })
  return checking
}

/** How often a connected dev server is asked for its files' revisions. */
const POLL_MS = 3000

/**
 * Checks once now, then again when the window regains focus (at most every
 * 5s when connected, every 30s when not, to keep connection errors out of the
 * console). While connected and the page is visible, also checks every 3s, so
 * Studio notices state files that change on disk. A server that stops answering
 * is looked for a few more times. Returns a stop function.
 */
export function startDevServerDetection(): () => void {
  started = true
  void checkDevServer()
  const onFocus = () => {
    const connected = devServerStatus.get().state === 'connected'
    if (Date.now() - lastCheckAt > (connected ? 5000 : 30000)) {
      void checkDevServer()
    }
  }
  const poll = setInterval(() => {
    const {state} = devServerStatus.get()
    const wait =
      state === 'connected'
        ? POLL_MS
        : state === 'absent'
          ? lostRetries[0]
          : undefined
    if (
      wait !== undefined &&
      document.visibilityState === 'visible' &&
      Date.now() - lastCheckAt >= wait - 100
    ) {
      if (state === 'absent') lostRetries.shift()
      void checkDevServer()
    }
  }, POLL_MS)
  window.addEventListener('focus', onFocus)
  return () => {
    started = false
    clearInterval(poll)
    window.removeEventListener('focus', onFocus)
  }
}

/** Reads a project's state file through the dev server at `url`. */
export async function readProjectStateFile(
  url: string,
  projectId: string,
): Promise<{ok: true; state: OnDiskState} | {ok: false; message: string}> {
  try {
    const res = await fetchWithTimeout(
      `${url}/state/${encodeURIComponent(projectId)}`,
      {headers: requestHeaders(), cache: 'no-store'},
      15000,
    )
    const body = (await res.json().catch(() => undefined)) as
      OnDiskState | DevServerError | undefined
    if (
      res.ok &&
      body &&
      Array.isArray((body as OnDiskState).revisionHistory)
    ) {
      return {ok: true, state: body as OnDiskState}
    }
    return {
      ok: false,
      message:
        body && (body as DevServerError).ok === false
          ? (body as DevServerError).message
          : `The dev server answered ${res.status}.`,
    }
  } catch (e) {
    return {
      ok: false,
      message: `Couldn't reach the dev server at ${url} (${
        (e as Error).message
      }).`,
    }
  }
}

type WriteStateResult =
  | {type: 'saved'; result: DevServerWriteResult}
  | {type: 'changedOnDisk'; revisionOnDisk: string | undefined}
  | {type: 'failed'; message: string}

/** Writes a project's state file through the dev server at `url`. */
export async function writeProjectStateFile(
  url: string,
  projectId: string,
  state: OnDiskState,
  opts: {expectRevision?: string} = {},
): Promise<WriteStateResult> {
  try {
    const res = await fetchWithTimeout(
      `${url}/state/${encodeURIComponent(projectId)}`,
      {
        method: 'PUT',
        headers: requestHeaders({
          'content-type': 'application/json',
          ...(opts.expectRevision !== undefined
            ? {[DEV_SERVER_EXPECT_REVISION_HEADER]: opts.expectRevision}
            : {}),
        }),
        body: JSON.stringify(state),
      },
      15000,
    )
    const body = (await res.json().catch(() => undefined)) as
      DevServerWriteResult | DevServerError | undefined
    if (res.ok && body?.ok) return {type: 'saved', result: body}
    if (body && !body.ok && body.error === 'changed-on-disk') {
      return {type: 'changedOnDisk', revisionOnDisk: body.revision}
    }
    return {
      type: 'failed',
      message:
        body && !body.ok
          ? body.message
          : `The dev server answered ${res.status}.`,
    }
  } catch (e) {
    return {
      type: 'failed',
      message: `Couldn't reach the dev server at ${url} (${
        (e as Error).message
      }).`,
    }
  }
}

/**
 * Changes settings in the project's config file through the connected dev
 * server, and puts the result in {@link devServerStatus}.
 */
export async function writeProjectSettings(
  patch: DevServerSettingsRequest,
): Promise<{ok: true} | {ok: false; message: string}> {
  const status = devServerStatus.get()
  if (status.state !== 'connected') {
    return {ok: false, message: 'No dev server is connected.'}
  }
  try {
    const res = await fetchWithTimeout(
      `${status.url}/settings`,
      {
        method: 'PUT',
        headers: requestHeaders({'content-type': 'application/json'}),
        body: JSON.stringify(patch),
      },
      5000,
    )
    const body = (await res.json().catch(() => undefined)) as
      DevServerSettingsResult | DevServerError | undefined
    if (res.ok && body?.ok) {
      const now = devServerStatus.get()
      if (now.state === 'connected') {
        devServerStatus.set({...now, settings: body.settings})
      }
      return {ok: true}
    }
    return {
      ok: false,
      message:
        body && !body.ok
          ? body.message
          : `The dev server answered ${res.status}.`,
    }
  } catch (e) {
    return {
      ok: false,
      message: `Couldn't reach the dev server at ${status.url} (${
        (e as Error).message
      }).`,
    }
  }
}

/**
 * Asks the dev server at `url` to open a project's state file in the
 * developer's editor, at an object's entry when one is given.
 */
export async function openStateFileInEditor(
  url: string,
  projectId: string,
  target: DevServerOpenRequest = {},
): Promise<
  {ok: true; result: DevServerOpenResult} | {ok: false; message: string}
> {
  try {
    const res = await fetchWithTimeout(
      `${url}/open/${encodeURIComponent(projectId)}`,
      {
        method: 'POST',
        headers: requestHeaders({'content-type': 'application/json'}),
        body: JSON.stringify(target),
      },
      5000,
    )
    const body = (await res.json().catch(() => undefined)) as
      DevServerOpenResult | DevServerError | undefined
    if (res.ok && body?.ok) return {ok: true, result: body}
    return {
      ok: false,
      message:
        body && !body.ok
          ? body.message
          : `The dev server answered ${res.status}.`,
    }
  } catch (e) {
    return {
      ok: false,
      message: `Couldn't reach the dev server at ${url} (${
        (e as Error).message
      }).`,
    }
  }
}
