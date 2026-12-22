/**
 * Test harness for the hosted Worker in Miniflare: the real bundle with D1,
 * R2, KV and the relay's Durable Object, a fake Google, and helpers for the
 * sign-in, relay and connector flows. Not part of the package build.
 */
import {createHash, createSign, generateKeyPairSync, randomBytes} from 'crypto'
import fs from 'fs'
import path from 'path'
import {build} from 'esbuild'

// Untyped for the reason given in `storage/cloudflare.test.ts`.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {Miniflare, convertV4MiniflareOptions} = require('miniflare')

export const ROOT = 'hosted-test-root-key'
export const PUBLIC = 'https://public.test'
export const WORKER = 'https://worker.test'
export const GOOGLE_CLIENT = 'google-client-id'
const GOOGLE_SECRET = 'google-client-secret'

const b64url = (b: Buffer) =>
  b
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
export const s256 = (v: string) =>
  b64url(createHash('sha256').update(v).digest())

export type GoogleAccount = {
  sub: string
  email: string
  name: string
  /** Workspace domain; absent for a personal account. */
  hd?: string
}

type PendingCode = {
  account: GoogleAccount
  nonce: string
  challenge: string
  redirectUri: string
}

/** A Google that answers the Worker's token request for codes the test made. */
export class FakeGoogle {
  private codes = new Map<string, PendingCode>()
  tokenRequests = 0

  /** Plays the account's side of Google's sign-in page for an authorize URL. */
  approve(authorizeUrl: string, account: GoogleAccount): string {
    const url = new URL(authorizeUrl)
    expect(url.origin + url.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    )
    expect(url.searchParams.get('client_id')).toBe(GOOGLE_CLIENT)
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    const code = `gcode-${randomBytes(6).toString('hex')}`
    this.codes.set(code, {
      account,
      nonce: url.searchParams.get('nonce')!,
      challenge: url.searchParams.get('code_challenge')!,
      redirectUri: url.searchParams.get('redirect_uri')!,
    })
    return code
  }

  async handle(request: Request): Promise<Response> {
    if (request.url !== 'https://oauth2.googleapis.com/token')
      return new Response('unexpected outbound request', {status: 500})
    this.tokenRequests++
    const form = new URLSearchParams(await request.text())
    const pending = this.codes.get(form.get('code') ?? '')
    if (
      !pending ||
      form.get('client_id') !== GOOGLE_CLIENT ||
      form.get('client_secret') !== GOOGLE_SECRET ||
      form.get('redirect_uri') !== pending.redirectUri ||
      s256(form.get('code_verifier') ?? '') !== pending.challenge
    )
      return new Response(JSON.stringify({error: 'invalid_grant'}), {
        status: 400,
      })
    this.codes.delete(form.get('code')!)
    const {account} = pending
    const claims = {
      iss: 'https://accounts.google.com',
      aud: GOOGLE_CLIENT,
      exp: Math.floor(Date.now() / 1000) + 600,
      sub: account.sub,
      email: account.email,
      email_verified: true,
      name: account.name,
      nonce: pending.nonce,
      ...(account.hd ? {hd: account.hd} : {}),
    }
    const segment = (v: object) => b64url(Buffer.from(JSON.stringify(v)))
    return new Response(
      JSON.stringify({
        id_token: `${segment({alg: 'RS256'})}.${segment(claims)}.sig`,
      }),
    )
  }
}

export const CLAUDE_ISSUER = 'https://identity.anthropic.com/issuers/unseen-org'
export const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback'
const CLAUDE_CLIENT =
  'https://claude.ai/oauth/mcp-oauth-client-metadata/confidential_client'

const newKey = () => generateKeyPairSync('ec', {namedCurve: 'P-256'})

/**
 * Claude's side of the organisation auto-connect: its client metadata, its
 * issuers' discovery and keys, and the assertions it signs.
 */
export class FakeClaude {
  private client = newKey()
  private issuer = newKey()

  handle(url: string): Response | undefined {
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), {
        headers: {'content-type': 'application/json'},
      })
    const jwks = (key: ReturnType<typeof newKey>) =>
      json({
        keys: [
          {
            ...(key.publicKey as any).export({format: 'jwk'}),
            kid: 'k1',
            alg: 'ES256',
            use: 'sig',
          },
        ],
      })
    if (url === CLAUDE_CLIENT)
      return json({
        client_id: CLAUDE_CLIENT,
        client_name: 'Claude',
        client_uri: 'https://claude.ai',
        redirect_uris: [CLAUDE_CALLBACK],
        grant_types: [
          'authorization_code',
          'refresh_token',
          'urn:ietf:params:oauth:grant-type:jwt-bearer',
        ],
        response_types: ['code'],
        token_endpoint_auth_method: 'private_key_jwt',
        token_endpoint_auth_signing_alg: 'ES256',
        jwks_uri: 'https://claude.ai/v1/mcp/jwks',
      })
    if (url === 'https://claude.ai/v1/mcp/jwks') return jwks(this.client)
    if (url === 'https://identity.anthropic.com/keys') return jwks(this.issuer)
    const m = /^(.+)\/\.well-known\/openid-configuration$/.exec(url)
    if (m?.[1].startsWith('https://identity.anthropic.com/issuers/'))
      return json({
        issuer: m[1],
        jwks_uri: 'https://identity.anthropic.com/keys',
      })
    return undefined
  }

  private sign(key: ReturnType<typeof newKey>, typ: string, claims: object) {
    const segment = (v: object) => b64url(Buffer.from(JSON.stringify(v)))
    const input = `${segment({alg: 'ES256', kid: 'k1', typ})}.${segment(
      claims,
    )}`
    const signature = createSign('SHA256')
      .update(input)
      .sign({key: key.privateKey, dsaEncoding: 'ieee-p1363'} as any)
    return `${input}.${b64url(signature)}`
  }

  /** "This is a member of the Claude organisation behind the issuer." */
  assertion(claims: Record<string, unknown>, forged = false): string {
    const now = Math.floor(Date.now() / 1000)
    return this.sign(forged ? newKey() : this.issuer, 'oauth-id-jag+jwt', {
      iss: CLAUDE_ISSUER,
      sub: 'opaque-claude-id',
      aud: [PUBLIC],
      client_id: CLAUDE_CLIENT,
      resource: PUBLIC + '/v1/mcp',
      scope: 'studio',
      iat: now,
      exp: now + 45,
      jti: randomBytes(12).toString('hex'),
      ...claims,
    })
  }

  /** Exchanges an assertion for a token, as Claude does. */
  async exchange(
    h: Hosted,
    assertion: string,
  ): Promise<{status: number; [key: string]: any}> {
    const now = Math.floor(Date.now() / 1000)
    const res = await h.fetch(PUBLIC + '/oauth/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
        client_id: CLAUDE_CLIENT,
        client_assertion_type:
          'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
        client_assertion: this.sign(this.client, 'JWT', {
          iss: CLAUDE_CLIENT,
          sub: CLAUDE_CLIENT,
          aud: PUBLIC,
          iat: now,
          exp: now + 60,
          jti: randomBytes(12).toString('hex'),
        }),
        scope: 'studio',
        resource: PUBLIC + '/v1/mcp',
      }),
    })
    return {status: res.status, ...((await res.json()) as object)}
  }
}

export type Hosted = {
  mf: any
  db: any
  google: FakeGoogle
  claude: FakeClaude
  /** A request to the Worker; the body is JSON when it's an object. */
  fetch(
    url: string,
    init?: {
      method?: string
      headers?: Record<string, string>
      body?: unknown
      redirect?: 'manual' | 'follow'
    },
  ): Promise<Response>
  /** `/v1` API call with a bearer credential; JSON back with `status`. */
  api(
    method: string,
    route: string,
    options?: {
      key?: string
      body?: unknown
      origin?: string
      headers?: Record<string, string>
    },
  ): Promise<any>
  dispose(): Promise<void>
}

export async function startHosted(
  extraBindings: Record<string, string> = {},
): Promise<Hosted> {
  const bundle = await build({
    entryPoints: [path.join(__dirname, 'worker.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    external: ['cloudflare:*'],
    target: 'es2022',
    write: false,
  })
  const google = new FakeGoogle()
  const claude = new FakeClaude()
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: '2026-12-01',
      compatibilityFlags: ['global_fetch_strictly_public'],
      d1Databases: ['DB'],
      r2Buckets: ['VERSIONS_BUCKET'],
      kvNamespaces: ['OAUTH_KV'],
      durableObjects: {RELAY: {className: 'AccountRelay', useSQLite: true}},
      outboundService: (request: Request) =>
        claude.handle(request.url) ?? google.handle(request),
      bindings: {
        BACKSTAGE_VERSIONS_ROOT_KEY: ROOT,
        BACKSTAGE_VERSIONS_KEY_SECRET: 'key-secret-for-tests',
        PUBLIC_ORIGIN: PUBLIC,
        GOOGLE_CLIENT_ID: GOOGLE_CLIENT,
        GOOGLE_CLIENT_SECRET: GOOGLE_SECRET,
        ...extraBindings,
      },
    }),
  )
  const db = await mf.getD1Database('DB')
  const dir = path.join(__dirname, '../migrations')
  for (const file of fs.readdirSync(dir).sort())
    for (const sql of fs
      .readFileSync(path.join(dir, file), 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run()

  const fetchFn: Hosted['fetch'] = (url, init = {}) =>
    mf.dispatchFetch(url, {
      method: init.method,
      redirect: init.redirect ?? 'manual',
      headers: {
        ...(init.body &&
        typeof init.body === 'object' &&
        !(init.body instanceof URLSearchParams)
          ? {'content-type': 'application/json'}
          : {}),
        ...init.headers,
      },
      body:
        init.body === undefined
          ? undefined
          : typeof init.body === 'string' ||
              init.body instanceof URLSearchParams
            ? init.body
            : JSON.stringify(init.body),
    })

  return {
    mf,
    db,
    google,
    claude,
    fetch: fetchFn,
    async api(method, route, options = {}) {
      const res = await fetchFn(WORKER + '/v1' + route, {
        method,
        body: options.body,
        headers: {
          ...(options.key ? {authorization: `Bearer ${options.key}`} : {}),
          ...(options.origin ? {origin: options.origin} : {}),
          ...options.headers,
        },
      })
      const text = await res.text()
      let json: any
      try {
        json = JSON.parse(text)
      } catch {
        json = {text}
      }
      return {status: res.status, ...json}
    },
    dispose: () => mf.dispose(),
  }
}

// --- Studio's sign-in popup ---------------------------------------------------

export type PopupResult = {
  /** The message the popup page posts to its opener, and where it aims it. */
  message?: {
    type: string
    state: string
    ok: boolean
    code?: string
    error?: string
  }
  targetOrigin?: string
  verifier: string
  state: string
  /** The popup's own response if it never reached Google. */
  first: Response
}

/** Runs Studio's popup flow with a fake Google, up to the one-time code. */
export async function popupSignIn(
  h: Hosted,
  options: {
    siteId: string
    origin: string
    account: GoogleAccount
    /** Replaces what the popup would send back to the callback. */
    tamper?: (params: URLSearchParams, cookie: string) => string | undefined
  },
): Promise<PopupResult> {
  const verifier = b64url(randomBytes(32))
  const state = b64url(randomBytes(12))
  const start = new URL(`${WORKER}/v1/sites/${options.siteId}/sign-in`)
  start.search = new URLSearchParams({
    origin: options.origin,
    state,
    code_challenge: s256(verifier),
    code_challenge_method: 'S256',
  }).toString()
  const first = await h.fetch(start.href)
  const location = first.headers.get('location')
  if (first.status !== 302 || !location) return {verifier, state, first}
  const cookie = (first.headers.get('set-cookie') ?? '').split(';')[0]
  const attemptId = new URL(location).searchParams.get('state')!
  const gcode = h.google.approve(location, options.account)
  const callback = new URL(`${WORKER}/v1/sign-in/callback`)
  callback.search = new URLSearchParams({
    code: gcode,
    state: attemptId,
  }).toString()
  const page = await h.fetch(callback.href, {headers: {cookie}})
  const html = await page.text()
  const m = /postMessage\((\{.*?\}),("[^"]*")\)/.exec(html)
  return {
    verifier,
    state,
    first: page,
    message: m ? JSON.parse(m[1]) : undefined,
    targetOrigin: m ? JSON.parse(m[2]) : undefined,
  }
}

/** The popup flow plus the exchange: a Studio session token for the person. */
export async function studioSession(
  h: Hosted,
  options: {siteId: string; origin: string; account: GoogleAccount},
): Promise<{
  token: string
  person: {id: string; name: string; email: string}
  expiresAt: string
}> {
  const popup = await popupSignIn(h, options)
  expect(popup.message).toMatchObject({ok: true, state: popup.state})
  const res = await h.api('POST', `/sites/${options.siteId}/session`, {
    origin: options.origin,
    body: {code: popup.message!.code, codeVerifier: popup.verifier},
  })
  expect(res).toMatchObject({status: 201, ok: true})
  return {token: res.session, person: res.person, expiresAt: res.expiresAt}
}

// --- The relay, from a tab's side ------------------------------------------------

export const tabInfo = (title: string, focusedAt = 1) => ({
  pageUrl: `https://review.test/${title}`,
  title,
  projects: ['Home'],
  focusedAt,
})

/** A Studio tab: a WebSocket that answers calls with `answer`. */
export class FakeTab {
  calls: any[] = []
  messages: any[] = []
  closed?: {code: number; reason: string}
  /** What the tab answers a call with; `undefined` means no answer. */
  answer: (call: any) => unknown = (call) => ({
    ok: true,
    result: {handledBy: this.sessionId, name: call.name},
  })
  private ws: any
  private waiters: Array<() => void> = []

  constructor(
    private readonly h: Hosted,
    readonly sessionId: string,
    private readonly title = sessionId,
  ) {}

  /** Connects; the upgrade response when it doesn't open. */
  async connect(options: {
    siteId: string
    session: string
    origin: string | null
    protocols?: string[]
  }): Promise<Response> {
    const res = await this.h.fetch(
      `${WORKER}/v1/sites/${options.siteId}/relay`,
      {
        headers: {
          upgrade: 'websocket',
          'sec-websocket-protocol': (
            options.protocols ?? [
              'backstage-relay.v1',
              `backstage-session.${options.session}`,
            ]
          ).join(', '),
          ...(options.origin ? {origin: options.origin} : {}),
        },
      },
    )
    if (res.status !== 101) return res
    this.ws = (res as any).webSocket
    this.ws.accept()
    this.ws.addEventListener('message', (e: MessageEvent) => {
      const message = JSON.parse(String(e.data))
      this.messages.push(message)
      if (message.type === 'call') {
        this.calls.push(message)
        const reply = this.answer(message)
        if (reply !== undefined)
          this.ws.send(
            JSON.stringify({
              type: 'result',
              callId: message.callId,
              result: reply,
            }),
          )
      }
      this.wake()
    })
    this.ws.addEventListener('close', (e: CloseEvent) => {
      this.closed = {code: e.code, reason: e.reason}
      this.wake()
    })
    this.ws.send(
      JSON.stringify({
        type: 'hello',
        sessionId: this.sessionId,
        info: tabInfo(this.title),
      }),
    )
    await this.until(() => this.messages.some((m) => m.type === 'welcome'))
    return res
  }

  send(text: string) {
    this.ws.send(text)
  }

  close() {
    this.ws.close(1000, 'bye')
  }

  private wake() {
    for (const w of this.waiters.splice(0)) w()
  }

  async until(done: () => boolean, ms = 5000) {
    const deadline = Date.now() + ms
    while (!done()) {
      if (Date.now() > deadline)
        throw new Error('timed out waiting for the tab')
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve)
        setTimeout(resolve, 50)
      })
    }
  }
}

// --- The connector, from an agent's side -----------------------------------------

/** Signs an agent in through the connector's OAuth with a fake Google. */
export async function connectorToken(
  h: Hosted,
  account: GoogleAccount,
  clientName = 'Test Agent',
  redirectUri = 'https://agent.test/callback',
): Promise<{token?: string; denied?: string}> {
  const registered = await h.fetch(PUBLIC + '/oauth/register', {
    method: 'POST',
    body: {
      client_name: clientName,
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
  })
  const client = (await registered.json()) as any
  const verifier = b64url(randomBytes(32))
  const authorize = new URL(PUBLIC + '/oauth/authorize')
  authorize.search = new URLSearchParams({
    response_type: 'code',
    client_id: client.client_id,
    redirect_uri: redirectUri,
    scope: 'studio',
    state: 'agent-state',
    resource: PUBLIC + '/v1/mcp',
    code_challenge: s256(verifier),
    code_challenge_method: 'S256',
  }).toString()
  const page = await h.fetch(authorize.href)
  const html = await page.text()
  const handle = /name="handle" value="([^"]+)"/.exec(html)?.[1]
  if (!handle) throw new Error(`no consent page: ${page.status} ${html}`)
  const jar = new Map<string, string>()
  const remember = (res: Response) => {
    for (const c of (res.headers as any).getSetCookie() as string[]) {
      const [pair] = c.split(';')
      const [name, ...rest] = pair.split('=')
      jar.set(name, rest.join('='))
    }
  }
  const cookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
  remember(page)
  const approved = await h.fetch(authorize.href, {
    method: 'POST',
    headers: {origin: PUBLIC, cookie: cookies()},
    body: new URLSearchParams({handle, decision: 'approve'}),
  })
  remember(approved)
  const google = approved.headers.get('location')!
  if (!google)
    throw new Error(`approve: ${approved.status} ${await approved.text()}`)
  expect(google).toContain('accounts.google.com')
  const upstreamState = new URL(google).searchParams.get('state')!
  const gcode = h.google.approve(google, account)
  const callback = await h.fetch(
    `${PUBLIC}/oauth/callback?${new URLSearchParams({
      code: gcode,
      state: upstreamState,
    })}`,
    {headers: {cookie: cookies()}},
  )
  const back = new URL(callback.headers.get('location')!)
  if (back.searchParams.get('error'))
    return {denied: back.searchParams.get('error')!}
  const tokenRes = await h.fetch(PUBLIC + '/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code: back.searchParams.get('code')!,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      resource: PUBLIC + '/v1/mcp',
    }),
  })
  const body = (await tokenRes.json()) as any
  if (!body.access_token) throw new Error(JSON.stringify(body))
  return {token: body.access_token}
}

/** One MCP JSON-RPC call; the parsed JSON-RPC response (or status). */
export async function mcp(
  h: Hosted,
  token: string | undefined,
  method: string,
  params?: unknown,
): Promise<any> {
  const res = await h.fetch(PUBLIC + '/v1/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? {authorization: `Bearer ${token}`} : {}),
    },
    body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params}),
  })
  const text = await res.text()
  let json: any = {}
  try {
    json = JSON.parse(text)
  } catch {
    /* not JSON */
  }
  return {status: res.status, headers: res.headers, ...json}
}

/** A tool call's text content, parsed. */
export async function tool(
  h: Hosted,
  token: string,
  name: string,
  args: unknown = {},
): Promise<{isError: boolean; value: any}> {
  const res = await mcp(h, token, 'tools/call', {name, arguments: args})
  const result = res.result
  return {
    isError: !!result?.isError,
    value: result ? JSON.parse(result.content[0].text) : res,
  }
}
