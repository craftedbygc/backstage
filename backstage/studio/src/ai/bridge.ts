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
import {runTool, isAiActionLayerAvailable} from './runTool'
import type {AiToolResult} from './runTool'

export type BridgeTransport = {
  poll(
    body: BridgePollRequest,
    signal: AbortSignal,
  ): Promise<BridgePollResponse>
  result(body: BridgeResultRequest): Promise<void>
  event(body: BridgeEventRequest): Promise<void>
}

export type AiActivity = {text: string; kind: 'info' | 'error'; at: number}

export type AiBridgeState = {
  /**
   * off: no dev server with a bridge. listening: polling for calls.
   * disconnected: the person turned it off. retrying: the last poll failed.
   */
  status: 'off' | 'listening' | 'retrying' | 'disconnected'
  /** The MCP client the dev server last heard from. */
  mcpClient?: {name: string; lastSeenAt: number}
  /** The last UI action or error, for the activity line. */
  activity?: AiActivity
}

export const aiBridgeState = new Atom<AiBridgeState>({status: 'off'})

function setState(patch: Partial<AiBridgeState>) {
  aiBridgeState.set({...aiBridgeState.get(), ...patch})
}

function randomId(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function round(n: unknown): string {
  return typeof n === 'number' ? `${Math.round(n * 1000) / 1000}s` : ''
}

/**
 * One line about a call for the person, or undefined to stay quiet. Reads and
 * edits say nothing here: edits show in the preview bar.
 */
export function describeCallForActivity(
  call: BridgeCall,
  result: AiToolResult,
): AiActivity | undefined {
  const at = Date.now()
  if (!result.ok) {
    return {
      kind: 'error',
      at,
      text: `Claude's ${call.name} call failed: ${result.error.message}`,
    }
  }
  const args = (call.args ?? {}) as Record<string, unknown>
  switch (call.name) {
    case 'select': {
      const n = Array.isArray(args.objects) ? args.objects.length : 0
      return {
        kind: 'info',
        at,
        text:
          n === 0
            ? 'Claude cleared the selection'
            : `Claude selected ${n} object${n === 1 ? '' : 's'}`,
      }
    }
    case 'play':
      return {kind: 'info', at, text: 'Claude played the sequence'}
    case 'pause':
      return {kind: 'info', at, text: 'Claude paused the sequence'}
    case 'scrub':
      return {
        kind: 'info',
        at,
        text: `Claude moved the playhead to ${round(args.time)}`,
      }
    case 'discardPreview':
      return {kind: 'info', at, text: 'Claude discarded its preview'}
    default:
      return undefined
  }
}

export class AiBridge {
  readonly sessionId: string
  private running = false
  private abort: AbortController | undefined
  private focusedAt = 0
  private readonly cleanups: Array<() => void> = []

  constructor(
    private readonly opts: {
      transport: BridgeTransport
      getInfo?: () => Omit<BridgeSessionInfo, 'focusedAt'>
      run?: (name: string, args: unknown) => Promise<AiToolResult>
      /** Wait after a failed poll. */
      retryMs?: number
      sessionId?: string
    },
  ) {
    this.sessionId = opts.sessionId ?? randomId()
  }

  private info(): BridgeSessionInfo {
    const base = this.opts.getInfo?.() ?? defaultInfo()
    return {...base, focusedAt: this.focusedAt}
  }

  /** Runs one relayed call and posts its result. */
  async handleCall(call: BridgeCall): Promise<AiToolResult> {
    const run = this.opts.run ?? runTool
    const result = await run(call.name, call.args)
    await this.opts.transport
      .result({sessionId: this.sessionId, callId: call.id, result})
      .catch(() => {})
    const activity = describeCallForActivity(call, result)
    if (activity) setState({activity})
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
    setState({status: 'listening'})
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
    setState({status})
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
        setState({status: 'listening', mcpClient: res.mcpClient})
        // In order: later calls may build on earlier ones.
        for (const call of res.calls) await this.handleCall(call)
      } catch {
        if (!this.running) return
        setState({status: 'retrying'})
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

/**
 * Runs the bridge while a dev server with a bridge is connected, Studio isn't
 * Lite, and the person hasn't disconnected Claude. Returns a stop function.
 */
export function startAiBridgeWhenConnected(): () => void {
  if (!isAiActionLayerAvailable()) return () => {}
  let bridge: AiBridge | undefined
  let url: string | undefined

  // onStale, not onChange: onChange waits on a ticker. Reading the prism in
  // update() re-arms it.
  const inputs = prism(() => ({
    status: val(devServerStatus.pointer) as DevServerStatus,
    disconnected: val(aiBridgeDisconnected.pointer),
  }))
  const update = () => {
    const {status, disconnected} = inputs.getValue()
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
