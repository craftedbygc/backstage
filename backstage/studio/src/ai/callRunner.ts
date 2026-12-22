// Runs the calls an agent sends, whichever way they arrive (the dev server's
// long poll or the hosted relay): one at a time in arrival order, because later
// calls may build on earlier ones, with one activity line for the person.

import {runTool} from './runTool'
import type {AiToolResult} from './runTool'

/** A tool's result, or an error the runner itself makes (`TIMEOUT`). */
export type AiCallResult =
  | AiToolResult
  | {
      ok: false
      error: {code: string; message: string; path?: string; hint?: string}
    }

export type AiActivity = {text: string; kind: 'info' | 'error'; at: number}

/** What an agent asked for. */
export type AgentCall = {
  name: string
  args: unknown
  /**
   * The agent's own name. Self-reported, so it's untrusted text: show it, never
   * act on it.
   */
  agentName?: string
}

const DEFAULT_AGENT = 'Claude'
const MAX_NAME = 40

/**
 * An agent's name made fit to show: one short line without control or
 * direction-changing characters. Empty names become `fallback`.
 */
export function displayAgentName(
  name: string | undefined,
  fallback = DEFAULT_AGENT,
): string {
  const clean = (name ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(
      /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return fallback
  return clean.length > MAX_NAME ? `${clean.slice(0, MAX_NAME - 1)}…` : clean
}

function round(n: unknown): string {
  return typeof n === 'number' ? `${Math.round(n * 1000) / 1000}s` : ''
}

/**
 * One line about a call for the person, or undefined to stay quiet. Reads and
 * edits say nothing here: edits show in the preview bar.
 */
export function describeCallForActivity(
  call: {name: string; args?: unknown},
  result: AiCallResult,
  agentName?: string,
): AiActivity | undefined {
  const at = Date.now()
  const who = displayAgentName(agentName)
  if (!result.ok) {
    return {
      kind: 'error',
      at,
      text: `${who}'s ${call.name} call failed: ${result.error.message}`,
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
            ? `${who} cleared the selection`
            : `${who} selected ${n} object${n === 1 ? '' : 's'}`,
      }
    }
    case 'play':
      return {kind: 'info', at, text: `${who} played the sequence`}
    case 'pause':
      return {kind: 'info', at, text: `${who} paused the sequence`}
    case 'scrub':
      return {
        kind: 'info',
        at,
        text: `${who} moved the playhead to ${round(args.time)}`,
      }
    case 'screenshot':
      return {kind: 'info', at, text: `${who} took a screenshot of the page`}
    case 'discardPreview':
      return {kind: 'info', at, text: `${who} discarded its preview`}
    default:
      return undefined
  }
}

export type AiCallRunnerOptions = {
  run?: (name: string, args: unknown) => Promise<AiToolResult>
  /** Told about the activity line after each call. */
  onActivity?: (activity: AiActivity) => void
  now?: () => number
}

export class AiCallRunner {
  private tail: Promise<unknown> = Promise.resolve()

  constructor(private readonly opts: AiCallRunnerOptions = {}) {}

  /**
   * Runs `call` after the calls before it. A call whose `deadlineAt` (ms,
   * this page's clock) has passed isn't started: the caller has given up on it
   * and its edit would arrive unannounced.
   */
  run(
    call: AgentCall,
    opts: {deadlineAt?: number} = {},
  ): Promise<AiCallResult> {
    const result = this.tail.then(() => this.execute(call, opts.deadlineAt))
    this.tail = result.catch(() => {})
    return result
  }

  private async execute(
    call: AgentCall,
    deadlineAt: number | undefined,
  ): Promise<AiCallResult> {
    const now = this.opts.now ?? Date.now
    if (deadlineAt !== undefined && now() >= deadlineAt) {
      return {
        ok: false,
        error: {
          code: 'TIMEOUT',
          message: 'The call was not started: its time ran out first.',
        },
      }
    }
    const run = this.opts.run ?? runTool
    const result = await run(call.name, call.args)
    const activity = describeCallForActivity(call, result, call.agentName)
    if (activity) this.opts.onActivity?.(activity)
    return result
  }
}
