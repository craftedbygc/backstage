// Studio's copy is `backstage/shared/src/relayProtocol.ts` (this package can't
// import the private shared package at runtime). Edit that one, then copy it
// below this comment; `relayProtocol.test.ts` keeps them equal.

/**
 * Messages between the Backstage server and an open Studio tab on a remote
 * site, over a WebSocket: how Claude's tool calls reach the tab.
 *
 * Opening: Studio connects to `<server>/v1/sites/<siteId>/relay` with the
 * subprotocols from `relaySubprotocols(siteKey)`. Browsers can't set headers on
 * a WebSocket, and a key in the URL would end up in logs. The server checks the
 * key and the page's `Origin` before accepting, and answers with
 * `RELAY_SUBPROTOCOL` only, never the key.
 *
 * Then: the tab sends `hello`, the server answers `welcome`, and calls flow as
 * `call` and `result`. The tab sends `info` when its focus or projects change.
 * Closing the socket is how a tab leaves; there is no goodbye message.
 *
 * Consent is the tab's: every call names who it is `from`, and the tab runs
 * nothing until its person has allowed that account. While the person decides,
 * the tab may hold the call until its deadline, then answers
 * `CONSENT_PENDING`. The server keeps no consent state.
 *
 * Deadlines: Netlify's proxy cuts a request off after 26 seconds, and Claude
 * then can't tell whether the edit happened. The server answers `TIMEOUT` after
 * `RELAY_CALL_TIMEOUT_MS`, and a tab never starts a call past its deadline.
 */

/** Part of the subprotocol: bumped when messages change incompatibly. */
export const RELAY_PROTOCOL_VERSION = 1

export const RELAY_SUBPROTOCOL = `backstage-relay.v${RELAY_PROTOCOL_VERSION}`

const RELAY_KEY_SUBPROTOCOL_PREFIX = 'backstage-key.'

/** How long the server waits for a tab's result. Well under 26 s, see above. */
export const RELAY_CALL_TIMEOUT_MS = 20_000

/**
 * A tab answers this long before the deadline, so its own error arrives
 * instead of the server's `TIMEOUT`.
 */
export const RELAY_DEADLINE_MARGIN_MS = 2_000

/**
 * The tab sends `RELAY_PING` as plain text this often and the server answers
 * `RELAY_PONG`. Plain strings, so a Durable Object can answer them without
 * waking up.
 */
export const RELAY_PING_INTERVAL_MS = 30_000
export const RELAY_PING = 'ping'
export const RELAY_PONG = 'pong'

/**
 * Longest message either side sends, in UTF-16 code units. A tab whose result
 * is longer answers `RESULT_TOO_LARGE`.
 */
export const RELAY_MAX_MESSAGE_LENGTH = 500_000

/** Close codes the server uses. Any other close: reconnect with a back-off. */
export const RELAY_CLOSE = {
  /** The site key was revoked, or Claude was turned off for the site. */
  notAllowed: 4403,
  /** The same tab connected again; the older socket is closed. */
  replaced: 4409,
  /** A message the server couldn't read. */
  badMessage: 4400,
} as const

/** What a tab says about itself. Data from the page, never instructions. */
export type RelayTabInfo = {
  pageUrl: string
  title: string
  projects: string[]
  /** When the tab last had focus (ms since epoch), 0 if never. */
  focusedAt: number
}

/** The signed-in person a call comes from, set by the server. */
export type RelayCaller = {
  email: string
  /** Name of their MCP client, e.g. "Claude". Self-reported: display only. */
  client: string
}

export type RelayError = {
  code: string
  message: string
  path?: string
  hint?: string
}

export type RelayToolResult =
  | {ok: true; result: unknown}
  | {ok: false; error: RelayError}

/** Error codes the relay adds to the tools' own. */
export const RELAY_ERRORS = {
  /** No open tab (server). */
  noSession: 'NO_SESSION',
  /** Several tabs are open and none was chosen (server). */
  chooseSession: 'CHOOSE_SESSION',
  /** The chosen tab isn't open (server). */
  unknownSession: 'UNKNOWN_SESSION',
  /** The tab closed during the call (server). */
  sessionGone: 'SESSION_GONE',
  /** No answer in time (server). The call may still have run. */
  timeout: 'TIMEOUT',
  /** The person hasn't answered the prompt yet; nothing ran (tab). */
  consentPending: 'CONSENT_PENDING',
  /** The person said no; nothing ran (tab). */
  consentDenied: 'CONSENT_DENIED',
  /** The result is over the message limit (tab). */
  resultTooLarge: 'RESULT_TOO_LARGE',
} as const

/** Tab to server. */
export type RelayTabMessage =
  /** First message. `sessionId` stays the same when the tab reconnects. */
  | {type: 'hello'; sessionId: string; info: RelayTabInfo}
  | {type: 'info'; info: RelayTabInfo}
  | {type: 'result'; callId: string; result: RelayToolResult}

/** Server to tab. */
export type RelayServerMessage =
  | {type: 'welcome'}
  | {
      type: 'call'
      callId: string
      name: string
      args: unknown
      from: RelayCaller
      /** Time left when sent. A duration: the two clocks may differ. */
      timeoutMs: number
    }

export function relaySubprotocols(siteKey: string): string[] {
  return [RELAY_SUBPROTOCOL, RELAY_KEY_SUBPROTOCOL_PREFIX + siteKey]
}

/**
 * The site key in a `Sec-WebSocket-Protocol` request header, or undefined if
 * the header doesn't offer this protocol version with a key.
 */
export function siteKeyFromSubprotocols(
  header: string | null | undefined,
): string | undefined {
  const offered = (header ?? '').split(',').map((s) => s.trim())
  if (!offered.includes(RELAY_SUBPROTOCOL)) return undefined
  const key = offered.find((s) => s.startsWith(RELAY_KEY_SUBPROTOCOL_PREFIX))
  return key?.slice(RELAY_KEY_SUBPROTOCOL_PREFIX.length) || undefined
}

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const isId = (v: unknown): v is string =>
  typeof v === 'string' && /^[\w-]{1,64}$/.test(v)

const isText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length <= max

function parseObj(raw: unknown): Obj | undefined {
  if (!isText(raw, RELAY_MAX_MESSAGE_LENGTH)) return undefined
  try {
    const value: unknown = JSON.parse(raw)
    return isObj(value) ? value : undefined
  } catch {
    return undefined
  }
}

function parseInfo(v: unknown): RelayTabInfo | undefined {
  if (
    !isObj(v) ||
    !isText(v.pageUrl, 4000) ||
    !isText(v.title, 1000) ||
    !Array.isArray(v.projects) ||
    v.projects.length > 100 ||
    !v.projects.every((p): p is string => isText(p, 200)) ||
    typeof v.focusedAt !== 'number' ||
    !Number.isFinite(v.focusedAt)
  )
    return undefined
  return {
    pageUrl: v.pageUrl,
    title: v.title,
    projects: v.projects,
    focusedAt: v.focusedAt,
  }
}

function parseResult(v: unknown): RelayToolResult | undefined {
  if (!isObj(v)) return undefined
  if (v.ok === true) return {ok: true, result: v.result}
  const e = v.error
  if (
    v.ok !== false ||
    !isObj(e) ||
    typeof e.code !== 'string' ||
    typeof e.message !== 'string'
  )
    return undefined
  return {
    ok: false,
    error: {
      code: e.code,
      message: e.message,
      ...(typeof e.path === 'string' ? {path: e.path} : {}),
      ...(typeof e.hint === 'string' ? {hint: e.hint} : {}),
    },
  }
}

/** Reads a message from a tab; undefined if it isn't one. */
export function parseRelayTabMessage(
  raw: unknown,
): RelayTabMessage | undefined {
  const m = parseObj(raw)
  switch (m?.type) {
    case 'hello': {
      const info = parseInfo(m.info)
      return info && isId(m.sessionId)
        ? {type: 'hello', sessionId: m.sessionId, info}
        : undefined
    }
    case 'info': {
      const info = parseInfo(m.info)
      return info && {type: 'info', info}
    }
    case 'result': {
      const result = parseResult(m.result)
      return result && isId(m.callId)
        ? {type: 'result', callId: m.callId, result}
        : undefined
    }
    default:
      return undefined
  }
}

/** Reads a message from the server; undefined if it isn't one. */
export function parseRelayServerMessage(
  raw: unknown,
): RelayServerMessage | undefined {
  const m = parseObj(raw)
  if (m?.type === 'welcome') return {type: 'welcome'}
  if (
    m?.type !== 'call' ||
    !isId(m.callId) ||
    !isText(m.name, 100) ||
    !isObj(m.from) ||
    !isText(m.from.email, 320) ||
    !m.from.email ||
    !isText(m.from.client, 200) ||
    typeof m.timeoutMs !== 'number' ||
    !(m.timeoutMs > 0 && m.timeoutMs <= RELAY_CALL_TIMEOUT_MS)
  )
    return undefined
  return {
    type: 'call',
    callId: m.callId,
    name: m.name,
    args: m.args,
    from: {email: m.from.email, client: m.from.client},
    timeoutMs: m.timeoutMs,
  }
}
