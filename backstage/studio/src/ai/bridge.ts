// Studio's end of the MCP relay: long-polls the dev server for Claude's tool
// calls, runs them on the action layer and posts the results back.

import {Atom, prism, val} from '@unseenco/backstage/dataverse'
import type {
  BridgeCall,
  BridgeEventRequest,
  BridgePollRequest,
  BridgePollResponse,
  BridgeResultRequest,
  BridgeSessionInfo,
} from '@unseenco/backstage-shared/devServerProtocol'
import {
  devServerRequestHeaders,
  devServerStatus,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import type {DevServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getUserProjects} from './addresses'
import {AiCallRunner, describeCallForActivity} from './callRunner'
import type {AiActivity, AiCallResult} from './callRunner'
import type {AiToolResult} from './runTool'

export {describeCallForActivity}
export type {AiActivity}

export type BridgeTransport = {
  poll(
    body: BridgePollRequest,
    signal: AbortSignal,
  ): Promise<BridgePollResponse>
  result(body: BridgeResultRequest): Promise<void>
  event(body: BridgeEventRequest): Promise<void>
}

export type AiBridgeState = {
  /**
   * off: no connection to an agent (no dev server with a bridge, and no relay).
   * listening: polling for calls, or connected to the relay. disconnected: the
   * person turned it off. retrying: the last poll failed, or the relay dropped.
   * unreachable: this page's dev server had MCP on, and now doesn't answer.
   */
  status: 'off' | 'listening' | 'retrying' | 'disconnected' | 'unreachable'
  /**
   * The agent last heard from: its MCP client's name, as the dev server or the
   * relay reports it. Untrusted text: use `displayAgentName` to show it.
   */
  mcpClient?: {name: string; lastSeenAt: number}
  /** How the agent's calls arrive. */
  transport?: 'local' | 'relay'
  /** The last UI action or error, for the activity line. */
  activity?: AiActivity
}

export const aiBridgeState = new Atom<AiBridgeState>({status: 'off'})

export function setAiBridgeState(patch: Partial<AiBridgeState>) {
  aiBridgeState.set({...aiBridgeState.get(), ...patch})
}

/** Shared by both transports, so calls run one at a time whichever way they come. */
export const aiCallRunner = new AiCallRunner({
  onActivity: (activity) => setAiBridgeState({activity}),
})

export function randomId(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export class AiBridge {
  readonly sessionId: string
  private readonly runner: AiCallRunner
  private running = false
  private abort: AbortController | undefined
  private focusedAt = 0
  private readonly cleanups: Array<() => void> = []

  constructor(
    private readonly opts: {
      transport: BridgeTransport
      getInfo?: () => Omit<BridgeSessionInfo, 'focusedAt'>
      run?: (name: string, args: unknown) => Promise<AiToolResult>
      runner?: AiCallRunner
      /** Wait after a failed poll. */
      retryMs?: number
      sessionId?: string
    },
  ) {
    this.sessionId = opts.sessionId ?? randomId()
    this.runner =
      opts.runner ??
      (opts.run
        ? new AiCallRunner({
            run: opts.run,
            onActivity: (activity) => setAiBridgeState({activity}),
          })
        : aiCallRunner)
  }

  private info(): BridgeSessionInfo {
    const base = this.opts.getInfo?.() ?? defaultInfo()
    return {...base, focusedAt: this.focusedAt}
  }

  /** Runs one relayed call and posts its result. */
  async handleCall(call: BridgeCall): Promise<AiCallResult> {
    const result = await this.runner.run({name: call.name, args: call.args})
    await this.opts.transport
      .result({
        sessionId: this.sessionId,
        callId: call.id,
        result: result as AiToolResult,
      })
      .catch(() => {})
    return result
  }

  start() {
    if (this.running) return
    this.running = true
    if (typeof document !== 'undefined' && document.hasFocus()) {
      this.focusedAt = Date.now()
    }
    if (typeof window !== 'undefined') {
      const onFocus = () => {
        this.focusedAt = Date.now()
        void this.opts.transport
          .event({sessionId: this.sessionId, event: 'focus'})
          .catch(() => {})
      }
      const onHide = () => this.sendBye()
      window.addEventListener('focus', onFocus)
      window.addEventListener('pagehide', onHide)
      this.cleanups.push(() => {
        window.removeEventListener('focus', onFocus)
        window.removeEventListener('pagehide', onHide)
      })
    }
    setAiBridgeState({status: 'listening', transport: 'local'})
    void this.loop()
  }

  private sendBye() {
    void this.opts.transport
      .event({sessionId: this.sessionId, event: 'bye'})
      .catch(() => {})
  }

  /** Stops polling and tells the dev server this tab is gone. */
  stop(status: AiBridgeState['status'] = 'off') {
    if (!this.running) return
    this.running = false
    this.abort?.abort()
    for (const c of this.cleanups.splice(0)) c()
    this.sendBye()
    // The relay may have taken over; leave its state alone.
    if (aiBridgeState.get().transport !== 'relay') setAiBridgeState({status})
  }

  private async loop() {
    while (this.running) {
      this.abort = new AbortController()
      try {
        const res = await this.opts.transport.poll(
          {sessionId: this.sessionId, info: this.info()},
          this.abort.signal,
        )
        if (!this.running) return
        setAiBridgeState({status: 'listening', mcpClient: res.mcpClient})
        // In order: later calls may build on earlier ones.
        for (const call of res.calls) await this.handleCall(call)
      } catch {
        if (!this.running) return
        setAiBridgeState({status: 'retrying'})
        await new Promise((r) => setTimeout(r, this.opts.retryMs ?? 3000))
      }
    }
  }
}

function defaultInfo(): Omit<BridgeSessionInfo, 'focusedAt'> {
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

export function fetchBridgeTransport(baseUrl: string): BridgeTransport {
  const post = async (
    route: string,
    body: unknown,
    init: RequestInit = {},
  ): Promise<unknown> => {
    const res = await fetch(`${baseUrl}/bridge/${route}`, {
      method: 'POST',
      headers: devServerRequestHeaders({'content-type': 'application/json'}),
      body: JSON.stringify(body),
      cache: 'no-store',
      ...init,
    })
    if (!res.ok) throw new Error(`Bridge ${route}: ${res.status}`)
    return res.json()
  }
  return {
    poll: (body, signal) =>
      post('poll', body, {signal}) as Promise<BridgePollResponse>,
    result: async (body) => {
      await post('result', body)
    },
    event: async (body) => {
      await post('event', body, {keepalive: body.event === 'bye'})
    },
  }
}

/** Set by the person from the toolbar; lasts until the page reloads. */
export const aiBridgeDisconnected = new Atom<boolean>(false)

const LOCAL_MCP_KEY = 'backstage.ai.localMcp'

function readLocalMcp(): string | undefined {
  try {
    return localStorage.getItem(LOCAL_MCP_KEY) ?? undefined
  } catch {
    return undefined
  }
}

/**
 * The dev server that last had MCP on for this origin. Remembered, because once
 * the server is down nothing else says that MCP is on.
 */
export const localMcpServer = new Atom<string | undefined>(readLocalMcp())

export function setLocalMcpServer(url: string | undefined) {
  if (localMcpServer.get() === url) return
  localMcpServer.set(url)
  try {
    if (url) localStorage.setItem(LOCAL_MCP_KEY, url)
    else localStorage.removeItem(LOCAL_MCP_KEY)
  } catch {
    // Blocked storage: known until the page reloads.
  }
}

/**
 * Runs the bridge while a dev server with a bridge is connected and the person
 * hasn't disconnected Claude. Returns a stop function.
 */
export function startAiBridgeWhenConnected(): () => void {
  let bridge: AiBridge | undefined
  let url: string | undefined

  // onStale, not onChange: onChange waits on a ticker. Reading the prism in
  // update() re-arms it.
  const inputs = prism(() => ({
    status: val(devServerStatus.pointer) as DevServerStatus,
    disconnected: val(aiBridgeDisconnected.pointer),
    localMcp: val(localMcpServer.pointer),
  }))
  // While the server is being looked for, keep saying what was last known.
  const updateUnreachable = (
    server: DevServerStatus['state'],
    expected: boolean,
  ) => {
    if (server === 'checking') return
    const {status, transport} = aiBridgeState.get()
    if (server === 'absent' && expected && transport !== 'relay') {
      if (status !== 'unreachable') setAiBridgeState({status: 'unreachable'})
    } else if (status === 'unreachable') {
      setAiBridgeState({status: 'off'})
    }
  }
  const update = () => {
    const {status, disconnected, localMcp} = inputs.getValue()
    if (status.state === 'connected') {
      setLocalMcpServer(status.bridge ? status.url : undefined)
    }
    syncBridge(status, disconnected)
    updateUnreachable(status.state, localMcp !== undefined && !disconnected)
  }
  const syncBridge = (status: DevServerStatus, disconnected: boolean) => {
    const wanted =
      status.state === 'connected' && status.bridge && !disconnected
        ? status.url
        : undefined
    if (wanted === url) return
    bridge?.stop(disconnected ? 'disconnected' : 'off')
    bridge = undefined
    url = wanted
    if (url) {
      bridge = new AiBridge({transport: fetchBridgeTransport(url)})
      bridge.start()
    }
  }

  const unsubs = [inputs.onStale(update)]
  update()
  return () => {
    for (const u of unsubs) u()
    bridge?.stop()
  }
}
