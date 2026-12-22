/**
 * Phase 4 spike: does a Claude connector work with OAuth on a Worker behind
 * Netlify's proxy? Two harmless tools, no Studio and no versions data.
 */
import {
  AuthorizationError,
  CimdFetchError,
  OAuthProvider,
  authorizationErrorRedirect,
} from '@cloudflare/workers-oauth-provider'
import type {
  ConsentDescription,
  OAuthHelpers,
} from '@cloudflare/workers-oauth-provider'

interface Env {
  OAUTH_KV: any
  OAUTH_PROVIDER: OAuthHelpers
  /** Origin people and Claude use (the proxy), not the Worker's own host. */
  PUBLIC_ORIGIN: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** "1" skips Google. Local checks only. */
  ALLOW_ANONYMOUS?: string
}

type Props = {email: string}

const ALLOWED_DOMAIN = 'unseen.co'
const SCOPE = 'studio'
const PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]

// --- MCP: stateless, plain JSON responses ---------------------------------

const noArgs = {type: 'object', properties: {}, additionalProperties: false}
const TOOLS = [
  {
    name: 'whoami',
    description: 'The Unseen account this connector is signed in with.',
    inputSchema: noArgs,
    annotations: {readOnlyHint: true},
  },
  {
    name: 'slowPing',
    description:
      'Answers after the given number of seconds (0 to 40), to find the proxy timeout.',
    inputSchema: {
      type: 'object',
      properties: {seconds: {type: 'number', minimum: 0, maximum: 40}},
      required: ['seconds'],
      additionalProperties: false,
    },
    annotations: {readOnlyHint: true},
  },
]

async function callTool(params: any, props: Props) {
  const text = (value: string, isError = false) => ({
    content: [{type: 'text', text: value}],
    isError,
  })
  if (params?.name === 'whoami') return text(props.email)
  if (params?.name === 'slowPing') {
    const seconds = params.arguments?.seconds
    if (typeof seconds !== 'number' || !(seconds >= 0 && seconds <= 40))
      return text('seconds must be a number from 0 to 40', true)
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
    return text(`pong after ${seconds} s`)
  }
  return text(`No tool "${params?.name}"`, true)
}

async function mcp(request: Request, props: Props): Promise<Response> {
  if (request.method !== 'POST')
    return new Response(null, {status: 405, headers: {allow: 'POST'}})
  const reply = (body: object, status = 200) =>
    Response.json(
      {jsonrpc: '2.0', ...body},
      {status, headers: {'cache-control': 'no-store'}},
    )

  let msg: any
  try {
    msg = await request.json()
  } catch {
    return reply({id: null, error: {code: -32700, message: 'Parse error'}}, 400)
  }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg))
    return reply(
      {id: null, error: {code: -32600, message: 'Invalid request'}},
      400,
    )
  const {id, method, params} = msg
  if (id === undefined) return new Response(null, {status: 202})

  switch (method) {
    case 'initialize':
      return reply({
        id,
        result: {
          protocolVersion: PROTOCOL_VERSIONS.includes(params?.protocolVersion)
            ? params.protocolVersion
            : PROTOCOL_VERSIONS[0],
          capabilities: {tools: {}},
          serverInfo: {name: 'backstage-connector-spike', version: '0.0.0'},
        },
      })
    case 'ping':
      return reply({id, result: {}})
    case 'tools/list':
      return reply({id, result: {tools: TOOLS}})
    case 'tools/call':
      return reply({id, result: await callTool(params, props)})
    default:
      return reply({
        id,
        error: {code: -32601, message: `Method not found: ${method}`},
      })
  }
}

// --- Sign-in: consent page, then Google -----------------------------------

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

function consentPage(details: ConsentDescription, handle: string): string {
  const name = escapeHtml(details.clientName)
  return `<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Connect ${name} to Backstage</title>
<style>body{font:16px/1.5 system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem}</style>
<h1>Connect ${name} to Backstage?</h1>
<p>${
    details.clientDomain
      ? `Published by <strong>${escapeHtml(details.clientDomain)}</strong>.`
      : 'This app registered itself; its name is not verified.'
  } Access will be sent to <strong>${escapeHtml(
    details.redirectHost,
  )}</strong>.</p>
${
  details.redirectIsLoopback
    ? '<p><strong>This sends access to an app on your computer.</strong> Continue only if you just started signing in from it.</p>'
    : ''
}
<form method="post">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
<button name="decision" value="approve">Continue with Google</button>
<button name="decision" value="deny">Cancel</button>
</form>`
}

const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const redirect = (location: string, headers = new Headers()) => {
  headers.set('location', location)
  return new Response(null, {status: 302, headers})
}

const plain = (message: string, status: number, headers = new Headers()) => {
  headers.set('content-type', 'text/plain; charset=utf-8')
  return new Response(message, {status, headers})
}

const callbackUrl = (env: Env) => `${env.PUBLIC_ORIGIN}/oauth/callback`

/** The verified email of an Unseen account, or undefined for anyone else. */
async function googleEmail(
  code: string,
  verifier: string,
  env: Env,
): Promise<string | undefined> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: callbackUrl(env),
    }),
  })
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`)
  const {id_token} = (await res.json()) as {id_token: string}
  // Straight from Google over TLS, so the signature needs no check (OpenID
  // Connect Core 3.1.3.7); the claims do.
  const payload = id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  const claims = JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(payload), (char) => char.charCodeAt(0)),
    ),
  )
  const ok =
    claims.aud === env.GOOGLE_CLIENT_ID &&
    ['https://accounts.google.com', 'accounts.google.com'].includes(
      claims.iss,
    ) &&
    claims.exp * 1000 > Date.now() &&
    claims.email_verified === true &&
    // `hd` is the Workspace the account belongs to; an email ending alone
    // could be a personal Google account.
    claims.hd === ALLOWED_DOMAIN
  return ok ? claims.email : undefined
}

async function signIn(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER
  const url = new URL(request.url)
  const useGoogle = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)

  if (url.pathname === '/oauth/authorize' && request.method === 'GET') {
    const authRequest = await oauth.parseAuthRequest(request)
    const details = await oauth.describeConsent(authRequest)
    const consent = await oauth.beginConsent(authRequest)
    consent.headers.set('content-type', 'text/html; charset=utf-8')
    return new Response(consentPage(details, consent.handle), {
      headers: consent.headers,
    })
  }

  if (url.pathname === '/oauth/authorize' && request.method === 'POST') {
    const form = await request.formData()
    const handle = String(form.get('handle'))
    if (form.get('decision') !== 'approve') {
      const denied = await oauth.denyConsent(request, handle)
      return new Response(null, {status: 302, headers: denied.headers})
    }
    if (!useGoogle && env.ALLOW_ANONYMOUS !== '1')
      return plain('Google sign-in is not set up on this Worker.', 503)

    const approved = await oauth.approveConsent(request, handle)
    if (!useGoogle) {
      const {redirectTo} = await oauth.completeAuthorization({
        request: approved.request,
        userId: 'anonymous',
        metadata: {},
        scope: approved.request.scope,
        props: {email: 'anonymous'},
      })
      return redirect(redirectTo, approved.headers)
    }

    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
    const challenge = base64url(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
    )
    const {state, headers} = await oauth.beginUpstream(approved.request, {
      data: {verifier},
      headers: approved.headers,
    })
    const google = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    google.search = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      redirect_uri: callbackUrl(env),
      response_type: 'code',
      scope: 'openid email',
      hd: ALLOWED_DOMAIN,
      prompt: 'select_account',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    }).toString()
    return redirect(google.href, headers)
  }

  if (url.pathname === '/oauth/callback' && useGoogle) {
    const {
      request: original,
      data,
      headers,
    } = await oauth.finishUpstream<{verifier: string}>(request)
    const code = url.searchParams.get('code')
    const email = code ? await googleEmail(code, data.verifier, env) : undefined
    if (!email)
      return redirect(
        authorizationErrorRedirect(original, 'access_denied'),
        headers,
      )
    const {redirectTo} = await oauth.completeAuthorization({
      request: original,
      userId: email,
      metadata: {},
      scope: original.scope,
      props: {email},
    })
    return redirect(redirectTo, headers)
  }

  return plain('Not found', 404)
}

async function defaultFetch(request: Request, env: Env): Promise<Response> {
  try {
    return await signIn(request, env)
  } catch (error) {
    if (error instanceof AuthorizationError && error.redirectTo)
      return redirect(error.redirectTo)
    if (error instanceof AuthorizationError)
      return plain(error.description, 400)
    if (error instanceof CimdFetchError)
      return plain('This app could not be verified.', 400)
    throw error
  }
}

// --- Provider ---------------------------------------------------------------

function createProvider(env: Env) {
  return new OAuthProvider<Env>({
    apiRoute: '/v1/mcp',
    apiHandler: {
      fetch: (request: Request, _env: Env, ctx: any) => mcp(request, ctx.props),
    } as any,
    defaultHandler: {fetch: defaultFetch} as any,
    authorizeEndpoint: '/oauth/authorize',
    tokenEndpoint: '/oauth/token',
    clientRegistrationEndpoint: '/oauth/register',
    clientIdMetadataDocumentEnabled: true,
    scopesSupported: [SCOPE, 'offline_access'],
    requiredScopes: [SCOPE],
    resourceMetadata: {
      resource: `${env.PUBLIC_ORIGIN}/v1/mcp`,
      authorization_servers: [env.PUBLIC_ORIGIN],
      resource_name: 'Backstage (spike)',
    },
  })
}

let cached: {origin: string; provider: OAuthProvider<Env>} | undefined

export default {
  fetch(request: Request, env: Env, ctx: any): Promise<Response> {
    if (cached?.origin !== env.PUBLIC_ORIGIN)
      cached = {origin: env.PUBLIC_ORIGIN, provider: createProvider(env)}
    // Netlify calls the Worker on its own host. OAuth compares exact URLs, so
    // give the provider the address the client used.
    const {pathname, search} = new URL(request.url)
    const publicRequest = new Request(
      env.PUBLIC_ORIGIN + pathname + search,
      request as RequestInit,
    )
    return cached.provider.fetch(publicRequest, env, ctx)
  },
}
