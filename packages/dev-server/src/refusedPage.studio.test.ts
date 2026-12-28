/*
 * @jest-environment ./packages/dev-server/devEnv/jsdomWithFetch.js
 * @jest-environment-options {"url": "http://foo.local:5173/"}
 *
 * Studio on a `*.local` page against the real request handler, through a
 * `fetch` that applies the browser's CORS rules.
 */
import fs from 'fs'
import os from 'os'
import path from 'path'
import type * as DevServerClient from '@unseenco/backstage/studio/devServer/devServerClient'
import {createDevStateHandler} from './handler'
import type {DevStateHandler, DevStateHandlerOptions} from './handler'

/** The Vite plugin, on the page's own origin. */
const ON_PAGE = 'http://foo.local:5173'
/** `backstage dev`. */
const STANDALONE = 'http://127.0.0.1:4718'

const realFetch = globalThis.fetch
let root: string
let warn: jest.SpyInstance
let servers: Record<string, DevStateHandler>

beforeEach(() => {
  jest.resetModules()
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-refused-'))
  fs.writeFileSync(path.join(root, 'backstage.config.json'), '{"projects": {}}')
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  servers = {}
  globalThis.fetch = browserFetch
})
afterEach(() => {
  globalThis.fetch = realFetch
  warn.mockRestore()
  fs.rmSync(root, {recursive: true, force: true})
})

function serve(at: string, options: DevStateHandlerOptions = {}) {
  servers[at] = createDevStateHandler({cwd: root, ...options})
}

async function browserFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const url = new URL(String(input))
  const server = servers[url.origin]
  if (!server) throw new TypeError('Failed to fetch')
  const crossOrigin = url.origin !== location.origin

  const send = (method: string, headers: Headers) => {
    const request = new Request(url.href, {method})
    headers.forEach((value, key) => request.headers.set(key, value))
    request.headers.set('host', url.host)
    return server(request)
  }
  const readable = (res: Response) =>
    res.headers.get('access-control-allow-origin') === location.origin

  if (init.mode === 'no-cors') {
    // Sent without custom headers or an Origin; the answer can't be read.
    await send('GET', new Headers())
    return {type: 'opaque', ok: false, status: 0} as Response
  }

  const headers = new Headers(init.headers)
  if (crossOrigin) {
    const preflight = await send(
      'OPTIONS',
      new Headers({origin: location.origin}),
    )
    if (!preflight.ok || !readable(preflight)) {
      throw new TypeError('Failed to fetch')
    }
    headers.set('origin', location.origin)
  }
  const res = await send(init.method ?? 'GET', headers)
  if (crossOrigin && !readable(res)) throw new TypeError('Failed to fetch')
  return res
}

async function look() {
  // Loaded afresh, so each test starts with nothing warned about.
  const {checkDevServer} =
    require('@unseenco/backstage/studio/devServer/devServerClient') as typeof DevServerClient
  const status = await checkDevServer()
  // Warnings are printed once the response body has been read.
  await new Promise((resolve) => setTimeout(resolve, 20))
  return {status, warnings: warn.mock.calls.map((call) => String(call[0]))}
}

describe('a dev server on the page’s own origin', () => {
  test('that refuses the host says to allow it', async () => {
    serve(ON_PAGE)
    const {status, warnings} = await look()
    expect(status.state).toBe('absent')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain("allowedHosts: ['foo.local']")
  })

  test('is used once the host is allowed', async () => {
    serve(ON_PAGE, {allowedHosts: ['foo.local']})
    const {status, warnings} = await look()
    expect(status.state).toBe('connected')
    expect(warnings).toEqual([])
  })
})

describe('a standalone dev server', () => {
  test('that refuses the origin says how to allow it', async () => {
    serve(STANDALONE)
    const {status, warnings} = await look()
    expect(status.state).toBe('absent')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain(
      'backstage dev --origin http://foo.local:5173',
    )
  })

  test('is used once the origin is allowed', async () => {
    serve(STANDALONE, {allowedOrigins: ['http://foo.local:5173']})
    const {status, warnings} = await look()
    expect(status.state).toBe('connected')
    expect(warnings).toEqual([])
  })

  test('that wants a token says so', async () => {
    serve(STANDALONE, {
      allowedOrigins: ['http://foo.local:5173'],
      token: 'secret',
    })
    const {warnings} = await look()
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('wants a token')
  })
})

test('no dev server at all warns about nothing', async () => {
  const {status, warnings} = await look()
  expect(status.state).toBe('absent')
  expect(warnings).toEqual([])
})
