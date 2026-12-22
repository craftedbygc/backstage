// Studio's end of the hosted relay: a WebSocket to the Backstage server over
// which an agent's tool calls reach this tab. The messages are in
// `relayProtocol.ts`. Calls run through the same runner as the dev-server
// bridge's, so both ways behave alike.

import {prism, val} from '@unseenco/backstage/dataverse'
import {
  RELAY_CLOSE,
  RELAY_ERRORS,
  RELAY_MAX_MESSAGE_LENGTH,
  RELAY_PING,
  RELAY_PING_INTERVAL_MS,
  parseRelayServerMessage,
  relaySubprotocols,
} from '@unseenco/backstage-shared/relayProtocol'
import type {
  RelayServerMessage,
  RelayTabInfo,
  RelayTabMessage,
  RelayToolResult,
} from '@unseenco/backstage-shared/relayProtocol'
import {devServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import type {DevServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  remoteVersionsConfig,
  signedInPerson,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {RemoteVersionsError} from '@unseenco/backstage/studio/remoteVersions/types'
import type {RemoteVersionsProvider} from '@unseenco/backstage/studio/remoteVersions/types'
import {getUserProjects} from './addresses'
import {
  aiBridgeDisconnected,
  aiBridgeState,
  aiCallRunner,
  randomId,
  setAiBridgeState,
} from './bridge'
import type {AiCallRunner} from './callRunner'
import {claudeSetup, finishConnectPrompt} from './connectPrompt'
import {isAiActionLayerAvailable} from './runTool'

/** The part of a browser `WebSocket` the relay uses, so tests can fake it. */
export interface RelaySocket {
  readonly readyState: number
  onopen: ((e: unknown) => void) | null
  onmessage: ((e: {data: unknown}) => void) | null
  onclose: ((e: {code: number}) => void) | null
  onerror: ((e: unknown) => void) | null
  send(data: string): void
  close(code?: number): void
}

const OPEN = 1

export type RelayClientOptions = {
  /** `wss://…/v1/sites/<site>/relay`. */
  url: string
  /** The person's Studio session: sent in the subprotocols, never the URL. */
  session: string
  /** Stays the same when the tab reconnects. */
  sessionId?: string
  runner?: AiCallRunner
  getInfo?: () => Omit<RelayTabInfo, 'focusedAt'>
  /** The server ended the session or turned agents off: no more tries. */
  onNotAllowed?: () => void
  /**
   * Asked before the first connection and before a reconnect after a socket
   * that never got a `welcome`. Browsers see a refused upgrade (401, 403) only
   * as a plain close, so this is how the client learns that retrying is
   * pointless: `off` (agents are off for the site) and `ended` (the session)
   * stop it and go to `onRefused`; `error` (the check itself failed) backs off.
   */
  gate?: () => Promise<RelayGate>
  onRefused?: (why: 'off' | 'ended') => void
  createSocket?: (url: string, protocols: string[]) => RelaySocket
  now?: () => number
  random?: () => number
  /** First wait before reconnecting; doubles up to `maxBackoffMs`. */
  baseBackoffMs?: number
  maxBackoffMs?: number
}

export type RelayGate = 'go' | 'off' | 'ended' | 'error'

/** What the server's parser accepts (`parseInfo` in `relayProtocol.ts`). */
const LIMITS = {url: 4000, title: 1000, projects: 100, project: 200}

/**
 * Info the server will accept: it closes the socket on a message it can't
 * parse. The page URL is origin and path only: review links can carry private
 * tokens in the query or hash, and this goes on to the agent.
 */
export function clampInfo(info: RelayTabInfo): RelayTabInfo {
  let pageUrl = info.pageUrl
  try {
    const u = new URL(pageUrl)
    pageUrl =
      u.origin === 'null' ? `${u.protocol}${u.pathname}` : u.origin + u.pathname
  } catch {
    pageUrl = pageUrl.split(/[?#]/)[0]
  }
  return {
    pageUrl: pageUrl.slice(0, LIMITS.url),
    title: info.title.slice(0, LIMITS.title),
    projects: info.projects
      .slice(0, LIMITS.projects)
      .map((p) => p.slice(0, LIMITS.project)),
    focusedAt: info.focusedAt,
  }
}

export class RelayClient {
  readonly sessionId: string
  private readonly runner: AiCallRunner
  private socket: RelaySocket | undefined
  private running = false
  private attempts = 0
  /** The last socket never got a `welcome`, so ask the gate before another. */
  private needGate = true
  private gateToken = 0
  private focusedAt = 0
  private lastHeardAt = 0
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private pingTimer: ReturnType<typeof setInterval> | undefined
  private readonly cleanups: Array<() => void> = []

  constructor(private readonly opts: RelayClientOptions) {
    this.sessionId = opts.sessionId ?? randomId()
    this.runner = opts.runner ?? aiCallRunner
  }

  private now() {
    return (this.opts.now ?? Date.now)()
  }

  info(): RelayTabInfo {
    const base = this.opts.getInfo?.() ?? defaultInfo()
    return clampInfo({...base, focusedAt: this.focusedAt})
  }

  start() {
    if (this.running) return
    this.running = true
    if (typeof document !== 'undefined' && document.hasFocus()) {
      this.focusedAt = this.now()
    }
    if (typeof window !== 'undefined') {
      const onFocus = () => {
        this.focusedAt = this.now()
        this.sendInfo()
      }
      const onHide = () => this.socket?.close(1000)
      window.addEventListener('focus', onFocus)
      window.addEventListener('pagehide', onHide)
      this.cleanups.push(() => {
        window.removeEventListener('focus', onFocus)
        window.removeEventListener('pagehide', onHide)
      })
    }
    setAiBridgeState({status: 'retrying', transport: 'relay'})
    void this.attempt()
  }

  private async attempt() {
    if (!this.running) return
    if (this.opts.gate && this.needGate) {
      const token = ++this.gateToken
      const verdict = await this.opts.gate()
      if (!this.running || token !== this.gateToken) return
      if (verdict === 'error') return this.scheduleRetry()
      if (verdict !== 'go') {
        this.stop('off')
        this.opts.onRefused?.(verdict)
        return
      }
    }
    this.connect()
  }

  private projectsKey: string | undefined

  /** Tells the server when this tab's projects differ from the last time. */
  sendInfoIfChanged(projectsKey: string) {
    if (projectsKey === this.projectsKey) return
    this.projectsKey = projectsKey
    this.sendInfo()
  }

  sendInfo() {
    this.send({type: 'info', info: this.info()})
  }

  stop(status: 'off' | 'disconnected' = 'off') {
    if (!this.running) return
    this.running = false
    if (this.retryTimer !== undefined) clearTimeout(this.retryTimer)
    if (this.pingTimer !== undefined) clearInterval(this.pingTimer)
    for (const c of this.cleanups.splice(0)) c()
    const socket = this.socket
    this.socket = undefined
    if (socket) {
      socket.onclose = socket.onmessage = socket.onerror = socket.onopen = null
      socket.close(1000)
    }
    // The dev-server bridge may have taken over; leave its state alone.
    if (aiBridgeState.get().transport === 'relay') {
      setAiBridgeState({status})
    }
  }

  private send(message: RelayTabMessage, socket = this.socket): boolean {
    if (!socket || socket.readyState !== OPEN) return false
    const text = JSON.stringify(message)
    // The server closes on a longer message; callers check results first.
    if (text.length > RELAY_MAX_MESSAGE_LENGTH) return false
    try {
      socket.send(text)
      return true
    } catch {
      return false
    }
  }

  private connect() {
    if (!this.running) return
    const make =
      this.opts.createSocket ??
      ((url, protocols) => new WebSocket(url, protocols) as RelaySocket)
    let socket: RelaySocket
    try {
      socket = make(this.opts.url, relaySubprotocols(this.opts.session))
    } catch {
      this.scheduleRetry()
      return
    }
    this.socket = socket
    // Until a `welcome`, a close may be the server refusing us.
    this.needGate = true
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.lastHeardAt = this.now()
      this.send(
        {type: 'hello', sessionId: this.sessionId, info: this.info()},
        socket,
      )
      if (this.pingTimer !== undefined) clearInterval(this.pingTimer)
      this.pingTimer = setInterval(
        () => this.ping(socket),
        RELAY_PING_INTERVAL_MS,
      )
    }
    socket.onmessage = (e) => {
      if (this.socket !== socket) return
      this.lastHeardAt = this.now()
      this.onMessage(e.data, socket)
    }
    socket.onerror = () => {
      // `onclose` follows and does the work.
    }
    socket.onclose = (e) => {
      // A socket we've already replaced or stopped says nothing new.
      if (this.socket !== socket) return
      this.socket = undefined
      if (this.pingTimer !== undefined) clearInterval(this.pingTimer)
      if (!this.running) return
      if (e.code === RELAY_CLOSE.notAllowed) {
        this.stop('off')
        this.opts.onNotAllowed?.()
        return
      }
      // Another socket of this tab took over: leave it to that one.
      if (e.code === RELAY_CLOSE.replaced) {
        this.stop('off')
        return
      }
      setAiBridgeState({status: 'retrying'})
      this.scheduleRetry()
    }
  }

  private ping(socket: RelaySocket) {
    if (this.socket !== socket) return
    // Nothing heard for two pings: the connection is dead without saying so.
    if (this.now() - this.lastHeardAt > RELAY_PING_INTERVAL_MS * 2 + 5000) {
      socket.close()
      return
    }
    try {
      if (socket.readyState === OPEN) socket.send(RELAY_PING)
    } catch {
      // The close event follows.
    }
  }

  private scheduleRetry() {
    if (!this.running) return
    const base = this.opts.baseBackoffMs ?? 1000
    const max = this.opts.maxBackoffMs ?? 30_000
    const ceiling = Math.min(max, base * 2 ** this.attempts)
    this.attempts++
    // Jitter, so tabs the server dropped together don't return together.
    const delay = ceiling * (0.5 + 0.5 * (this.opts.random ?? Math.random)())
    if (this.retryTimer !== undefined) clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(() => void this.attempt(), delay)
  }

  private onMessage(data: unknown, socket: RelaySocket) {
    // The server's `pong` and anything that isn't a message of ours.
    const message = parseRelayServerMessage(data)
    if (!message) return
    if (message.type === 'welcome') {
      this.attempts = 0
      this.needGate = false
      setAiBridgeState({status: 'listening', transport: 'relay'})
      return
    }
    void this.handleCall(message, socket)
  }

  private async handleCall(
    call: Extract<RelayServerMessage, {type: 'call'}>,
    socket: RelaySocket,
  ) {
    // A duration, not a time: the server's clock and ours may differ.
    const deadlineAt = this.now() + call.timeoutMs
    setAiBridgeState({
      mcpClient: {name: call.agent.name, lastSeenAt: this.now()},
    })
    finishConnectPrompt()
    const run = await this.runner.run(
      {name: call.name, args: call.args, agentName: call.agent.name},
      {deadlineAt},
    )
    // Past its deadline the server has answered `TIMEOUT` already.
    if (this.now() >= deadlineAt && !run.ok && run.error.code === 'TIMEOUT')
      return
    this.send(
      {
        type: 'result',
        callId: call.callId,
        result: fitResult(call.callId, run),
      },
      socket,
    )
  }
}

/** The result as is, or `RESULT_TOO_LARGE` when it wouldn't fit a message. */
export function fitResult(
  callId: string,
  result: RelayToolResult,
): RelayToolResult {
  let size = Infinity
  try {
    size = JSON.stringify({type: 'result', callId, result}).length
  } catch {
    // Not serialisable: treated as too large.
  }
  if (size <= RELAY_MAX_MESSAGE_LENGTH) return result
  return {
    ok: false,
    error: {
      code: RELAY_ERRORS.resultTooLarge,
      message: `The result is too large to send (limit ${RELAY_MAX_MESSAGE_LENGTH} characters).`,
      hint: 'Ask for less at a time: a smaller range, fewer objects, or a narrower question.',
    },
  }
}

function defaultInfo(): Omit<RelayTabInfo, 'focusedAt'> {
  let projects: string[] = []
  try {
    projects = getUserProjects(getStudio()).map(
      (p) => p.address.projectId as string,
    )
  } catch {
    // Studio not ready yet.
  }
  return {
    pageUrl: typeof location !== 'undefined' ? location.href : '',
    title: typeof document !== 'undefined' ? document.title : '',
    projects,
  }
}

/** `https://host/v1` and a site: the relay's WebSocket URL. */
export function relayUrl(endpoint: string, site: string): string {
  const url = new URL(
    `${endpoint.replace(/\/+$/, '')}/sites/${encodeURIComponent(site)}/relay`,
  )
  url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:'
  return url.toString()
}

/**
 * Connects to the relay while this is a remote-mode Studio (not Lite), the
 * person is signed in, they haven't disconnected the agent and no dev server
 * with a bridge is around (the local one wins). Returns a stop function.
 */
export function startAiRelayWhenSignedIn(): () => void {
  if (!isAiActionLayerAvailable()) return () => {}
  let client: RelayClient | undefined
  let key: string | undefined
  // A session the server has refused: not tried again until it changes.
  let refused: string | undefined
  // The server says agents are off for the site (for this session).
  let agentsOff: string | undefined
  let lastCheckAt = 0

  const inputs = prism(() => ({
    config: val(remoteVersionsConfig.pointer),
    person: val(signedInPerson.pointer),
    dev: val(devServerStatus.pointer) as DevServerStatus,
    disconnected: val(aiBridgeDisconnected.pointer),
    projects: (() => {
      try {
        return getUserProjects(getStudio())
          .map((p) => p.address.projectId as string)
          .join('\n')
      } catch {
        return ''
      }
    })(),
  }))

  const probe = async (
    provider: RemoteVersionsProvider,
  ): Promise<RelayGate> => {
    lastCheckAt = Date.now()
    try {
      const access = await provider.checkAccess()
      claudeSetup.set(access.claude)
      return access.agents ? 'go' : 'off'
    } catch (e) {
      if (e instanceof RemoteVersionsError) {
        if (e.code === 'unauthorized') return 'ended'
        if (e.code === 'forbidden') return 'off'
      }
      return 'error'
    }
  }

  const update = () => {
    const {config, person, dev, disconnected, projects} = inputs.getValue()
    const signIn =
      config?.mode === 'remote' ? config.provider.signIn : undefined
    const session = person ? signIn?.session() : undefined
    const localWins =
      dev.state === 'checking' || (dev.state === 'connected' && dev.bridge)
    const wanted =
      signIn &&
      session &&
      session !== refused &&
      session !== agentsOff &&
      !localWins
        ? {url: relayUrl(signIn.endpoint, signIn.site), session}
        : undefined
    const wantedKey =
      wanted && !disconnected ? `${wanted.url} ${wanted.session}` : undefined

    if (wantedKey === key) {
      // Same connection: tell the server if the projects changed.
      if (client) client.sendInfoIfChanged(projects)
      return
    }
    client?.stop(disconnected && wanted ? 'disconnected' : 'off')
    client = undefined
    key = wantedKey
    if (wanted && !disconnected) {
      const provider = config!.provider
      client = new RelayClient({
        url: wanted.url,
        session: wanted.session,
        gate: () => probe(provider),
        onRefused: (why) => {
          if (why === 'ended') provider.signIn?.expire()
          else {
            agentsOff = wanted.session
            update()
          }
        },
        onNotAllowed: () => {
          refused = wanted.session
          // Forgets this connection, so a later recheck can make a new one.
          update()
          void probe(provider).then((verdict) => {
            if (verdict === 'ended') provider.signIn?.expire()
            else if (verdict === 'off') {
              agentsOff = wanted.session
              refused = undefined
              update()
            }
          })
        },
      })
      client.sendInfoIfChanged(projects)
      client.start()
    } else if (disconnected && wanted) {
      setAiBridgeState({status: 'disconnected', transport: 'relay'})
    }
  }

  // Agents turned on (or a refusal after an admin change) recover when the
  // window gains focus, checked at most once a minute.
  const onFocus = () => {
    if (!(agentsOff || refused) || Date.now() - lastCheckAt < RECHECK_MS) return
    const provider = remoteVersionsConfig.get()?.provider
    if (!provider) return
    void probe(provider).then((verdict) => {
      if (verdict === 'ended') provider.signIn?.expire()
      else if (verdict === 'go') {
        agentsOff = undefined
        refused = undefined
        update()
      }
    })
  }
  if (typeof window !== 'undefined') window.addEventListener('focus', onFocus)

  const unsubs = [inputs.onStale(update)]
  update()
  return () => {
    for (const u of unsubs) u()
    if (typeof window !== 'undefined')
      window.removeEventListener('focus', onFocus)
    client?.stop()
  }
}

const RECHECK_MS = 60_000
