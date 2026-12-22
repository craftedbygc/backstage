import crypto from 'crypto'
import {DEV_SERVER_BRIDGE_POLL_MS} from './protocol'
import type {BridgeCall, BridgeSessionInfo, BridgeToolResult} from './protocol'

export type RelayTimings = {
  /** A relayed call with no answer after this fails. Default 20 s. */
  callTimeoutMs: number
  /** How long a poll is held open. Default 25 s. */
  pollWaitMs: number
  /** A tab that hasn't polled for this long is gone. Default 35 s. */
  sessionTtlMs: number
}

export const DEFAULT_RELAY_TIMINGS: RelayTimings = {
  callTimeoutMs: 20_000,
  pollWaitMs: DEV_SERVER_BRIDGE_POLL_MS,
  sessionTtlMs: DEV_SERVER_BRIDGE_POLL_MS + 10_000,
}

export class RelayError extends Error {
  constructor(
    readonly code:
      | 'NO_SESSION'
      | 'TIMEOUT'
      | 'SESSION_GONE'
      | 'UNKNOWN_SESSION',
    message: string,
  ) {
    super(message)
  }
}

type Pending = {
  resolve: (r: BridgeToolResult) => void
  reject: (e: RelayError) => void
  timer: ReturnType<typeof setTimeout>
}

type Session = {
  id: string
  info: BridgeSessionInfo
  lastSeenAt: number
  queue: BridgeCall[]
  waiter?: {
    resolve: (calls: BridgeCall[]) => void
    timer: ReturnType<typeof setTimeout>
  }
  pending: Map<string, Pending>
}

export type SessionSummary = {
  sessionId: string
  pageUrl: string
  title: string
  projects: string[]
  focusedAt: number
  selected: boolean
}

/**
 * Relays tool calls from the MCP endpoint to Studio tabs. Tabs long-poll for
 * calls and post results back; a call goes to the tab Claude chose with
 * useSession, else the most recently focused one.
 */
export class BridgeRelay {
  private readonly sessions = new Map<string, Session>()
  private selectedId: string | undefined
  private readonly t: RelayTimings
  mcpClient: {name: string; lastSeenAt: number} | undefined

  constructor(
    timings: Partial<RelayTimings> = {},
    private readonly now: () => number = Date.now,
  ) {
    this.t = {...DEFAULT_RELAY_TIMINGS, ...timings}
  }

  noteMcpClient(name: string) {
    this.mcpClient = {name, lastSeenAt: this.now()}
  }

  private alive(s: Session): boolean {
    return !!s.waiter || this.now() - s.lastSeenAt <= this.t.sessionTtlMs
  }

  /** Drops tabs that stopped polling and fails their calls. */
  private sweep() {
    for (const s of [...this.sessions.values()]) {
      if (!this.alive(s)) this.drop(s, 'The Studio tab went away.')
    }
  }

  private drop(s: Session, message: string) {
    this.sessions.delete(s.id)
    if (s.waiter) {
      clearTimeout(s.waiter.timer)
      s.waiter.resolve([])
    }
    for (const p of s.pending.values()) {
      clearTimeout(p.timer)
      p.reject(new RelayError('SESSION_GONE', message))
    }
    if (this.selectedId === s.id) this.selectedId = undefined
  }

  /** A tab asks for calls; resolves with some, or none after the wait. */
  poll(sessionId: string, info: BridgeSessionInfo): Promise<BridgeCall[]> {
    this.sweep()
    let s = this.sessions.get(sessionId)
    if (!s) {
      s = {
        id: sessionId,
        info,
        lastSeenAt: this.now(),
        queue: [],
        pending: new Map(),
      }
      this.sessions.set(sessionId, s)
    }
    s.info = info
    s.lastSeenAt = this.now()
    if (s.waiter) {
      // A newer poll from the same tab replaces the old one.
      clearTimeout(s.waiter.timer)
      s.waiter.resolve([])
      s.waiter = undefined
    }
    if (s.queue.length > 0) {
      const calls = s.queue
      s.queue = []
      return Promise.resolve(calls)
    }
    const session = s
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (session.waiter?.timer === timer) session.waiter = undefined
        session.lastSeenAt = this.now()
        resolve([])
      }, this.t.pollWaitMs)
      session.waiter = {resolve, timer}
    })
  }

  /** A tab answers a call. Returns false for an unknown call. */
  result(sessionId: string, callId: string, result: BridgeToolResult): boolean {
    const s = this.sessions.get(sessionId)
    const p = s?.pending.get(callId)
    if (!s || !p) return false
    s.lastSeenAt = this.now()
    s.pending.delete(callId)
    clearTimeout(p.timer)
    p.resolve(result)
    return true
  }

  event(sessionId: string, event: 'focus' | 'bye') {
    const s = this.sessions.get(sessionId)
    if (!s) return
    if (event === 'bye')
      this.drop(s, 'The Studio tab was closed or disconnected.')
    else {
      s.info = {...s.info, focusedAt: this.now()}
      s.lastSeenAt = this.now()
    }
  }

  listSessions(): SessionSummary[] {
    this.sweep()
    const target = this.target()
    return [...this.sessions.values()]
      .sort((a, b) => b.info.focusedAt - a.info.focusedAt)
      .map((s) => ({
        sessionId: s.id,
        pageUrl: s.info.pageUrl,
        title: s.info.title,
        projects: s.info.projects,
        focusedAt: s.info.focusedAt,
        selected: s === target,
      }))
  }

  useSession(sessionId: string) {
    this.sweep()
    if (!this.sessions.has(sessionId)) {
      throw new RelayError(
        'UNKNOWN_SESSION',
        `No open Studio tab "${sessionId}". Call listSessions for the open ones.`,
      )
    }
    this.selectedId = sessionId
  }

  /** The chosen tab, else the most recently focused (then most recent) one. */
  private target(): Session | undefined {
    if (this.selectedId) {
      const s = this.sessions.get(this.selectedId)
      if (s) return s
    }
    let best: Session | undefined
    for (const s of this.sessions.values()) {
      if (
        !best ||
        s.info.focusedAt > best.info.focusedAt ||
        (s.info.focusedAt === best.info.focusedAt &&
          s.lastSeenAt > best.lastSeenAt)
      ) {
        best = s
      }
    }
    return best
  }

  /** Relays a call to a tab and waits for its answer. */
  call(name: string, args: unknown): Promise<BridgeToolResult> {
    this.sweep()
    const s = this.target()
    if (!s) {
      return Promise.reject(
        new RelayError(
          'NO_SESSION',
          'No Studio tab is connected. Open the page with Studio, then try again.',
        ),
      )
    }
    const call: BridgeCall = {
      id: crypto.randomBytes(12).toString('hex'),
      name,
      args,
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        s.pending.delete(call.id)
        s.queue = s.queue.filter((c) => c.id !== call.id)
        reject(
          new RelayError(
            'TIMEOUT',
            `The Studio tab didn't answer within ${Math.round(
              this.t.callTimeoutMs / 1000,
            )} s. Is the page open and visible?`,
          ),
        )
      }, this.t.callTimeoutMs)
      s.pending.set(call.id, {resolve, reject, timer})
      if (s.waiter) {
        const w = s.waiter
        s.waiter = undefined
        clearTimeout(w.timer)
        w.resolve([call])
      } else {
        s.queue.push(call)
      }
    })
  }

  /** Fails everything and releases held polls, e.g. when the server stops. */
  close() {
    for (const s of [...this.sessions.values()]) {
      this.drop(s, 'The dev server stopped.')
    }
  }
}
