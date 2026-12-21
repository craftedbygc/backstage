/**
 * The relay: one Durable Object per account, holding a WebSocket for each
 * open Studio tab of the account's people (messages: `relayProtocol.ts`).
 *
 * It uses WebSocket hibernation, so it can be evicted between messages and
 * wake with its sockets still open. Everything it needs after waking is on
 * the sockets (`serializeAttachment`: who, which site, which tab) or in
 * storage (what the tab last said about itself, the tab each person chose).
 * Only calls in flight live in memory, and a call in flight is a request the
 * object is busy with, so it isn't evicted under one.
 *
 * Nobody outside the Worker can reach it. The Worker hands it `who` after
 * checking the Studio session; a tab can't name its own person or site.
 */
import {randomToken} from '../crypto'
import {
  RELAY_CALL_TIMEOUT_MS,
  RELAY_CLOSE,
  RELAY_ERRORS,
  RELAY_MAX_MESSAGE_LENGTH,
  RELAY_PING,
  RELAY_PONG,
  RELAY_SUBPROTOCOL,
  parseRelayTabMessage,
} from '../relayProtocol'
import type {RelayAgent, RelayTabInfo, RelayToolResult} from '../relayProtocol'
import {RateLimiter} from './limits'

/** The part of a hibernatable WebSocket this uses. */
export interface RelaySocket {
  send(message: string): void
  close(code?: number, reason?: string): void
  serializeAttachment(value: unknown): void
  deserializeAttachment(): unknown
}

export interface RelayState {
  acceptWebSocket(socket: RelaySocket, tags?: string[]): void
  getWebSockets(tag?: string): RelaySocket[]
  setWebSocketAutoResponse?(pair: unknown): void
  storage: {
    get<T>(key: string): Promise<T | undefined>
    put(key: string, value: unknown): Promise<void>
    delete(key: string): Promise<unknown>
  }
}

export interface RelayEnv {
  /** Seconds are too coarse for tests; production leaves it at the protocol's 20 s. */
  RELAY_CALL_TIMEOUT_MS?: string
  RELAY_PERSON_LIMIT_PER_MINUTE?: string
  RELAY_SITE_LIMIT_PER_MINUTE?: string
}

declare const WebSocketPair: new () => {0: RelaySocket; 1: RelaySocket}
declare const WebSocketRequestResponsePair:
  | (new (request: string, response: string) => unknown)
  | undefined

/** Who a socket belongs to, set by the server when it was accepted. */
type Attachment = {
  personId: string
  siteId: string
  authSessionId: string
  /** The tab's own id, once it has said hello. */
  tabId?: string
  connectedAt: number
  /** This connection's own id: a tab that reconnects gets a new one. */
  connId: string
  /** When the Studio session it connected with ends (ms since epoch). */
  expiresAt: number
  /** Being closed: no longer listed or called, whatever the runtime still says. */
  closing?: boolean
}

type StoredInfo = {info: RelayTabInfo}

/** A tab, as the Worker's MCP layer sees it. */
export type RelayTab = {
  tabId: string
  siteId: string
  connectedAt: number
  info: RelayTabInfo
}

export type RelayTabsResponse = {tabs: RelayTab[]; chosen?: string}

export type RelayCallRequest = {
  personId: string
  tabId: string
  name: string
  args: unknown
  agent: RelayAgent
}

export type RelayCallResponse = {siteId?: string; result: RelayToolResult}

type Pending = {
  /** The connection the call was sent on; only its closing fails the call. */
  connId: string
  resolve: (result: RelayToolResult) => void
  timer: ReturnType<typeof setTimeout>
}

const DEFAULT_PERSON_LIMIT = 120
const DEFAULT_SITE_LIMIT = 300

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json'},
  })

const failure = (code: string, message: string): RelayToolResult => ({
  ok: false,
  error: {code, message},
})

const tabKey = (personId: string, tabId: string) => `${personId}:${tabId}`
const infoKey = (personId: string, tabId: string) =>
  `info:${tabKey(personId, tabId)}`
const stored = (info: RelayTabInfo): StoredInfo => ({info})
const chosenKey = (personId: string) => `chosen:${personId}`

const isString = (v: unknown, max = 200): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max

export class AccountRelay {
  private readonly pending = new Map<string, Pending>()
  private readonly limiter = new RateLimiter(60_000)

  constructor(
    private readonly state: RelayState,
    private readonly env: RelayEnv,
  ) {
    // Answered by the runtime without waking the object.
    if (typeof WebSocketRequestResponsePair !== 'undefined')
      state.setWebSocketAutoResponse?.(
        new WebSocketRequestResponsePair(RELAY_PING, RELAY_PONG),
      )
  }

  // --- Sockets of one person -------------------------------------------------

  private attachmentOf(socket: RelaySocket): Attachment | undefined {
    return (socket.deserializeAttachment() as Attachment | null) ?? undefined
  }

  /**
   * A socket's attachment, unless it is on its way out. A socket whose Studio
   * session has ended is closed here and counts as gone, so a tab left open
   * past its session can't be listed or called.
   */
  private live(socket: RelaySocket): Attachment | undefined {
    const att = this.attachmentOf(socket)
    if (!att || att.closing) return undefined
    if (!(att.expiresAt > Date.now())) {
      this.retire(socket, att, RELAY_CLOSE.notAllowed, 'Session ended')
      return undefined
    }
    return att
  }

  /** Closes a socket and fails the calls that went out on it. */
  private retire(
    socket: RelaySocket,
    att: Attachment,
    code: number,
    reason: string,
  ) {
    // Marked first: the runtime may keep listing it until the close lands.
    socket.serializeAttachment({...att, closing: true})
    this.release(socket, att)
    socket.close(code, reason)
  }

  /** The person's live sockets that have said hello. */
  private tabsOf(
    personId: string,
  ): Array<{socket: RelaySocket; att: Attachment & {tabId: string}}> {
    const out: Array<{socket: RelaySocket; att: Attachment & {tabId: string}}> =
      []
    for (const socket of this.state.getWebSockets(`p:${personId}`)) {
      const att = this.live(socket)
      if (att?.tabId && att.personId === personId)
        out.push({socket, att: att as Attachment & {tabId: string}})
    }
    return out
  }

  // --- Requests from the Worker ---------------------------------------------

  async fetch(request: Request): Promise<Response> {
    const {pathname} = new URL(request.url)
    if (pathname === '/connect') return this.connect(request)
    if (request.method !== 'POST')
      return json({error: 'Method not allowed'}, 405)
    const body = (await request.json().catch(() => undefined)) as
      | Record<string, unknown>
      | undefined
    if (!body || !isString(body.personId ?? body.authSessionId ?? body.siteId))
      return json({error: 'Bad request'}, 400)
    switch (pathname) {
      case '/tabs':
        return json(await this.listTabs(body.personId as string))
      case '/choose':
        return json({
          found: await this.choose(
            body.personId as string,
            typeof body.tabId === 'string' ? body.tabId : undefined,
          ),
        })
      case '/call':
        return json(await this.callTab(body as unknown as RelayCallRequest))
      case '/close':
        return json({
          closed: this.closeMatching({
            authSessionId:
              typeof body.authSessionId === 'string'
                ? body.authSessionId
                : undefined,
            siteId: typeof body.siteId === 'string' ? body.siteId : undefined,
          }),
        })
      default:
        return json({error: 'Not found'}, 404)
    }
  }

  private connect(request: Request): Response {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket')
      return new Response('Expected a WebSocket', {status: 426})
    let who: (Partial<Attachment> & {expiresAt?: unknown}) | undefined
    try {
      who = JSON.parse(request.headers.get('x-relay-who') ?? '')
    } catch {
      /* handled below */
    }
    const expiresAt = Date.parse(String(who?.expiresAt))
    if (
      !who ||
      !isString(who.personId) ||
      !isString(who.siteId) ||
      !isString(who.authSessionId) ||
      !(expiresAt > Date.now())
    )
      return new Response('Bad request', {status: 400})
    const pair = new WebSocketPair()
    const [client, server] = [pair[0], pair[1]]
    const attachment: Attachment = {
      personId: who.personId,
      siteId: who.siteId,
      authSessionId: who.authSessionId,
      connectedAt: Date.now(),
      connId: randomToken(8),
      expiresAt,
    }
    this.state.acceptWebSocket(server, [
      `p:${attachment.personId}`,
      `s:${attachment.siteId}`,
      `a:${attachment.authSessionId}`,
    ])
    server.serializeAttachment(attachment)
    return new Response(null, {
      status: 101,
      headers: {'sec-websocket-protocol': RELAY_SUBPROTOCOL},
      webSocket: client,
    } as ResponseInit)
  }

  private async listTabs(personId: string): Promise<RelayTabsResponse> {
    const tabs: RelayTab[] = []
    for (const {att} of this.tabsOf(personId)) {
      const stored = await this.state.storage.get<StoredInfo>(
        infoKey(personId, att.tabId),
      )
      if (stored)
        tabs.push({
          tabId: att.tabId,
          siteId: att.siteId,
          connectedAt: att.connectedAt,
          info: stored.info,
        })
    }
    const chosen = await this.state.storage.get<string>(chosenKey(personId))
    return {
      tabs,
      ...(chosen && tabs.some((t) => t.tabId === chosen) ? {chosen} : {}),
    }
  }

  /** Remembers the tab the person's agent should use; `false` if it isn't open here. */
  private async choose(personId: string, tabId?: string): Promise<boolean> {
    const found =
      !!tabId && this.tabsOf(personId).some(({att}) => att.tabId === tabId)
    // A tab open in another account's relay clears the choice here.
    if (found) await this.state.storage.put(chosenKey(personId), tabId)
    else await this.state.storage.delete(chosenKey(personId))
    return found
  }

  private async callTab(req: RelayCallRequest): Promise<RelayCallResponse> {
    if (
      !isString(req.personId) ||
      !isString(req.tabId) ||
      !isString(req.name, 100) ||
      !req.agent ||
      typeof req.agent.name !== 'string'
    )
      return {
        result: failure('INVALID_ARGS', 'The relay call is malformed.'),
      }
    const target = this.tabsOf(req.personId).find(
      ({att}) => att.tabId === req.tabId,
    )
    // Only this person's sockets are ever searched: another person's tab
    // with the same id is not a match.
    if (!target)
      return {
        result: failure(
          RELAY_ERRORS.unknownSession,
          `No open Studio tab "${req.tabId}". Use listSessions.`,
        ),
      }
    const {socket, att} = target

    const personLimit =
      Number(this.env.RELAY_PERSON_LIMIT_PER_MINUTE) || DEFAULT_PERSON_LIMIT
    const siteLimit =
      Number(this.env.RELAY_SITE_LIMIT_PER_MINUTE) || DEFAULT_SITE_LIMIT
    if (
      !this.limiter.tryHit([
        {key: `p:${att.personId}`, limit: personLimit},
        {key: `s:${att.siteId}`, limit: siteLimit},
      ])
    )
      return {
        siteId: att.siteId,
        result: failure(
          'RATE_LIMITED',
          'Too many calls in a minute. Wait a little, then try again.',
        ),
      }

    const timeoutMs = Math.min(
      Number(this.env.RELAY_CALL_TIMEOUT_MS) || RELAY_CALL_TIMEOUT_MS,
      RELAY_CALL_TIMEOUT_MS,
    )
    const callId = randomToken(12)
    const message = JSON.stringify({
      type: 'call',
      callId,
      name: req.name,
      args: req.args,
      agent: {name: req.agent.name.slice(0, 200)},
      timeoutMs,
    })
    if (message.length > RELAY_MAX_MESSAGE_LENGTH)
      return {
        siteId: att.siteId,
        result: failure('INVALID_ARGS', 'The arguments are too large.'),
      }

    const result = await new Promise<RelayToolResult>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(callId)
        resolve(
          failure(
            RELAY_ERRORS.timeout,
            'The tab did not answer in time. The call may still have run: check before repeating it.',
          ),
        )
      }, timeoutMs)
      this.pending.set(callId, {
        connId: att.connId,
        resolve,
        timer,
      })
      try {
        socket.send(message)
      } catch {
        clearTimeout(timer)
        this.pending.delete(callId)
        resolve(failure(RELAY_ERRORS.sessionGone, 'The tab closed.'))
      }
    })
    return {siteId: att.siteId, result}
  }

  /** Closes sockets that match every field given; how many. */
  private closeMatching(match: {
    authSessionId?: string
    siteId?: string
  }): number {
    const tag = match.authSessionId
      ? `a:${match.authSessionId}`
      : match.siteId
      ? `s:${match.siteId}`
      : undefined
    // No field, no sockets: never "everything".
    if (!tag) return 0
    let closed = 0
    for (const socket of this.state.getWebSockets(tag)) {
      const att = this.attachmentOf(socket)
      if (!att || att.closing) continue
      if (match.siteId && att.siteId !== match.siteId) continue
      if (match.authSessionId && att.authSessionId !== match.authSessionId)
        continue
      this.retire(socket, att, RELAY_CLOSE.notAllowed, 'Access ended')
      closed++
    }
    return closed
  }

  // --- Messages from tabs ---------------------------------------------------

  async webSocketMessage(socket: RelaySocket, data: string | ArrayBuffer) {
    if (data === RELAY_PING) {
      socket.send(RELAY_PONG)
      return
    }
    const att = this.live(socket)
    // Closing or expired: nothing it says counts any more.
    if (!att) return
    const message =
      typeof data === 'string' ? parseRelayTabMessage(data) : undefined
    if (!att || !message) {
      socket.close(RELAY_CLOSE.badMessage, 'Bad message')
      return
    }

    if (message.type === 'hello') {
      if (att.tabId) {
        socket.close(RELAY_CLOSE.badMessage, 'Already said hello')
        return
      }
      socket.serializeAttachment({...att, tabId: message.sessionId})
      await this.state.storage.put(
        infoKey(att.personId, message.sessionId),
        stored(message.info),
      )
      // The same tab, back again: the older socket goes, and only the calls
      // sent on it fail. This socket is already the tab, so the tab's info
      // isn't forgotten.
      for (const other of this.tabsOf(att.personId))
        if (
          other.att.tabId === message.sessionId &&
          other.att.connId !== att.connId
        )
          this.retire(other.socket, other.att, RELAY_CLOSE.replaced, 'Replaced')
      socket.send(JSON.stringify({type: 'welcome'}))
      return
    }

    if (!att.tabId) {
      socket.close(RELAY_CLOSE.badMessage, 'Say hello first')
      return
    }
    if (message.type === 'info') {
      await this.state.storage.put(
        infoKey(att.personId, att.tabId),
        stored(message.info),
      )
      return
    }
    // A result, and only from the tab the call went to.
    const call = this.pending.get(message.callId)
    if (call && call.connId === att.connId) {
      clearTimeout(call.timer)
      this.pending.delete(message.callId)
      call.resolve(message.result)
    }
  }

  async webSocketClose(socket: RelaySocket) {
    this.release(socket, this.attachmentOf(socket))
  }

  async webSocketError(socket: RelaySocket) {
    this.release(socket, this.attachmentOf(socket))
  }

  /** A socket is going: fail its calls and forget the tab unless it came back on another. */
  private release(socket: RelaySocket, att: Attachment | undefined) {
    if (!att?.tabId) return
    for (const [callId, call] of this.pending)
      if (call.connId === att.connId) {
        clearTimeout(call.timer)
        this.pending.delete(callId)
        call.resolve(
          failure(RELAY_ERRORS.sessionGone, 'The tab closed during the call.'),
        )
      }
    const stillOpen = this.tabsOf(att.personId).some(
      (t) => t.att.tabId === att.tabId && t.att.connId !== att.connId,
    )
    if (!stillOpen)
      void this.state.storage.delete(infoKey(att.personId, att.tabId))
  }
}
