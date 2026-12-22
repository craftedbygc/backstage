import fs from 'fs'
import os from 'os'
import path from 'path'
import {createDevStateHandler} from './handler'
import type {DevStateHandlerOptions} from './handler'
import {MCP_TOKEN_ENV, claudeMcpAddCommand, ensureMcpToken} from './mcpToken'
import {BridgeRelay} from './relay'
import * as local from './aiToolDefinitions'
import * as studio from '@unseenco/backstage/studio/ai/toolDefinitions'

const TOKEN = 'test-token'
let root: string

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-mcp-'))
  fs.writeFileSync(
    path.join(root, 'backstage.config.json'),
    JSON.stringify({projects: {home: 'src/state/home.json'}}),
  )
})

afterEach(() => {
  fs.rmSync(root, {recursive: true, force: true})
})

const make = (extra: Partial<DevStateHandlerOptions> = {}) =>
  createDevStateHandler({
    cwd: root,
    mcp: {token: TOKEN, timings: {callTimeoutMs: 200, pollWaitMs: 50}},
    ...extra,
  })

/** A request as Claude Code sends it: no Origin, bearer token. */
const mcp = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost:5173/__backstage/mcp', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      host: 'localhost:5173',
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${TOKEN}`,
      ...headers,
    },
  })

/** A request as Studio sends it. */
const bridge = (route: string, body: unknown) =>
  new Request(`http://localhost:5173/__backstage/bridge/${route}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      'x-backstage-dev': '1',
      'content-type': 'application/json',
    },
  })

const rpc = (method: string, params?: unknown, id: number | string = 1) => ({
  jsonrpc: '2.0',
  id,
  method,
  ...(params === undefined ? {} : {params}),
})

const info = (focusedAt = 0) => ({
  pageUrl: 'http://localhost:5173/',
  title: 'Home',
  projects: ['home'],
  focusedAt,
})

/** The parsed text content of a tools/call result. */
const toolBody = (json: any) => JSON.parse(json.result.content[0].text)

describe('MCP endpoint', () => {
  test('initialize, notifications, ping and tools/list need no tab', async () => {
    const handle = make()
    const init = await handle(
      mcp(
        rpc('initialize', {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: {name: 'claude-code', version: '2'},
        }),
      ),
    )
    expect(init.status).toBe(200)
    expect(await init.json()).toMatchObject({
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2025-03-26',
        capabilities: {tools: {listChanged: false}},
        serverInfo: {name: 'backstage'},
        instructions: expect.stringMatching(
          // Claude Code cuts it at 4,096 characters.
          /^(?=[^]*listProjects)[^]{1,4096}$/,
        ),
      },
    })

    const note = await handle(
      mcp({jsonrpc: '2.0', method: 'notifications/initialized'}),
    )
    expect(note.status).toBe(202)
    expect(await note.text()).toBe('')

    expect(
      await (await handle(mcp(rpc('ping', undefined, 'p')))).json(),
    ).toEqual({jsonrpc: '2.0', id: 'p', result: {}})

    const list = await (await handle(mcp(rpc('tools/list')))).json()
    const names = list.result.tools.map((t: {name: string}) => t.name)
    expect(names).toEqual([
      ...studio.AI_TOOL_NAMES,
      'listSessions',
      'useSession',
    ])
    for (const t of list.result.tools) {
      expect(t.inputSchema.type).toBe('object')
      expect(t.description.length).toBeGreaterThan(10)
    }
  })

  test('an unsupported protocol version gets the newest one', async () => {
    const res = await make()(
      mcp(rpc('initialize', {protocolVersion: '1999-01-01'})),
    )
    expect((await res.json()).result.protocolVersion).toBe('2025-06-18')
  })

  test('unknown methods, bad JSON and GET', async () => {
    const handle = make()
    expect((await (await handle(mcp(rpc('nope')))).json()).error.code).toBe(
      -32601,
    )
    const bad = await handle(
      new Request('http://localhost:5173/__backstage/mcp', {
        method: 'POST',
        body: '{',
        headers: {host: 'localhost:5173', authorization: `Bearer ${TOKEN}`},
      }),
    )
    expect(bad.status).toBe(400)
    expect((await bad.json()).error.code).toBe(-32700)
    const get = await handle(
      new Request('http://localhost:5173/__backstage/mcp', {
        headers: {host: 'localhost:5173', authorization: `Bearer ${TOKEN}`},
      }),
    )
    expect(get.status).toBe(405)
    expect(get.headers.get('allow')).toBe('POST')
  })

  test('a batch gets an array back', async () => {
    const res = await make()(
      mcp([rpc('ping', undefined, 1), rpc('ping', undefined, 2)]),
    )
    expect((await res.json()).map((r: {id: number}) => r.id)).toEqual([1, 2])
  })

  test('tools/call with no tab says to open Studio', async () => {
    const res = await make()(
      mcp(rpc('tools/call', {name: 'listProjects', arguments: {}})),
    )
    const json = await res.json()
    expect(json.result.isError).toBe(true)
    expect(toolBody(json)).toEqual({
      code: 'NO_SESSION',
      message: expect.stringContaining('Open the page with Studio'),
    })
  })

  test('unknown tools are an error result, not a relay call', async () => {
    const json = await (
      await make()(mcp(rpc('tools/call', {name: 'rm', arguments: {}})))
    ).json()
    expect(json.result.isError).toBe(true)
    expect(toolBody(json).code).toBe('UNKNOWN_TOOL')
  })

  describe('guards', () => {
    test('a missing or wrong token is refused', async () => {
      const handle = make()
      expect((await handle(mcp(rpc('ping'), {authorization: ''}))).status).toBe(
        403,
      )
      expect(
        (await handle(mcp(rpc('ping'), {authorization: 'Bearer nope'}))).status,
      ).toBe(403)
      expect(
        (await handle(mcp(rpc('ping'), {authorization: `Basic ${TOKEN}`})))
          .status,
      ).toBe(403)
    })

    test('any browser origin is refused, even a local one', async () => {
      const handle = make()
      for (const origin of ['http://localhost:5173', 'https://evil.example']) {
        expect((await handle(mcp(rpc('ping'), {origin}))).status).toBe(403)
      }
    })

    test('a foreign Host is refused', async () => {
      const res = await make()(mcp(rpc('ping'), {host: 'evil.example:5173'}))
      expect(res.status).toBe(403)
    })

    test('off by default: no token file, no endpoint, no bridge', async () => {
      const handle = createDevStateHandler({cwd: root})
      expect(handle.mcp).toBeUndefined()
      expect((await handle(mcp(rpc('ping')))).status).toBe(404)
      expect((await handle(bridge('poll', {sessionId: 's'}))).status).toBe(404)
      const health = await handle(
        new Request('http://localhost:5173/__backstage/health', {
          headers: {
            host: 'localhost:5173',
            origin: 'http://localhost:5173',
            'x-backstage-dev': '1',
          },
        }),
      )
      expect((await health.json()).bridge).toBeUndefined()
      expect(fs.existsSync(path.join(root, '.backstage'))).toBe(false)
      expect(make({mcp: false}).mcp).toBeUndefined()
    })

    test('the bridge needs the dev header like other routes', async () => {
      const res = await make()(
        new Request('http://localhost:5173/__backstage/bridge/poll', {
          method: 'POST',
          body: JSON.stringify({sessionId: 's'}),
          headers: {host: 'localhost:5173', origin: 'http://localhost:5173'},
        }),
      )
      expect(res.status).toBe(400)
    })
  })

  describe('relay through /bridge', () => {
    test('a call reaches the polling tab and its result comes back', async () => {
      const handle = make()
      await handle(mcp(rpc('initialize', {clientInfo: {name: 'claude-code'}})))
      const pollRes = handle(bridge('poll', {sessionId: 'tab1', info: info(1)}))
      // Let the poll register before the call.
      await new Promise((r) => setTimeout(r, 5))
      const callRes = handle(
        mcp(rpc('tools/call', {name: 'listProjects', arguments: {}}, 7)),
      )

      const polled = await (await pollRes).json()
      expect(polled).toMatchObject({
        ok: true,
        calls: [{name: 'listProjects', args: {}}],
        mcpClient: {name: 'claude-code'},
      })
      const callId = polled.calls[0].id
      const posted = await handle(
        bridge('result', {
          sessionId: 'tab1',
          callId,
          result: {ok: true, result: {projects: [{id: 'home'}]}},
        }),
      )
      expect(await posted.json()).toEqual({ok: true, known: true})

      const json = await (await callRes).json()
      expect(json.id).toBe(7)
      expect(json.result.isError).toBeUndefined()
      expect(toolBody(json)).toEqual({projects: [{id: 'home'}]})
    })

    /** What the agent gets when the tab answers a screenshot with `result`. */
    const screenshot = async (result: unknown) => {
      const handle = make()
      const pollRes = handle(bridge('poll', {sessionId: 'tab1', info: info()}))
      await new Promise((r) => setTimeout(r, 5))
      const callRes = handle(
        mcp(rpc('tools/call', {name: 'screenshot', arguments: {}})),
      )
      const {calls} = await (await pollRes).json()
      await handle(
        bridge('result', {
          sessionId: 'tab1',
          callId: calls[0].id,
          result: {ok: true, result},
        }),
      )
      return (await (await callRes).json()).result
    }

    test('a screenshot is image content, with what it lacks as text', async () => {
      const data = 'A'.repeat(400_000)
      const result = await screenshot({
        image: {data, mimeType: 'image/jpeg'},
        width: 1200,
        notCaptured: ['a video'],
      })
      expect(result.isError).toBeUndefined()
      expect(result.content).toHaveLength(2)
      expect(result.content[0]).toEqual({
        type: 'image',
        data,
        mimeType: 'image/jpeg',
      })
      expect(JSON.parse(result.content[1].text)).toEqual({
        width: 1200,
        notCaptured: ['a video'],
      })
    })

    test('a screenshot without an image is an error, not an empty success', async () => {
      const result = await screenshot({width: 1200})
      expect(result.isError).toBe(true)
      expect(JSON.parse(result.content[0].text).code).toBe('CAPTURE_FAILED')
    })

    test('a tool error comes back as an error result', async () => {
      const handle = make()
      const pollRes = handle(bridge('poll', {sessionId: 'tab1', info: info()}))
      await new Promise((r) => setTimeout(r, 5))
      const callRes = handle(
        mcp(
          rpc('tools/call', {
            name: 'describeProject',
            arguments: {projectId: 'x'},
          }),
        ),
      )
      const {calls} = await (await pollRes).json()
      const error = {code: 'PROJECT_NOT_FOUND', message: 'No project "x"'}
      await handle(
        bridge('result', {
          sessionId: 'tab1',
          callId: calls[0].id,
          result: {ok: false, error},
        }),
      )
      const json = await (await callRes).json()
      expect(json.result.isError).toBe(true)
      expect(toolBody(json)).toEqual(error)
    })

    test('an empty poll returns after the wait', async () => {
      const res = await make()(
        bridge('poll', {sessionId: 'tab1', info: info()}),
      )
      expect(await res.json()).toEqual({ok: true, calls: []})
    })

    test('a call with no answer times out', async () => {
      const handle = make()
      await (
        await handle(bridge('poll', {sessionId: 'tab1', info: info()}))
      ).json()
      const json = await (
        await handle(
          mcp(rpc('tools/call', {name: 'listProjects', arguments: {}})),
        )
      ).json()
      expect(json.result.isError).toBe(true)
      expect(toolBody(json).code).toBe('TIMEOUT')
    })

    test('a closed tab fails its pending calls', async () => {
      const handle = make()
      await (
        await handle(bridge('poll', {sessionId: 'tab1', info: info()}))
      ).json()
      const callRes = handle(
        mcp(rpc('tools/call', {name: 'listProjects', arguments: {}})),
      )
      await new Promise((r) => setTimeout(r, 5))
      await handle(bridge('event', {sessionId: 'tab1', event: 'bye'}))
      const json = await (await callRes).json()
      expect(toolBody(json).code).toBe('SESSION_GONE')
    })

    test('listSessions and useSession pick a tab; focus picks by default', async () => {
      const handle = make()
      await (
        await handle(bridge('poll', {sessionId: 'a', info: info(1)}))
      ).json()
      await (
        await handle(bridge('poll', {sessionId: 'b', info: info(2)}))
      ).json()
      const call = async (name: string, args: unknown = {}) =>
        toolBody(
          await (
            await handle(mcp(rpc('tools/call', {name, arguments: args})))
          ).json(),
        )

      let {sessions} = await call('listSessions')
      expect(sessions.map((s: any) => [s.sessionId, s.selected])).toEqual([
        ['b', true],
        ['a', false],
      ])
      await handle(bridge('event', {sessionId: 'a', event: 'focus'}))
      ;({sessions} = await call('listSessions'))
      expect(sessions[0]).toMatchObject({sessionId: 'a', selected: true})

      expect(await call('useSession', {sessionId: 'b'})).toEqual({
        selected: 'b',
      })
      ;({sessions} = await call('listSessions'))
      expect(sessions.find((s: any) => s.selected).sessionId).toBe('b')
      expect((await call('useSession', {sessionId: 'zzz'})).code).toBe(
        'UNKNOWN_SESSION',
      )
    })
  })
})

describe('BridgeRelay', () => {
  test('drops tabs that stop polling and fails their calls', async () => {
    let t = 0
    const relay = new BridgeRelay(
      {callTimeoutMs: 10_000, pollWaitMs: 10_000, sessionTtlMs: 100},
      () => t,
    )
    const poll = relay.poll('a', info())
    const call = relay.call('listProjects', {})
    expect((await poll).length).toBe(1)
    t = 1000
    expect(relay.listSessions()).toEqual([])
    await expect(call).rejects.toMatchObject({code: 'SESSION_GONE'})
    relay.close()
  })
})

describe('MCP token', () => {
  const saved = process.env[MCP_TOKEN_ENV]
  afterEach(() => {
    if (saved === undefined) delete process.env[MCP_TOKEN_ENV]
    else process.env[MCP_TOKEN_ENV] = saved
  })

  test('is made once, kept across restarts and git-ignored', () => {
    delete process.env[MCP_TOKEN_ENV]
    const first = ensureMcpToken(root)
    expect(first.created).toBe(true)
    expect(first.token).toMatch(/^[0-9a-f]{48}$/)
    expect(first.file).toBe(path.join(root, '.backstage', 'mcp-token'))
    expect(
      fs.readFileSync(path.join(root, '.backstage', '.gitignore'), 'utf8'),
    ).toMatch(/^\*$/m)
    const second = ensureMcpToken(root)
    expect(second).toMatchObject({token: first.token, created: false})
  })

  test('the env var wins and writes nothing', () => {
    process.env[MCP_TOKEN_ENV] = 'from-env'
    expect(ensureMcpToken(root).token).toBe('from-env')
    expect(fs.existsSync(path.join(root, '.backstage'))).toBe(false)
  })

  test('mcp: true uses the saved token', async () => {
    delete process.env[MCP_TOKEN_ENV]
    const handle = createDevStateHandler({cwd: root, mcp: true})
    const {token} = ensureMcpToken(root)
    expect(handle.mcp?.token).toBe(token)
    expect(handle.mcp?.command('http://localhost:5173/__backstage/mcp')).toBe(
      claudeMcpAddCommand('http://localhost:5173/__backstage/mcp', token),
    )
    const res = await handle(
      mcp(rpc('ping'), {authorization: `Bearer ${token}`}),
    )
    expect(res.status).toBe(200)
    handle.mcp?.close()
  })

  test('the printed command', () => {
    expect(
      claudeMcpAddCommand('http://localhost:5173/__backstage/mcp', 'abc'),
    ).toBe(
      'claude mcp add --transport http backstage-local http://localhost:5173/__backstage/mcp --header "Authorization: Bearer abc"',
    )
  })
})

test("the dev server's tool definitions match Studio's", () => {
  expect(local.AI_TOOL_NAMES).toEqual(studio.AI_TOOL_NAMES)
  expect(local.AI_TOOL_DEFINITIONS).toEqual(studio.AI_TOOL_DEFINITIONS)
})
