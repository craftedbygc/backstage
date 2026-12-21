import {
  RELAY_CALL_TIMEOUT_MS,
  RELAY_CLOSE,
  RELAY_MAX_MESSAGE_LENGTH,
  RELAY_PING,
  RELAY_PING_INTERVAL_MS,
  RELAY_SUBPROTOCOL,
} from '@unseenco/backstage-shared/relayProtocol'
import {aiBridgeState, setAiBridgeState} from './bridge'
import {AiCallRunner, displayAgentName} from './callRunner'
import {fitResult, relayUrl, RelayClient} from './relay'
import type {RelaySocket} from './relay'
import type {AiToolResult} from './runTool'

class FakeSocket implements RelaySocket {
  readyState = 0
  onopen: RelaySocket['onopen'] = null
  onmessage: RelaySocket['onmessage'] = null
  onclose: RelaySocket['onclose'] = null
  onerror: RelaySocket['onerror'] = null
  sent: string[] = []
  closedWith: number | undefined
  constructor(readonly url: string, readonly protocols: string[]) {}
  send(data: string) {
    this.sent.push(data)
  }
  close(code = 1005) {
    this.closedWith = code
    this.readyState = 3
    this.onclose?.({code})
  }
  // Server side.
  open() {
    this.readyState = 1
    this.onopen?.({})
  }
  say(message: unknown) {
    this.onmessage?.({
      data: typeof message === 'string' ? message : JSON.stringify(message),
    })
  }
  drop(code: number) {
    this.readyState = 3
    this.onclose?.({code})
  }
  messages() {
    return this.sent.filter((s) => s !== RELAY_PING).map((s) => JSON.parse(s))
  }
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

const call = (id: string, name = 'listProjects', over = {}) => ({
  type: 'call',
  callId: id,
  name,
  args: {},
  agent: {name: 'Some Agent'},
  timeoutMs: 20_000,
  ...over,
})

function setup(
  over: {
    run?: (name: string, args: unknown) => Promise<AiToolResult>
    onNotAllowed?: () => void
  } = {},
) {
  const sockets: FakeSocket[] = []
  const ran: string[] = []
  let now = 1_000_000
  const runner = new AiCallRunner({
    run:
      over.run ??
      (async (name) => {
        ran.push(name)
        return {ok: true, result: {name}}
      }),
    onActivity: (activity) => setAiBridgeState({activity}),
    now: () => now,
  })
  const client = new RelayClient({
    url: 'wss://server.example/v1/sites/s/relay',
    session: 'bs_user_a_secret',
    sessionId: 'tab1',
    runner,
    getInfo: () => ({pageUrl: 'https://site/', title: 'T', projects: ['P']}),
    createSocket: (url, protocols) => {
      const s = new FakeSocket(url, protocols)
      sockets.push(s)
      return s
    },
    now: () => now,
    random: () => 1,
    baseBackoffMs: 1000,
    maxBackoffMs: 8000,
    onNotAllowed: over.onNotAllowed,
  })
  return {
    client,
    sockets,
    ran,
    advance: (ms: number) => (now += ms),
    last: () => sockets[sockets.length - 1],
  }
}

beforeEach(() => {
  jest.useFakeTimers()
  aiBridgeState.set({status: 'off'})
})
afterEach(() => jest.useRealTimers())

describe('RelayClient', () => {
  test('connects with the subprotocols, says hello, and listens after welcome', () => {
    const t = setup()
    t.client.start()
    const s = t.last()
    // The session goes in the subprotocols, never the URL.
    expect(s.url).not.toContain('bs_user_')
    expect(s.protocols).toEqual([
      RELAY_SUBPROTOCOL,
      'backstage-session.bs_user_a_secret',
    ])
    s.open()
    expect(s.messages()).toEqual([
      {
        type: 'hello',
        sessionId: 'tab1',
        info: {
          pageUrl: 'https://site/',
          title: 'T',
          projects: ['P'],
          focusedAt: 0,
        },
      },
    ])
    expect(aiBridgeState.get().status).toBe('retrying')
    s.say({type: 'welcome'})
    expect(aiBridgeState.get()).toMatchObject({
      status: 'listening',
      transport: 'relay',
    })
    t.client.stop()
  })

  test('runs calls in order and answers each', async () => {
    const t = setup()
    t.client.start()
    const s = t.last()
    s.open()
    s.say({type: 'welcome'})
    s.say(call('c1', 'listProjects'))
    s.say(call('c2', 'scrub', {args: {time: 1.5}}))
    await flush()
    expect(t.ran).toEqual(['listProjects', 'scrub'])
    expect(s.messages().slice(1)).toEqual([
      {
        type: 'result',
        callId: 'c1',
        result: {ok: true, result: {name: 'listProjects'}},
      },
      {
        type: 'result',
        callId: 'c2',
        result: {ok: true, result: {name: 'scrub'}},
      },
    ])
    // The agent's own name is kept for the toolbar and the activity line.
    expect(aiBridgeState.get().mcpClient?.name).toBe('Some Agent')
    expect(aiBridgeState.get().activity?.text).toBe(
      'Some Agent moved the playhead to 1.5s',
    )
    t.client.stop()
  })

  test('never starts a call past its deadline', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const ran: string[] = []
    const t = setup({
      run: async (name) => {
        ran.push(name)
        if (name === 'slow') await gate
        return {ok: true, result: null}
      },
    })
    t.client.start()
    const s = t.last()
    s.open()
    s.say(call('c1', 'slow'))
    s.say(call('c2', 'late', {timeoutMs: 1000}))
    await flush()
    // The second call waited behind the first, past its deadline.
    t.advance(5000)
    release()
    await flush()
    expect(ran).toEqual(['slow'])
    expect(
      s
        .messages()
        .map((m) => m.callId)
        .filter(Boolean),
    ).toEqual(['c1'])
    t.client.stop()
  })

  test('answers RESULT_TOO_LARGE when a result exceeds the limit', async () => {
    const t = setup({
      run: async () => ({
        ok: true,
        result: {text: 'x'.repeat(RELAY_MAX_MESSAGE_LENGTH)},
      }),
    })
    t.client.start()
    const s = t.last()
    s.open()
    s.say(call('c1'))
    await flush()
    const result = s.messages().find((m) => m.type === 'result')
    expect(result.result).toMatchObject({
      ok: false,
      error: {code: 'RESULT_TOO_LARGE'},
    })
    expect(s.sent.every((m) => m.length <= RELAY_MAX_MESSAGE_LENGTH)).toBe(true)
    t.client.stop()
  })

  test('ignores bad messages and pongs', async () => {
    const t = setup()
    t.client.start()
    const s = t.last()
    s.open()
    s.say('pong')
    s.say('not json')
    s.say({type: 'nope'})
    s.say({type: 'call', callId: 'c1'})
    s.say(call('c2', 'x', {timeoutMs: RELAY_CALL_TIMEOUT_MS + 1}))
    s.onmessage?.({data: 42})
    await flush()
    expect(t.ran).toEqual([])
    expect(s.messages()).toHaveLength(1)
    expect(t.sockets).toHaveLength(1)
    t.client.stop()
  })

  test('pings on an interval', () => {
    const t = setup()
    t.client.start()
    const s = t.last()
    s.open()
    s.say({type: 'welcome'})
    t.advance(RELAY_PING_INTERVAL_MS)
    jest.advanceTimersByTime(RELAY_PING_INTERVAL_MS)
    expect(s.sent).toContain(RELAY_PING)
    t.client.stop()
  })

  test('reconnects with a growing back-off, and starts over after a welcome', () => {
    const t = setup()
    t.client.start()
    t.last().open()
    t.last().say({type: 'welcome'})
    t.last().drop(1006)
    expect(aiBridgeState.get().status).toBe('retrying')
    expect(t.sockets).toHaveLength(1)
    jest.advanceTimersByTime(999)
    expect(t.sockets).toHaveLength(1)
    jest.advanceTimersByTime(1)
    expect(t.sockets).toHaveLength(2)
    // Fails before a welcome: the wait doubles.
    t.last().drop(1006)
    jest.advanceTimersByTime(1999)
    expect(t.sockets).toHaveLength(2)
    jest.advanceTimersByTime(1)
    expect(t.sockets).toHaveLength(3)
    t.last().drop(1006)
    jest.advanceTimersByTime(4000)
    expect(t.sockets).toHaveLength(4)
    // The cap.
    for (let i = 0; i < 4; i++) {
      t.last().drop(1006)
      jest.advanceTimersByTime(8000)
    }
    expect(t.sockets).toHaveLength(8)
    // Welcome resets it.
    t.last().open()
    t.last().say({type: 'welcome'})
    t.last().drop(1006)
    jest.advanceTimersByTime(1000)
    expect(t.sockets).toHaveLength(9)
    // The hello keeps the tab's id on every connection.
    t.last().open()
    expect(t.last().messages()[0]).toMatchObject({sessionId: 'tab1'})
    t.client.stop()
  })

  test('jitter shortens the wait', () => {
    const sockets: FakeSocket[] = []
    const client = new RelayClient({
      url: 'wss://x/relay',
      session: 'bs_user_a_b',
      createSocket: (u, p) => (
        sockets.push(new FakeSocket(u, p)), sockets[sockets.length - 1]
      ),
      getInfo: () => ({pageUrl: '', title: '', projects: []}),
      random: () => 0,
      baseBackoffMs: 1000,
    })
    client.start()
    sockets[0].drop(1006)
    jest.advanceTimersByTime(500)
    expect(sockets).toHaveLength(2)
    client.stop()
  })

  test("doesn't reconnect after notAllowed, and says so", () => {
    const onNotAllowed = jest.fn()
    const t = setup({onNotAllowed})
    t.client.start()
    t.last().open()
    t.last().drop(RELAY_CLOSE.notAllowed)
    jest.advanceTimersByTime(60_000)
    expect(t.sockets).toHaveLength(1)
    expect(onNotAllowed).toHaveBeenCalledTimes(1)
    expect(aiBridgeState.get().status).toBe('off')
  })

  test("doesn't fight another socket of the same tab (replaced)", () => {
    const t = setup()
    t.client.start()
    t.last().open()
    t.last().drop(RELAY_CLOSE.replaced)
    jest.advanceTimersByTime(60_000)
    expect(t.sockets).toHaveLength(1)
  })

  test('reconnects after a badMessage close, with a back-off', () => {
    const t = setup()
    t.client.start()
    t.last().open()
    t.last().drop(RELAY_CLOSE.badMessage)
    jest.advanceTimersByTime(1000)
    expect(t.sockets).toHaveLength(2)
    t.client.stop()
  })

  test('stop closes the socket and stays stopped', () => {
    const t = setup()
    t.client.start()
    const s = t.last()
    s.open()
    t.client.stop('disconnected')
    expect(s.closedWith).toBe(1000)
    expect(aiBridgeState.get().status).toBe('disconnected')
    jest.advanceTimersByTime(60_000)
    expect(t.sockets).toHaveLength(1)
  })

  test('sends info when the projects change, not when they do not', () => {
    const t = setup()
    t.client.start()
    const s = t.last()
    s.open()
    t.client.sendInfoIfChanged('P')
    t.client.sendInfoIfChanged('P')
    t.client.sendInfoIfChanged('P\nQ')
    expect(s.messages().filter((m) => m.type === 'info')).toHaveLength(2)
    t.client.stop()
  })

  test('a dead connection is closed and retried', () => {
    const t = setup()
    t.client.start()
    const s = t.last()
    s.open()
    t.advance(RELAY_PING_INTERVAL_MS * 3)
    jest.advanceTimersByTime(RELAY_PING_INTERVAL_MS)
    expect(s.closedWith).toBeDefined()
    jest.advanceTimersByTime(1000)
    expect(t.sockets).toHaveLength(2)
    t.client.stop()
  })
})

describe('helpers', () => {
  test('relayUrl', () => {
    expect(relayUrl('https://h.example/v1', 'my site')).toBe(
      'wss://h.example/v1/sites/my%20site/relay',
    )
    expect(relayUrl('http://localhost:8787/v1/', 's')).toBe(
      'ws://localhost:8787/v1/sites/s/relay',
    )
  })

  test('fitResult keeps small results', () => {
    const ok = {ok: true as const, result: {a: 1}}
    expect(fitResult('c', ok)).toBe(ok)
  })

  test('agent names are shown as one short plain line', () => {
    expect(displayAgentName('  Claude\n\u202eevil  ')).toBe('Claude evil')
    expect(displayAgentName('x'.repeat(100)).length).toBe(40)
    expect(displayAgentName('')).toBe('Claude')
  })
})
