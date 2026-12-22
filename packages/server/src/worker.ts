/**
 * Cloudflare Worker entry: the Backstage server on D1 + R2, with Studio
 * sign-in, and, when the bindings below exist, the Claude connector. Configure
 * it in `wrangler.toml`; secrets are listed there.
 *
 * Without `RELAY`, `OAUTH_KV` and `PUBLIC_ORIGIN` it is the versions server
 * alone, as before.
 */
import {createConnector, isConnectorPath} from './connector/oauth'
import type {ConnectorDeps} from './connector/oauth'
import type {VersionsHandler} from './handler'
import {createVersionsHandler} from './handler'
import {d1Identity} from './identity/d1'
import type {GoogleConfig} from './identity/google'
import {AccountRelay} from './relay/accountRelay'
import type {RelayEnv} from './relay/accountRelay'
import {createRelayClient, createRelayGateway} from './relay/gateway'
import type {RelayNamespaceLike} from './relay/gateway'
import type {D1DatabaseLike, R2BucketLike} from './storage/cloudflare'
import {cloudflareStorage} from './storage/cloudflare'

/** The relay's Durable Object class: `wrangler.toml` names it. */
export {AccountRelay}

export interface VersionsWorkerEnv extends RelayEnv {
  /** D1 database with the tables from `migrations/`. */
  DB: D1DatabaseLike
  /** R2 bucket for version bodies. */
  VERSIONS_BUCKET: R2BucketLike
  /**
   * May create accounts over HTTP (`POST /v1/admin/accounts`). A Wrangler
   * secret; delete it once the accounts you need exist.
   */
  BACKSTAGE_VERSIONS_ROOT_KEY?: string
  /**
   * Encrypts each site's default key so the admin page can show it again. A
   * Wrangler secret; keep it for good (changing it means rotating every
   * site's default key).
   */
  BACKSTAGE_VERSIONS_KEY_SECRET?: string
  /** Path the Worker is mounted under, before `/v1`, e.g. `/versions`. */
  BACKSTAGE_VERSIONS_BASE_PATH?: string
  /**
   * Largest request body in bytes (default 32 MiB). On the Workers Free plan
   * (10 ms CPU per request) keep saves under the CPU limit with about
   * 1500000: larger saves then fail with a clear `too-large` error instead
   * of Cloudflare's CPU-limit error.
   */
  BACKSTAGE_VERSIONS_MAX_BODY_BYTES?: string
  /** Google OAuth client for sign-in (Studio's popup and the connector). */
  GOOGLE_CLIENT_ID?: string
  /** Its secret: a Wrangler secret. */
  GOOGLE_CLIENT_SECRET?: string
  /**
   * The redirect URI registered with Google for Studio's popup. Default:
   * `<the Worker's own origin>/v1/sign-in/callback`.
   */
  STUDIO_SIGN_IN_REDIRECT_URI?: string
  /** The relay: a Durable Object namespace for `AccountRelay`. */
  RELAY?: RelayNamespaceLike
  /** The connector's OAuth state (clients, grants, tokens): a KV namespace. */
  OAUTH_KV?: unknown
  /**
   * The origin people and agents use for the connector (the Netlify proxy),
   * e.g. `https://backstage.unseen.co`. Required for the connector.
   */
  PUBLIC_ORIGIN?: string
}

type Built = {
  handler: VersionsHandler
  connector?: ReturnType<typeof createConnector>
}

let cached: {env: VersionsWorkerEnv; built: Built} | undefined

function build(env: VersionsWorkerEnv): Built {
  const storage = cloudflareStorage({db: env.DB, bucket: env.VERSIONS_BUCKET})
  const store = d1Identity(env.DB)
  const google: GoogleConfig | undefined =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        }
      : undefined
  const relayNs = env.RELAY
  const connector =
    relayNs && env.OAUTH_KV && env.PUBLIC_ORIGIN
      ? createConnector(
          env.PUBLIC_ORIGIN.replace(/\/$/, ''),
          (): ConnectorDeps => ({
            store,
            directory: storage.directory,
            relay: createRelayClient(relayNs),
            google,
          }),
        )
      : undefined
  const handler = createVersionsHandler({
    storage,
    rootKey: env.BACKSTAGE_VERSIONS_ROOT_KEY || undefined,
    keySecret: env.BACKSTAGE_VERSIONS_KEY_SECRET || undefined,
    basePath: env.BACKSTAGE_VERSIONS_BASE_PATH || undefined,
    maxBodyBytes: Number(env.BACKSTAGE_VERSIONS_MAX_BODY_BYTES) || undefined,
    identity: {
      store,
      google,
      signInRedirectUri: env.STUDIO_SIGN_IN_REDIRECT_URI || undefined,
    },
    relay: relayNs && createRelayGateway(relayNs),
    hasConnectedClaude:
      connector &&
      ((personId, accountId) =>
        connector.hasConnectedClaude(
          env as Parameters<typeof connector.fetch>[1],
          personId,
          accountId,
        )),
  })
  return {handler, connector}
}

function built(env: VersionsWorkerEnv): Built {
  // Bindings don't change within an isolate.
  if (cached?.env !== env) cached = {env, built: build(env)}
  return cached.built
}

/** Builds the versions handler once per isolate. */
export function versionsWorkerHandler(env: VersionsWorkerEnv): VersionsHandler {
  return built(env).handler
}

const worker = {
  fetch(
    request: Request,
    env: VersionsWorkerEnv,
    ctx: unknown,
  ): Promise<Response> {
    const {handler, connector} = built(env)
    if (connector && isConnectorPath(new URL(request.url).pathname))
      return connector.fetch(
        request,
        env as Parameters<typeof connector.fetch>[1],
        ctx,
      )
    return handler(request)
  },
}

export default worker
