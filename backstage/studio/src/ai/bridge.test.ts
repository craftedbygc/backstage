import type {
  BridgeEventRequest,
  BridgePollRequest,
  BridgePollResponse,
  BridgeResultRequest,
} from '@unseenco/backstage-shared/devServerProtocol'
import {AiBridge, aiBridgeState, describeCallForActivity} from './bridge'
import type {BridgeTransport} from './bridge'
import type {AiToolResult} from './runTool'

function fakeTransport(batches: BridgePollResponse[]) {
  const polls: BridgePollRequest[] = []
  const results: BridgeResultRequest[] = []
  const events: BridgeEventRequest[] = []
  const transport: BridgeTransport = {
    poll(body, signal) {
      polls.push(body)
      const next = batches.shift()
      if (next) return Promise.resolve(next)
      // Hang like a long poll until the bridge stops.
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(new Error('aborted'))),
      )
    },
    async result(body) {
      results.push(body)
    },
    async event(body) {
      events.push(body)
    },
  }
  return {transport, polls, results, events}
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('AiBridge', () => {
  test('runs relayed calls in order and posts each result', async () => {
    const fake = fakeTransport([
      {
        ok: true,
        calls: [
          {id: 'c1', name: 'listProjects', args: {}},
          {id: 'c2', name: 'scrub', args: {projectId: 'P', time: 1.5}},
        ],
        mcpClient: {name: 'claude-code', lastSeenAt: 1},
      },
    ])
    const ran: string[] = []
    const run = async (name: string): Promise<AiToolResult> => {
      ran.push(name)
      return {ok: true, result: {name}}
    }
    const bridge = new AiBridge({
      transport: fake.transport,
      run,
      sessionId: 's1',
      getInfo: () => ({pageUrl: 'http://localhost/', title: 't', projects: []}),
    })
    bridge.start()
    await flush()
    await flush()

    expect(ran).toEqual(['listProjects', 'scrub'])
    expect(fake.results).toEqual([
      {
        sessionId: 's1',
        callId: 'c1',
        result: {ok: true, result: {name: 'listProjects'}},
      },
      {
        sessionId: 's1',
        callId: 'c2',
        result: {ok: true, result: {name: 'scrub'}},
      },
    ])
    expect(fake.polls[0]).toMatchObject({
      sessionId: 's1',
      info: {pageUrl: 'http://localhost/', projects: []},
    })
    expect(aiBridgeState.get()).toMatchObject({
      status: 'listening',
      mcpClient: {name: 'claude-code'},
      activity: {kind: 'info', text: 'Claude moved the playhead to 1.5s'},
    })

    bridge.stop()
    await flush()
    expect(fake.events).toContainEqual({sessionId: 's1', event: 'bye'})
    expect(aiBridgeState.get().status).toBe('off')
  })

  test('retries after a failed poll', async () => {
    let n = 0
    const transport: BridgeTransport = {
      poll: (_body, signal) => {
        n++
        if (n === 1) return Promise.reject(new Error('down'))
        return new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(new Error('aborted'))),
        )
      },
      result: async () => {},
      event: async () => {},
    }
    const bridge = new AiBridge({
      transport,
      retryMs: 1,
      getInfo: () => ({pageUrl: '', title: '', projects: []}),
    })
    bridge.start()
    await flush()
    expect(aiBridgeState.get().status).toBe('retrying')
    await new Promise((r) => setTimeout(r, 10))
    expect(n).toBe(2)
    bridge.stop()
  })

  test('activity stays quiet for reads and edits, speaks for UI and errors', () => {
    const ok: AiToolResult = {ok: true, result: null}
    const call = (name: string, args: unknown = {}) => ({id: 'x', name, args})
    expect(describeCallForActivity(call('describeProject'), ok)).toBeUndefined()
    expect(describeCallForActivity(call('animateProp'), ok)).toBeUndefined()
    expect(describeCallForActivity(call('play'), ok)?.text).toBe(
      'Claude played the sequence',
    )
    expect(
      describeCallForActivity(call('describeProject'), {
        ok: false,
        error: {code: 'PROJECT_NOT_FOUND', message: 'No project "X"'},
      }),
    ).toMatchObject({
      kind: 'error',
      text: expect.stringContaining('No project'),
    })
  })
})
