/**
 * The connector's OAuth: an agent (Claude) signs a person in with Google and
 * gets a token for `/v1/mcp`. Built on `@cloudflare/workers-oauth-provider`
 * (proven in `spikes/connector`).
 *
 * People get here the same way Studio's popup does: a Google Workspace domain
 * that an account lists in `account_domains`, then a membership. Nothing in
 * this file names a company or a domain. The other way in is Claude's
 * organisation auto-connect, in `claude.ts`.
 */
import {
  AuthorizationError,
  CimdFetchError,
  OAuthProvider,
  authorizationErrorRedirect,
  getOAuthApi,
} from '@cloudflare/workers-oauth-provider'
import type {
  ConsentDescription,
  OAuthHelpers,
  OAuthProviderOptions,
} from '@cloudflare/workers-oauth-provider'
import {handleMcpJsonRpc} from '@unseenco/backstage/dev-server/mcp-core'
import {randomToken, sha256Base64Url} from '../crypto'
import {exchangeGoogleCode, googleAuthorizeUrl} from '../identity/google'
import type {GoogleConfig} from '../identity/google'
import {personForGoogle} from '../identity/people'
import type {IdentityStore} from '../identity/types'
import {escapeHtml, messagePage, signInPage} from '../pages'
import type {RelayClient} from '../relay/gateway'
import type {Directory} from '../storage/types'
import {createConnectorBackend, reachableAccounts} from './backend'
import {claudeAutoConnect, hasConnectedClaude} from './claude'

/** What the Worker gives the connector. */
export type ConnectorDeps = {
  store: IdentityStore
  directory: Directory
  relay: RelayClient
  google?: GoogleConfig
  now?: () => Date
}

/** The environment the OAuth library needs. */
export interface ConnectorEnv {
  /** KV namespace where the library keeps clients, grants and tokens. */
  OAUTH_KV: unknown
  OAUTH_PROVIDER?: OAuthHelpers
  /** Origin people and agents use (the proxy), not the Worker's own host. */
  PUBLIC_ORIGIN: string
}

/** Sent with each token: who it is for. */
type Props = {
  personId: string
  agentName: string
  /** Set by Claude's auto-connect: this account's sites and no others. */
  accountId?: string
}

const SCOPE = 'studio'

function consentPage(
  details: ConsentDescription,
  handle: string,
  headers: Headers,
): Response {
  const row = (label: string, value: string, warn = false) =>
    `<div><dt>${label}</dt><dd${
      warn ? ' class="warn"' : ''
    }>${value}</dd></div>`
  return signInPage({
    title: `Connect ${details.clientName} to Backstage?`,
    headers,
    body: `<p>It can work in the Studio tabs you have open, as you:</p>
<ul>
<li>See the projects, objects and keyframes in them.</li>
<li>Suggest edits. Each one is a preview until you apply or discard it.</li>
</ul>
<dl>
${
  details.clientDomain
    ? row(
        'Published by',
        `<strong>${escapeHtml(details.clientDomain)}</strong>`,
      )
    : row('Published by', 'Not verified: the app gave its own name', true)
}
${row('Access goes to', `<strong>${escapeHtml(details.redirectHost)}</strong>`)}
</dl>
${
  details.redirectIsLoopback
    ? '<p class="warn">This sends access to an app on your computer. Continue only if you just started signing in from it.</p>'
    : ''
}
<form method="post">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
<button class="primary" name="decision" value="approve">Continue with Google</button>
<button name="decision" value="deny">Cancel</button>
</form>
<p>Use the Google account you sign in to Studio with.</p>`,
  })
}

const redirect = (location: string, headers = new Headers()) => {
  headers.set('location', location)
  return new Response(null, {status: 302, headers})
}

const CANT_CONNECT = "Couldn't connect"

type UpstreamData = {verifier: string; nonce: string}

export function createConnector(
  publicOrigin: string,
  getDeps: (env: ConnectorEnv) => ConnectorDeps,
) {
  const callbackUrl = `${publicOrigin}/oauth/callback`

  async function signIn(
    request: Request,
    env: ConnectorEnv,
    deps: ConnectorDeps,
  ): Promise<Response> {
    const oauth = env.OAUTH_PROVIDER!
    const url = new URL(request.url)
    const now = deps.now ?? (() => new Date())

    if (url.pathname === '/oauth/authorize' && request.method === 'GET') {
      const authRequest = await oauth.parseAuthRequest(request)
      const details = await oauth.describeConsent(authRequest)
      const consent = await oauth.beginConsent(authRequest)
      return consentPage(details, consent.handle, consent.headers)
    }

    if (url.pathname === '/oauth/authorize' && request.method === 'POST') {
      const form = await request.formData()
      const handle = String(form.get('handle'))
      if (form.get('decision') !== 'approve') {
        const denied = await oauth.denyConsent(request, handle)
        return new Response(null, {status: 302, headers: denied.headers})
      }
      if (!deps.google)
        return messagePage(
          CANT_CONNECT,
          'Google sign-in is not set up on this server.',
          503,
        )

      const approved = await oauth.approveConsent(request, handle)
      const verifier = randomToken(32)
      const nonce = randomToken(16)
      const data: UpstreamData = {verifier, nonce}
      const {state, headers} = await oauth.beginUpstream(approved.request, {
        data,
        headers: approved.headers,
      })
      return redirect(
        googleAuthorizeUrl(deps.google, {
          redirectUri: callbackUrl,
          state,
          challenge: await sha256Base64Url(verifier),
          nonce,
        }),
        headers,
      )
    }

    if (url.pathname === '/oauth/callback' && deps.google) {
      const {
        request: original,
        data,
        headers,
      } = await oauth.finishUpstream<UpstreamData>(request)
      const code = url.searchParams.get('code')
      const deny = () =>
        redirect(authorizationErrorRedirect(original, 'access_denied'), headers)
      if (!code) return deny()
      let person
      try {
        const profile = await exchangeGoogleCode(
          deps.google,
          {
            code,
            verifier: data.verifier,
            redirectUri: callbackUrl,
            nonce: data.nonce,
          },
          now(),
        )
        person =
          profile &&
          (await personForGoogle(deps.store, profile, now().toISOString()))
      } catch {
        return deny()
      }
      // Someone who belongs to no account has nothing an agent could reach.
      if (!person || (await deps.store.listMemberships(person.id)).length === 0)
        return deny()
      const client = await oauth.lookupClient(original.clientId)
      const props: Props = {
        personId: person.id,
        agentName: (client?.clientName || 'Agent').slice(0, 200),
      }
      const {redirectTo} = await oauth.completeAuthorization({
        request: original,
        userId: person.id,
        metadata: {},
        scope: original.scope,
        props,
      })
      return redirect(redirectTo, headers)
    }

    return messagePage('Not found', 'There is no page at this address.', 404)
  }

  async function mcp(
    request: Request,
    env: ConnectorEnv,
    props: Props,
  ): Promise<Response> {
    const deps = getDeps(env)
    // The token outlives a membership; the access doesn't.
    if ((await reachableAccounts(deps.store, props)).length === 0)
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: {code: -32001, message: 'This person has no access any more.'},
        }),
        {
          status: 403,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          },
        },
      )
    return handleMcpJsonRpc(request, {
      backend: createConnectorBackend({
        personId: props.personId,
        agentName: props.agentName,
        accountId: props.accountId,
        store: deps.store,
        directory: deps.directory,
        relay: deps.relay,
        now: deps.now,
      }),
      serverName: 'backstage',
      serverVersion: '1',
    })
  }

  /** Why an auto-connect was refused, for its answer. */
  const refusals = new WeakMap<Request, string>()

  const options: OAuthProviderOptions<ConnectorEnv> = {
    apiRoute: '/v1/mcp',
    apiHandler: {
      fetch: (request: Request, env: ConnectorEnv, ctx: {props: Props}) =>
        mcp(request, env, ctx.props),
    } as never,
    defaultHandler: {
      async fetch(request: Request, env: ConnectorEnv) {
        try {
          return await signIn(request, env, getDeps(env))
        } catch (error) {
          if (error instanceof AuthorizationError && error.redirectTo)
            return redirect(error.redirectTo)
          if (error instanceof AuthorizationError)
            return messagePage(
              CANT_CONNECT,
              `Go back to the app and connect again. (${error.description})`,
              400,
            )
          if (error instanceof CimdFetchError)
            return messagePage(
              CANT_CONNECT,
              'This app could not be verified.',
              400,
            )
          throw error
        }
      },
    } as never,
    authorizeEndpoint: '/oauth/authorize',
    tokenEndpoint: '/oauth/token',
    clientRegistrationEndpoint: '/oauth/register',
    clientIdMetadataDocumentEnabled: true,
    scopesSupported: [SCOPE, 'offline_access'],
    requiredScopes: [SCOPE],
    resourceMetadata: {
      resource: `${publicOrigin}/v1/mcp`,
      authorization_servers: [publicOrigin],
      resource_name: 'Backstage',
    },
    enterpriseManagedAuthorization: claudeAutoConnect(
      getDeps,
      SCOPE,
      (request, why) => refusals.set(request, why),
    ),
  }
  const provider = new OAuthProvider<ConnectorEnv>(options)

  return {
    /** Whether this person has connected Claude (see `hasConnectedClaude`). */
    hasConnectedClaude(
      env: ConnectorEnv,
      personId: string,
      accountId: string,
    ): Promise<boolean> {
      return hasConnectedClaude(
        getOAuthApi(options, env),
        personId,
        accountId,
        (getDeps(env).now ?? (() => new Date()))(),
      )
    },

    /**
     * Netlify calls the Worker on its own host, but OAuth compares exact
     * URLs, so the provider gets the address the agent used.
     */
    async fetch(
      request: Request,
      env: ConnectorEnv,
      ctx: unknown,
    ): Promise<Response> {
      const {pathname, search} = new URL(request.url)
      const forwarded = new Request(
        publicOrigin + pathname + search,
        request as RequestInit,
      )
      const response = await provider.fetch(forwarded, env, ctx as never)
      const why = refusals.get(forwarded)
      if (why === undefined || response.ok) return response
      // Claude shows its admins the description when they test the connection.
      const headers = new Headers(response.headers)
      headers.delete('content-length')
      return new Response(
        JSON.stringify({error: 'access_denied', error_description: why}),
        {status: response.status, headers},
      )
    },
  }
}

/** Paths the connector answers; everything else is the versions API. */
export function isConnectorPath(pathname: string): boolean {
  return (
    pathname === '/v1/mcp' ||
    pathname.startsWith('/oauth/') ||
    pathname.startsWith('/.well-known/')
  )
}
