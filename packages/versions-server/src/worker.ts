/**
 * Cloudflare Worker entry: the versions server on D1 + R2. Configure it in
 * `wrangler.toml`; set the root key with
 * `wrangler secret put BACKSTAGE_VERSIONS_ROOT_KEY`.
 */
import type {VersionsHandler} from './handler'
import {createVersionsHandler} from './handler'
import type {D1DatabaseLike, R2BucketLike} from './storage/cloudflare'
import {cloudflareStorage} from './storage/cloudflare'

export interface VersionsWorkerEnv {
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
}

let cached: {env: VersionsWorkerEnv; handler: VersionsHandler} | undefined

/** Builds the handler once per isolate (bindings don't change within one). */
export function versionsWorkerHandler(env: VersionsWorkerEnv): VersionsHandler {
  if (cached?.env !== env)
    cached = {
      env,
      handler: createVersionsHandler({
        storage: cloudflareStorage({db: env.DB, bucket: env.VERSIONS_BUCKET}),
        rootKey: env.BACKSTAGE_VERSIONS_ROOT_KEY || undefined,
        keySecret: env.BACKSTAGE_VERSIONS_KEY_SECRET || undefined,
        basePath: env.BACKSTAGE_VERSIONS_BASE_PATH || undefined,
        maxBodyBytes:
          Number(env.BACKSTAGE_VERSIONS_MAX_BODY_BYTES) || undefined,
      }),
    }
  return cached.handler
}

const worker = {
  fetch(request: Request, env: VersionsWorkerEnv): Promise<Response> {
    return versionsWorkerHandler(env)(request)
  },
}

export default worker
