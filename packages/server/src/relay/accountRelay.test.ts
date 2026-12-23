import {AccountRelay} from './accountRelay'
import type {RelayEnv, RelaySocket, RelayState} from './accountRelay'

class FakeSocket implements RelaySocket {
  sent: string[] = []
  closes: number[] = []
  closed = false
  private attachment: unknown = null

  send(message: string) {
    this.sent.push(message)
  }
  close(code?: number) {
    this.closed = true
    this.closes.push(code ?? 1000)
  }
  serializeAttachment(value: unknown) {
    this.attachment = JSON.parse(JSON.stringify(value))
  }
  deserializeAttachment() {
    return this.attachment
  }
}

class FakeState implements RelayState {
  accepted: Array<{socket: FakeSocket; tags: string[]}> = []
  data = new Map<string, unknown>()

  acceptWebSocket(socket: RelaySocket, tags: string[] = []) {
    this.accepted.push({socket: socket as FakeSocket, tags})
  }
  getWebSockets(tag?: string): RelaySocket[] {
    return this.accepted
      .filter(
        ({socket, tags}) => !socket.closed && (!tag || tags.includes(tag)),
      )
      .map(({socket}) => socket)
  }
  storage = {
    get: async <T>(key: string) => this.data.get(key) as T | undefined,
    put: async (key: string, value: unknown) => {
      this.data.set(key, value)
    },
    delete: async (key: string) => this.data.delete(key),
  }
}

class FakeWebSocketPair {
  0 = new FakeSocket()
  1 = new FakeSocket()
}
;(globalThis as any).WebSocketPair = FakeWebSocketPair

let connCount = 0
const openTab = (
  state: FakeState,
  opts: {
    personId?: string
    siteId?: string
    authSessionId?: string
    expiresAt?: number
  } = {},
) => {
  const {
    personId = 'alice',
    siteId = 'site1',
    authSessionId = 'auth1',
    expiresAt = Date.now() + 3600_000,
  } = opts
  const socket = new FakeSocket()
  state.acceptWebSocket(socket, [
    `p:${personId}`,
    `s:${siteId}`,
    `a:${authSessionId}`,
  ])
  socket.serializeAttachment({
    personId,
    siteId,
    authSessionId,
    connId: `c${++connCount}`,
    expiresAt,
    connectedAt: Date.now(),
  })
  return socket
}

const hello = (sessionId = 'tab1', title = 'T') =>
  JSON.stringify({
    type: 'hello',
    sessionId,
    info: {
      pageUrl: 'https://x.test/',
      title,
      projects: ['p'],
      focusedAt: 5,
    },
  })

const post = (relay: AccountRelay, path: string, body: unknown) =>
  relay.fetch(
    new Request(`https://relay${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  )

const postJson = async (relay: AccountRelay, path: string, body: unknown) =>
  (await post(relay, path, body)).json() as Promise<any>

const callBody = (personId: string, tabId: string) => ({
  personId,
  tabId,
  name: 'doThing',
  args: {a: 1},
  agent: {name: 'Claude'},
})

const sentCalls = (socket: FakeSocket) =>
  socket.sent.map((s) => JSON.parse(s)).filter((m) => m.type === 'call')

/** Starts a call and waits until it has been sent to the socket. */
const startCall = async (
  relay: AccountRelay,
  socket: FakeSocket,
  personId: string,
  tabId: string,
) => {
  const before = sentCalls(socket).length
  const response = postJson(relay, '/call', callBody(personId, tabId))
  for (let i = 0; i < 50 && sentCalls(socket).length === before; i++)
    await new Promise((r) => setTimeout(r, 1))
  const calls = sentCalls(socket)
  return {response, callId: calls[calls.length - 1]?.callId as string}
}

const resultMessage = (callId: string) =>
  JSON.stringify({
    type: 'result',
    callId,
    result: {ok: true, result: {x: 1}},
  })

describe('AccountRelay', () => {
  let state: FakeState
  let relay: AccountRelay

  beforeEach(() => {
    state = new FakeState()
    relay = new AccountRelay(state, {})
  })

  it('welcomes a tab and lists it with its info', async () => {
    const socket = openTab(state)
    await relay.webSocketMessage(socket, hello())
    expect(socket.sent).toEqual(['{"type":"welcome"}'])
    const {tabs} = await postJson(relay, '/tabs', {personId: 'alice'})
    expect(tabs).toHaveLength(1)
    expect(tabs[0]).toMatchObject({
      tabId: 'tab1',
      siteId: 'site1',
      info: {
        pageUrl: 'https://x.test/',
        title: 'T',
        projects: ['p'],
        focusedAt: 5,
      },
    })
  })

  describe('bad messages', () => {
    it('closes a socket that sends a message before hello', async () => {
      const socket = openTab(state)
      await relay.webSocketMessage(
        socket,
        JSON.stringify({type: 'result', callId: 'c', result: {ok: true}}),
      )
      expect(socket.closes).toEqual([4400])
    })

    it('closes on malformed JSON', async () => {
      const socket = openTab(state)
      await relay.webSocketMessage(socket, '{nope')
      expect(socket.closes).toEqual([4400])
    })

    it('closes on a binary message', async () => {
      const socket = openTab(state)
      await relay.webSocketMessage(socket, new ArrayBuffer(4))
      expect(socket.closes).toEqual([4400])
    })

    it('closes on a second hello', async () => {
      const socket = openTab(state)
      await relay.webSocketMessage(socket, hello())
      await relay.webSocketMessage(socket, hello())
      expect(socket.closes).toEqual([4400])
    })
  })

  it('answers ping with pong', async () => {
    const socket = openTab(state)
    await relay.webSocketMessage(socket, 'ping')
    expect(socket.sent).toEqual(['pong'])
    expect(socket.closes).toEqual([])
  })

  it('replaces the older socket of the same tab', async () => {
    const older = openTab(state)
    await relay.webSocketMessage(older, hello('tab1', 'old'))
    const newer = openTab(state)
    await relay.webSocketMessage(newer, hello('tab1', 'new'))
    expect(older.closes).toEqual([4409])
    expect(newer.closes).toEqual([])
    // The runtime then tells the relay the older socket closed.
    await relay.webSocketClose(older)
    const {tabs} = await postJson(relay, '/tabs', {personId: 'alice'})
    expect(tabs).toHaveLength(1)
    expect(tabs[0].info.title).toBe('new')
  })

  it('sends a call to the tab and resolves it from the result', async () => {
    const socket = openTab(state)
    await relay.webSocketMessage(socket, hello())
    const {response, callId} = await startCall(relay, socket, 'alice', 'tab1')
    expect(sentCalls(socket)[0]).toMatchObject({
      type: 'call',
      name: 'doThing',
      args: {a: 1},
      agent: {name: 'Claude'},
    })
    await relay.webSocketMessage(socket, resultMessage(callId))
    expect(await response).toEqual({
      siteId: 'site1',
      result: {ok: true, result: {x: 1}},
    })
  })

  it("ignores a result from another person's socket", async () => {
    const env: RelayEnv = {RELAY_CALL_TIMEOUT_MS: '50'}
    relay = new AccountRelay(state, env)
    const alice = openTab(state, {personId: 'alice'})
    const bob = openTab(state, {personId: 'bob', authSessionId: 'auth2'})
    await relay.webSocketMessage(alice, hello())
    await relay.webSocketMessage(bob, hello())
    const {response, callId} = await startCall(relay, alice, 'alice', 'tab1')
    await relay.webSocketMessage(bob, resultMessage(callId))
    const answer = await response
    expect(answer.result.ok).toBe(false)
    expect(answer.result.error.code).toBe('TIMEOUT')
  })

  it('keeps two people with the same tab id apart', async () => {
    const alice = openTab(state, {personId: 'alice'})
    const bob = openTab(state, {personId: 'bob', authSessionId: 'auth2'})
    await relay.webSocketMessage(alice, hello('tab1', 'alice tab'))
    await relay.webSocketMessage(bob, hello('tab1', 'bob tab'))

    const a = await postJson(relay, '/tabs', {personId: 'alice'})
    expect(a.tabs.map((t: any) => t.info.title)).toEqual(['alice tab'])

    const {response, callId} = await startCall(relay, alice, 'alice', 'tab1')
    expect(sentCalls(bob)).toHaveLength(0)
    await relay.webSocketMessage(alice, resultMessage(callId))
    expect((await response).result.ok).toBe(true)

    const onlyBobs = openTab(state, {personId: 'bob', authSessionId: 'auth2'})
    await relay.webSocketMessage(onlyBobs, hello('bobOnly'))
    const unknown = await postJson(relay, '/call', callBody('alice', 'bobOnly'))
    expect(unknown.result.error.code).toBe('UNKNOWN_SESSION')
    expect(sentCalls(onlyBobs)).toHaveLength(0)
  })

  it('fails a call with SESSION_GONE when the socket closes', async () => {
    const socket = openTab(state)
    await relay.webSocketMessage(socket, hello())
    const {response} = await startCall(relay, socket, 'alice', 'tab1')
    socket.close()
    await relay.webSocketClose(socket)
    const answer = await response
    expect(answer.result.ok).toBe(false)
    expect(answer.result.error.code).toBe('SESSION_GONE')
  })

  it('chooses an open tab and clears the choice for an unknown one', async () => {
    const socket = openTab(state)
    await relay.webSocketMessage(socket, hello())
    expect(
      await postJson(relay, '/choose', {personId: 'alice', tabId: 'tab1'}),
    ).toEqual({found: true})
    expect((await postJson(relay, '/tabs', {personId: 'alice'})).chosen).toBe(
      'tab1',
    )
    expect(
      await postJson(relay, '/choose', {personId: 'alice', tabId: 'nope'}),
    ).toEqual({found: false})
    expect(
      (await postJson(relay, '/tabs', {personId: 'alice'})).chosen,
    ).toBeUndefined()
  })

  describe('/close', () => {
    const setup = async () => {
      const a = openTab(state, {siteId: 's1', authSessionId: 'x'})
      const b = openTab(state, {
        personId: 'bob',
        siteId: 's1',
        authSessionId: 'y',
      })
      const c = openTab(state, {siteId: 's2', authSessionId: 'x'})
      const d = openTab(state, {
        personId: 'bob',
        siteId: 's2',
        authSessionId: 'z',
      })
      return {a, b, c, d}
    }

    it('closes only the sockets of an auth session', async () => {
      const {a, b, c, d} = await setup()
      expect(await postJson(relay, '/close', {authSessionId: 'x'})).toEqual({
        closed: 2,
      })
      expect(a.closes).toEqual([4403])
      expect(c.closes).toEqual([4403])
      expect(b.closes).toEqual([])
      expect(d.closes).toEqual([])
    })

    it("closes a site's sockets", async () => {
      const {a, b, c, d} = await setup()
      expect(await postJson(relay, '/close', {siteId: 's1'})).toEqual({
        closed: 2,
      })
      expect(a.closes).toEqual([4403])
      expect(b.closes).toEqual([4403])
      expect(c.closes).toEqual([])
      expect(d.closes).toEqual([])
    })

    it('closes nothing without a field', async () => {
      const {a, b, c, d} = await setup()
      const response = await post(relay, '/close', {personId: 'alice'})
      expect(await response.json()).toEqual({closed: 0})
      for (const s of [a, b, c, d]) expect(s.closes).toEqual([])
    })
  })

  describe('after hibernation', () => {
    it('serves tabs, calls and messages from a fresh object', async () => {
      const first = new AccountRelay(state, {})
      const socket = openTab(state)
      await first.webSocketMessage(socket, hello())

      const second = new AccountRelay(state, {})
      const {tabs} = await postJson(second, '/tabs', {personId: 'alice'})
      expect(tabs.map((t: any) => t.tabId)).toEqual(['tab1'])

      const {response, callId} = await startCall(
        second,
        socket,
        'alice',
        'tab1',
      )
      await second.webSocketMessage(socket, resultMessage(callId))
      expect((await response).result).toEqual({ok: true, result: {x: 1}})

      await second.webSocketMessage(
        socket,
        JSON.stringify({
          type: 'info',
          info: {
            pageUrl: 'https://x.test/2',
            title: 'Changed',
            projects: [],
            focusedAt: 9,
          },
        }),
      )
      const after = await postJson(second, '/tabs', {personId: 'alice'})
      expect(after.tabs[0].info.title).toBe('Changed')
    })
  })

  describe('rate limits', () => {
    it('limits a person, then a site, without calling the tab', async () => {
      relay = new AccountRelay(state, {
        RELAY_PERSON_LIMIT_PER_MINUTE: '2',
        RELAY_SITE_LIMIT_PER_MINUTE: '3',
        RELAY_CALL_TIMEOUT_MS: '50',
      })
      const alice = openTab(state, {personId: 'alice'})
      const bob = openTab(state, {personId: 'bob', authSessionId: 'auth2'})
      await relay.webSocketMessage(alice, hello())
      await relay.webSocketMessage(bob, hello())

      for (let i = 0; i < 2; i++) {
        const {response, callId} = await startCall(
          relay,
          alice,
          'alice',
          'tab1',
        )
        await relay.webSocketMessage(alice, resultMessage(callId))
        expect((await response).result.ok).toBe(true)
      }
      const limited = await postJson(relay, '/call', callBody('alice', 'tab1'))
      expect(limited.result.error.code).toBe('RATE_LIMITED')
      expect(sentCalls(alice)).toHaveLength(2)

      // Alice's refused call didn't use the site's budget: bob gets the third.
      const third = await startCall(relay, bob, 'bob', 'tab1')
      await relay.webSocketMessage(bob, resultMessage(third.callId))
      expect((await third.response).result.ok).toBe(true)

      // The site is now at 3.
      const bySite = await postJson(relay, '/call', callBody('bob', 'tab1'))
      expect(bySite.result.error.code).toBe('RATE_LIMITED')
      expect(sentCalls(bob)).toHaveLength(1)
    })
  })

  describe('reconnects and expiry', () => {
    it("keeps a call sent on the new socket when the old one's close arrives", async () => {
      const older = openTab(state)
      await relay.webSocketMessage(older, hello('tab1', 'old'))
      const newer = openTab(state)
      await relay.webSocketMessage(newer, hello('tab1', 'new'))
      const {response, callId} = await startCall(relay, newer, 'alice', 'tab1')
      await relay.webSocketClose(older)
      await relay.webSocketMessage(newer, resultMessage(callId))
      expect((await response).result.ok).toBe(true)
    })

    it('fails only the calls sent on the socket that went away', async () => {
      const older = openTab(state)
      await relay.webSocketMessage(older, hello())
      const {response} = await startCall(relay, older, 'alice', 'tab1')
      const newer = openTab(state)
      await relay.webSocketMessage(newer, hello())
      const other = await startCall(relay, newer, 'alice', 'tab1')
      await relay.webSocketClose(older)
      expect((await response).result.error.code).toBe('SESSION_GONE')
      await relay.webSocketMessage(newer, resultMessage(other.callId))
      expect((await other.response).result.ok).toBe(true)
    })

    it('does not call a replaced socket that is still closing', async () => {
      const older = openTab(state)
      await relay.webSocketMessage(older, hello('tab1', 'old'))
      const newer = openTab(state)
      await relay.webSocketMessage(newer, hello('tab1', 'new'))
      // `older` is still listed by getWebSockets until its close event runs.
      const {tabs} = await postJson(relay, '/tabs', {personId: 'alice'})
      expect(tabs).toHaveLength(1)
      const {callId} = await startCall(relay, newer, 'alice', 'tab1')
      expect(sentCalls(older)).toHaveLength(0)
      await relay.webSocketMessage(newer, resultMessage(callId))
    })

    it('treats a socket past its session expiry as gone', async () => {
      const socket = openTab(state, {expiresAt: Date.now() + 40})
      await relay.webSocketMessage(socket, hello())
      expect(
        (await postJson(relay, '/tabs', {personId: 'alice'})).tabs,
      ).toHaveLength(1)
      await new Promise((r) => setTimeout(r, 60))
      expect(
        (await postJson(relay, '/tabs', {personId: 'alice'})).tabs,
      ).toHaveLength(0)
      expect(socket.closes).toEqual([4403])
      const answer = await postJson(relay, '/call', callBody('alice', 'tab1'))
      expect(answer.result.error.code).toBe('UNKNOWN_SESSION')
      expect(sentCalls(socket)).toHaveLength(0)
    })

    it('ignores messages from an expired socket', async () => {
      const socket = openTab(state, {expiresAt: Date.now() - 1})
      await relay.webSocketMessage(socket, hello())
      expect(socket.closes).toEqual([4403])
      expect(
        (await postJson(relay, '/tabs', {personId: 'alice'})).tabs,
      ).toHaveLength(0)
    })
  })

  it('defaults to 120 calls a minute per person and 300 per site', async () => {
    relay = new AccountRelay(state, {RELAY_CALL_TIMEOUT_MS: '1'})
    const alice = openTab(state)
    await relay.webSocketMessage(alice, hello())
    // All at once: each call waits for its timeout, which adds up to seconds
    // one after another.
    const callTimes = (count: number, personId: string): Promise<any[]> =>
      Promise.all(
        Array.from({length: count}, () =>
          postJson(relay, '/call', callBody(personId, 'tab1')),
        ),
      )
    const answers = await callTimes(121, 'alice')
    const limited = answers.filter(
      (a) => a.result.error?.code === 'RATE_LIMITED',
    )
    expect(limited).toHaveLength(1)
    expect(sentCalls(alice)).toHaveLength(120)

    // 300 per site: three more people at 120 each exhausts it at the 300th call.
    const sockets = ['b', 'c', 'd'].map((id) =>
      openTab(state, {personId: id, authSessionId: `auth-${id}`}),
    )
    for (const s of sockets) await relay.webSocketMessage(s, hello())
    let site = 0
    for (const id of ['b', 'c', 'd'])
      for (const a of await callTimes(120, id))
        if (a.result.error?.code === 'RATE_LIMITED') site++
    // 120 (alice) + 360 attempted = 480; only 180 more fit under 300.
    expect(site).toBe(180)
  })
})
