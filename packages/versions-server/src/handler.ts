import {
  decryptKey,
  encryptKey,
  generateKey,
  keyKind,
  safeEqual,
  sha256Hex,
  ulid,
} from './crypto'
import {adminAsset} from './adminUi/assets'
import {
  ID_PATTERN_SOURCE,
  VERSIONS_API_PREFIX,
  VERSIONS_API_VERSION,
  VERSIONS_LIMITS,
  VERSIONS_SERVER_NAME,
  VERSION_RESTORE_DAYS,
  VERSION_STATUSES,
} from './protocol'
import type {
  OnDiskStateLike,
  RemoteVersion,
  RemoteVersionMeta,
  SiteInfo,
  VersionList,
  VersionSource,
  VersionStatus,
  VersionSummary,
  VersionsErrorCode,
  VersionsHealth,
} from './protocol'
import type {
  KeyRecord,
  SiteRecord,
  VersionPatchRecord,
  VersionRecord,
  VersionScope,
  VersionsStorage,
} from './storage/types'
import {StorageConflictError} from './storage/types'

export interface VersionsHandlerOptions {
  storage: VersionsStorage
  /**
   * Key that may create accounts (`POST /v1/admin/accounts`), for
   * bootstrapping a deployment. Keep it in the server's secrets; leave it
   * unset once accounts exist.
   */
  rootKey?: string
  /**
   * Secret that encrypts each site's default key, so the admin page can show
   * it again. When set, creating a site also issues its default key
   * ("Everyone"). Keep it in the server's secrets; changing it makes the
   * stored default keys unreadable (rotate them to get new ones).
   */
  keySecret?: string
  /**
   * Path the server is mounted under, before `/v1`. Default: `''` (the
   * server owns the whole origin).
   */
  basePath?: string
  /** Largest request body, in bytes. Default: 32 MiB. */
  maxBodyBytes?: number
  /** Clock, for tests. */
  now?: () => Date
}

/** A web-standard handler: works anywhere `Request`/`Response` exist. */
export type VersionsHandler = (request: Request) => Promise<Response>

const ID = new RegExp(ID_PATTERN_SOURCE)
const KEY_ID = /^[0-9a-z]{10}$/
const VERSION_ID = /^[0-9A-Z]{26}$/
const DAY_MS = 24 * 60 * 60 * 1000

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: VersionsErrorCode,
    message: string,
  ) {
    super(message)
  }
}

const badRequest = (message: string) =>
  new HttpError(400, 'bad-request', message)
const notFound = (message = 'Not found.') =>
  new HttpError(404, 'not-found', message)
const forbidden = (message: string) => new HttpError(403, 'forbidden', message)

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** `allowEmptyHistory`: a project made in code with no state file has none. */
function isOnDiskState(
  value: unknown,
  allowEmptyHistory = false,
): value is OnDiskStateLike {
  return (
    isRecord(value) &&
    isRecord(value.sheetsById) &&
    Array.isArray(value.revisionHistory) &&
    (allowEmptyHistory || value.revisionHistory.length > 0) &&
    value.revisionHistory.every((r) => typeof r === 'string') &&
    typeof value.definitionVersion === 'string'
  )
}

/** A trimmed, non-empty string of at most `max` characters. */
function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value.trim() === '')
    throw badRequest(`\`${field}\` must be a non-empty string.`)
  const trimmed = value.trim()
  if (trimmed.length > max)
    throw badRequest(`\`${field}\` is longer than ${max} characters.`)
  return trimmed
}

function optionalText(
  value: unknown,
  field: string,
  max: number,
): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string')
    throw badRequest(`\`${field}\` must be a string.`)
  const trimmed = value.trim()
  if (trimmed.length > max)
    throw badRequest(`\`${field}\` is longer than ${max} characters.`)
  return trimmed === '' ? undefined : trimmed
}

function status(value: unknown): VersionStatus {
  if (!VERSION_STATUSES.includes(value as VersionStatus))
    throw badRequest(
      `\`status\` must be one of ${VERSION_STATUSES.join(', ')}.`,
    )
  return value as VersionStatus
}

function id(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID.test(value))
    throw badRequest(
      `\`${field}\` must be lowercase letters, digits and dashes (at most 63).`,
    )
  return value
}

function projectId(raw: string): string {
  let value: string
  try {
    value = decodeURIComponent(raw)
  } catch {
    throw badRequest('Bad project id.')
  }
  if (
    value === '' ||
    value.length > VERSIONS_LIMITS.projectId ||
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u001f\u007f]/.test(value)
  )
    throw badRequest('Bad project id.')
  return value
}

function source(value: unknown): VersionSource {
  if (value === undefined) return {env: 'remote'}
  if (!isRecord(value) || (value.env !== 'remote' && value.env !== 'dev'))
    throw badRequest("`source.env` must be 'remote' or 'dev'.")
  const out: VersionSource = {env: value.env}
  const url = optionalText(value.url, 'source.url', VERSIONS_LIMITS.sourceUrl)
  const buildId = optionalText(
    value.buildId,
    'source.buildId',
    VERSIONS_LIMITS.buildId,
  )
  if (url) out.url = url
  if (buildId) out.buildId = buildId
  return out
}

function summary(value: unknown, state: OnDiskStateLike): VersionSummary {
  if (value === undefined)
    return {changed: 0, sheets: Object.keys(state.sheetsById)}
  if (
    !isRecord(value) ||
    !Number.isInteger(value.changed) ||
    (value.changed as number) < 0 ||
    !Array.isArray(value.sheets) ||
    value.sheets.length > 1000 ||
    !value.sheets.every((s) => typeof s === 'string' && s.length <= 200)
  )
    throw badRequest('`summary` must be `{changed: number, sheets: string[]}`.')
  return {changed: value.changed as number, sheets: value.sheets as string[]}
}

/** The API's view of a stored version. */
function meta(record: VersionRecord): RemoteVersionMeta {
  const {deletedAt: _deleted, ...rest} = record
  return rest
}

type Auth = {kind: 'root'} | {kind: 'site' | 'admin'; key: KeyRecord}

export function createVersionsHandler(
  options: VersionsHandlerOptions,
): VersionsHandler {
  const {storage} = options
  const {directory, versions} = storage
  const basePath = (options.basePath ?? '').replace(/\/$/, '')
  const prefix = basePath + VERSIONS_API_PREFIX
  const maxBodyBytes = options.maxBodyBytes ?? VERSIONS_LIMITS.maxBodyBytes
  const now = options.now ?? (() => new Date())

  function cors(request: Request, headers: Headers) {
    const origin = request.headers.get('origin')
    // Keys are bearer tokens and there are no cookies, so any origin may
    // call; sites with `allowedOrigins` are checked per request.
    headers.set('access-control-allow-origin', origin ?? '*')
    headers.append('vary', 'Origin')
  }

  function json(request: Request, status: number, body: unknown): Response {
    const headers = new Headers({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    })
    cors(request, headers)
    return new Response(JSON.stringify(body), {status, headers})
  }

  /** `json()` for a body that is already JSON text. */
  function rawJson(request: Request, status: number, text: string): Response {
    const headers = new Headers({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    })
    cors(request, headers)
    return new Response(text, {status, headers})
  }

  async function readBody(request: Request): Promise<Record<string, unknown>> {
    const declared = Number(request.headers.get('content-length'))
    if (declared > maxBodyBytes)
      throw new HttpError(
        413,
        'too-large',
        `Body is larger than ${maxBodyBytes} bytes.`,
      )
    const bytes = await request.arrayBuffer()
    if (bytes.byteLength > maxBodyBytes)
      throw new HttpError(
        413,
        'too-large',
        `Body is larger than ${maxBodyBytes} bytes.`,
      )
    let parsed: unknown
    try {
      parsed = JSON.parse(new TextDecoder().decode(bytes))
    } catch {
      throw badRequest('Body must be JSON.')
    }
    if (!isRecord(parsed)) throw badRequest('Body must be a JSON object.')
    return parsed
  }

  async function authenticate(request: Request): Promise<Auth> {
    const header = request.headers.get('authorization') ?? ''
    const match = /^Bearer\s+(\S+)$/i.exec(header)
    if (!match)
      throw new HttpError(
        401,
        'unauthorized',
        'Send an access key as `authorization: Bearer <key>`.',
      )
    const key = match[1]
    if (options.rootKey && safeEqual(key, options.rootKey))
      return {kind: 'root'}
    const kind = keyKind(key)
    const record = kind && (await directory.findKeyByHash(await sha256Hex(key)))
    if (!record || record.kind !== kind || record.revokedAt)
      throw new HttpError(
        401,
        'unauthorized',
        'Access key not recognised, or revoked.',
      )
    return {kind: record.kind, key: record}
  }

  /** The site a site route names, if this key may use it. */
  async function siteFor(
    auth: Auth,
    siteId: string,
    request: Request,
  ): Promise<SiteRecord> {
    if (auth.kind === 'root')
      throw forbidden('The root key only creates accounts.')
    const site = await directory.getSite(siteId)
    const allowed =
      site &&
      (auth.kind === 'site'
        ? auth.key.siteId === site.id
        : auth.key.accountId === site.accountId)
    // Same answer for "no such site" and "not your site".
    if (!site || !allowed) throw forbidden('This key is not for that site.')
    const origin = request.headers.get('origin')
    if (
      auth.kind === 'site' &&
      origin &&
      site.allowedOrigins?.length &&
      !site.allowedOrigins.includes(origin)
    )
      throw forbidden(`Origin ${origin} is not allowed for this site.`)
    return site
  }

  function adminAccount(auth: Auth): string {
    if (auth.kind !== 'admin') throw forbidden('This needs an admin key.')
    return auth.key.accountId
  }

  async function adminSite(auth: Auth, siteId: string): Promise<SiteRecord> {
    const accountId = adminAccount(auth)
    const site = await directory.getSite(siteId)
    if (!site || site.accountId !== accountId) throw notFound('No such site.')
    return site
  }

  async function issueKey(
    kind: 'site' | 'admin',
    accountId: string,
    name: string,
    siteId?: string,
    isDefault = false,
  ) {
    const {id: keyId, key} = generateKey(kind)
    const record: KeyRecord = {
      id: keyId,
      kind,
      accountId,
      name,
      hash: await sha256Hex(key),
      createdAt: now().toISOString(),
    }
    if (siteId) record.siteId = siteId
    if (isDefault) {
      record.isDefault = true
      record.encryptedKey = await encryptKey(key, keyId, needKeySecret())
    }
    await directory.createKey(record)
    return {id: keyId, name, key, ...(isDefault ? {isDefault: true} : {})}
  }

  function needKeySecret(): string {
    if (!options.keySecret)
      throw badRequest(
        'This server has no key secret, so sites have no default key. Set BACKSTAGE_VERSIONS_KEY_SECRET.',
      )
    return options.keySecret
  }

  const DEFAULT_KEY_NAME = 'Everyone'

  /** The site's current (unrevoked) default key, if it has one. */
  async function defaultKeyOf(siteId: string) {
    const keys = await directory.listKeys({siteId})
    return keys.filter((k) => k.isDefault && !k.revokedAt).pop()
  }

  const publicKey = ({
    hash: _hash,
    encryptedKey: _encrypted,
    ...rest
  }: KeyRecord) => rest

  async function siteRoute(
    request: Request,
    auth: Auth,
    parts: string[],
  ): Promise<Response> {
    const method = request.method
    const site = await siteFor(auth, parts[0], request)

    if (parts.length === 1) {
      if (method !== 'GET') throw methodNotAllowed()
      if (auth.kind === 'root') throw forbidden('Not for the root key.') // narrows; siteFor already refused it
      const body: SiteInfo = {
        ok: true,
        site: {id: site.id, name: site.name},
        key: {id: auth.key.id, name: auth.key.name, kind: auth.key.kind},
      }
      return json(request, 200, body)
    }

    if (parts[1] !== 'projects' || parts.length < 4 || parts[3] !== 'versions')
      throw notFound()
    const scope: VersionScope = {
      accountId: site.accountId,
      siteId: site.id,
      projectId: projectId(parts[2]),
    }

    if (parts.length === 4) {
      if (method === 'GET') return listVersions(request, scope)
      if (method === 'POST') return saveVersion(request, scope)
      throw methodNotAllowed()
    }

    const versionId = parts[4]
    if (!VERSION_ID.test(versionId)) throw notFound('No such version.')

    if (parts.length === 6 && parts[5] === 'restore') {
      if (method !== 'POST') throw methodNotAllowed()
      const record = await versions.get(scope, versionId)
      if (!record) throw notFound('No such version.')
      if (!record.deletedAt)
        return json(request, 200, {ok: true, version: meta(record)})
      if (
        now().getTime() - Date.parse(record.deletedAt) >
        VERSION_RESTORE_DAYS * DAY_MS
      )
        throw notFound('That version was deleted too long ago to restore.')
      const restored = await versions.update(scope, versionId, {
        deletedAt: null,
        updatedAt: now().toISOString(),
      })
      if (!restored) throw notFound('No such version.')
      return json(request, 200, {ok: true, version: meta(restored)})
    }
    if (parts.length !== 5) throw notFound()

    const record = await versions.get(scope, versionId)
    if (!record || record.deletedAt) throw notFound('No such version.')

    if (method === 'GET') {
      // Splice the stored text in rather than parse and re-serialize the
      // state: on Workers that's most of the CPU time of a large version.
      const text = await versions.getBodyText?.(scope, versionId)
      if (
        text !== undefined &&
        text.startsWith('{"state":') &&
        text.endsWith('}')
      ) {
        const metaJson = JSON.stringify(meta(record))
        return rawJson(
          request,
          200,
          `{"ok":true,"version":${metaJson.slice(0, -1)},${text.slice(1)}}`,
        )
      }
      const stored = await versions.getBody(scope, versionId)
      if (!stored) throw notFound('No such version.')
      const version: RemoteVersion = {...meta(record), ...stored}
      return json(request, 200, {ok: true, version})
    }

    if (method === 'PATCH') {
      const body = await readBody(request)
      const patch: VersionPatchRecord = {updatedAt: now().toISOString()}
      if (body.label !== undefined)
        patch.label = text(body.label, 'label', VERSIONS_LIMITS.label)
      if (body.note !== undefined)
        patch.note =
          optionalText(body.note, 'note', VERSIONS_LIMITS.note) ?? null
      if (body.status !== undefined) patch.status = status(body.status)
      const updated = await versions.update(scope, versionId, patch)
      if (!updated) throw notFound('No such version.')
      return json(request, 200, {ok: true, version: meta(updated)})
    }

    if (method === 'DELETE') {
      const at = now().toISOString()
      await versions.update(scope, versionId, {deletedAt: at, updatedAt: at})
      return json(request, 200, {ok: true})
    }

    throw methodNotAllowed()
  }

  async function listVersions(
    request: Request,
    scope: VersionScope,
  ): Promise<Response> {
    const params = new URL(request.url).searchParams
    const rawLimit = params.get('limit')
    let limit = VERSIONS_LIMITS.defaultListLimit
    if (rawLimit !== null) {
      limit = Number(rawLimit)
      if (!Number.isInteger(limit) || limit < 1)
        throw badRequest('`limit` must be a positive integer.')
      limit = Math.min(limit, VERSIONS_LIMITS.listLimit)
    }
    const rawStatus = params.get('status')
    const cursor = params.get('cursor') ?? undefined
    if (cursor !== undefined && !VERSION_ID.test(cursor))
      throw badRequest('Bad cursor.')
    const rawDeleted = params.get('deleted')
    if (rawDeleted !== null && rawDeleted !== 'include')
      throw badRequest('`deleted` can only be `include`.')
    const includeDeleted = rawDeleted === 'include'
    const page = await versions.list(scope, {
      limit,
      cursor,
      status: rawStatus === null ? undefined : status(rawStatus),
      includeDeleted,
    })
    const body: VersionList = {
      ok: true,
      // Deleted versions say so; otherwise `deletedAt` never shows.
      items: page.items.map((v) => (includeDeleted ? v : meta(v))),
    }
    if (page.cursor) body.cursor = page.cursor
    return json(request, 200, body)
  }

  async function saveVersion(
    request: Request,
    scope: VersionScope,
  ): Promise<Response> {
    const body = await readBody(request)
    if (!isOnDiskState(body.state))
      throw badRequest('`state` must be a project state (OnDiskState).')
    if (!isOnDiskState(body.baseState, true))
      throw badRequest('`baseState` must be a project state (OnDiskState).')
    if (!isRecord(body.author)) throw badRequest('`author` must be `{name}`.')
    const author: RemoteVersionMeta['author'] = {
      name: text(body.author.name, 'author.name', VERSIONS_LIMITS.authorName),
    }
    const authorId = optionalText(
      body.author.id,
      'author.id',
      VERSIONS_LIMITS.authorId,
    )
    if (authorId) author.id = authorId

    const createdAt = now()
    const record: VersionRecord = {
      id: ulid(createdAt.getTime()),
      site: scope.siteId,
      projectId: scope.projectId,
      label: text(body.label, 'label', VERSIONS_LIMITS.label),
      author,
      createdAt: createdAt.toISOString(),
      updatedAt: createdAt.toISOString(),
      source: source(body.source),
      revision: body.state.revisionHistory[0],
      definitionVersion: body.state.definitionVersion,
      summary: summary(body.summary, body.state),
      status: 'open',
    }
    const note = optionalText(body.note, 'note', VERSIONS_LIMITS.note)
    if (note) record.note = note
    const baseRevision = body.baseState.revisionHistory[0]
    if (baseRevision) record.baseRevision = baseRevision

    await versions.create(scope, record, {
      state: body.state,
      baseState: body.baseState,
    })
    return json(request, 201, {ok: true, version: meta(record)})
  }

  async function adminRoute(
    request: Request,
    auth: Auth,
    parts: string[],
  ): Promise<Response> {
    const method = request.method

    if (parts[0] === 'accounts' && parts.length === 1) {
      if (auth.kind !== 'root')
        throw forbidden('Only the root key manages accounts.')
      if (method === 'GET')
        return json(request, 200, {
          ok: true,
          accounts: await directory.listAccounts(),
        })
      if (method === 'POST') {
        const body = await readBody(request)
        const account = {
          id: id(body.id, 'id'),
          name: text(body.name ?? body.id, 'name', VERSIONS_LIMITS.siteName),
          createdAt: now().toISOString(),
        }
        await directory.createAccount(account)
        const adminKey = await issueKey(
          'admin',
          account.id,
          optionalText(body.keyName, 'keyName', VERSIONS_LIMITS.keyName) ??
            'admin',
        )
        return json(request, 201, {ok: true, account, adminKey})
      }
      throw methodNotAllowed()
    }

    if (parts[0] !== 'sites') throw notFound()
    const accountId = adminAccount(auth)

    if (parts.length === 1) {
      if (method === 'GET')
        return json(request, 200, {
          ok: true,
          sites: await directory.listSites(accountId),
        })
      if (method === 'POST') {
        const body = await readBody(request)
        const at = now().toISOString()
        const site: SiteRecord = {
          id: id(body.id, 'id'),
          accountId,
          name: text(body.name ?? body.id, 'name', VERSIONS_LIMITS.siteName),
          createdAt: at,
          updatedAt: at,
        }
        const origins = allowedOrigins(body.allowedOrigins)
        if (origins) site.allowedOrigins = origins
        await directory.createSite(site)
        const defaultKey = options.keySecret
          ? await issueKey('site', accountId, DEFAULT_KEY_NAME, site.id, true)
          : undefined
        return json(request, 201, {ok: true, site, defaultKey})
      }
      throw methodNotAllowed()
    }

    const site = await adminSite(auth, parts[1])

    if (parts.length === 2) {
      if (method === 'GET') return json(request, 200, {ok: true, site})
      if (method === 'PATCH') {
        const body = await readBody(request)
        const patch: Parameters<typeof directory.updateSite>[1] = {
          updatedAt: now().toISOString(),
        }
        if (body.name !== undefined)
          patch.name = text(body.name, 'name', VERSIONS_LIMITS.siteName)
        if (body.allowedOrigins !== undefined)
          patch.allowedOrigins = allowedOrigins(body.allowedOrigins) ?? []
        const updated = await directory.updateSite(site.id, patch)
        return json(request, 200, {ok: true, site: updated})
      }
      throw methodNotAllowed()
    }

    if (parts[2] === 'projects' && parts.length === 3) {
      if (method !== 'GET') throw methodNotAllowed()
      return json(request, 200, {
        ok: true,
        projects: await versions.listProjects({accountId, siteId: site.id}),
      })
    }

    if (parts[2] === 'default-key' && parts.length === 3) {
      if (method === 'GET') {
        const current = await defaultKeyOf(site.id)
        if (!current?.encryptedKey)
          throw notFound('This site has no default key yet.')
        let key: string
        try {
          key = await decryptKey(
            current.encryptedKey,
            current.id,
            needKeySecret(),
          )
        } catch (e) {
          if (e instanceof HttpError) throw e
          throw new HttpError(
            409,
            'conflict',
            "The default key can't be decrypted with this server's key secret. Rotate it to make a new one.",
          )
        }
        return json(request, 200, {
          ok: true,
          key: {...publicKey(current), key},
        })
      }
      if (method === 'POST') {
        // Rotate (or create): the old default key stops working.
        needKeySecret()
        const at = now().toISOString()
        for (const k of await directory.listKeys({siteId: site.id}))
          if (k.isDefault && !k.revokedAt) await directory.revokeKey(k.id, at)
        const key = await issueKey(
          'site',
          accountId,
          DEFAULT_KEY_NAME,
          site.id,
          true,
        )
        return json(request, 201, {ok: true, key})
      }
      throw methodNotAllowed()
    }

    if (parts[2] !== 'keys') throw notFound()

    if (parts.length === 3) {
      if (method === 'GET')
        return json(request, 200, {
          ok: true,
          keys: (await directory.listKeys({siteId: site.id})).map(publicKey),
        })
      if (method === 'POST') {
        const body = await readBody(request)
        const key = await issueKey(
          'site',
          accountId,
          text(body.name, 'name', VERSIONS_LIMITS.keyName),
          site.id,
        )
        return json(request, 201, {ok: true, key})
      }
      throw methodNotAllowed()
    }

    if (parts.length === 4) {
      if (method !== 'DELETE') throw methodNotAllowed()
      const keyId = parts[3]
      const keys = KEY_ID.test(keyId)
        ? await directory.listKeys({siteId: site.id})
        : []
      if (!keys.some((k) => k.id === keyId)) throw notFound('No such key.')
      const revoked = await directory.revokeKey(keyId, now().toISOString())
      return json(request, 200, {ok: true, key: revoked && publicKey(revoked)})
    }

    throw notFound()
  }

  return async function handle(request: Request): Promise<Response> {
    try {
      const url = new URL(request.url)
      // The admin page: static files outside the API, same origin.
      if (request.method === 'GET' || request.method === 'HEAD') {
        if (basePath && url.pathname === basePath)
          return new Response(null, {
            status: 308,
            headers: {location: `${basePath}/`},
          })
        const asset = adminAsset(url.pathname.slice(basePath.length))
        if (asset && url.pathname.startsWith(basePath))
          return new Response(request.method === 'HEAD' ? null : asset.body, {
            status: 200,
            headers: asset.headers,
          })
      }
      if (url.pathname !== prefix && !url.pathname.startsWith(prefix + '/'))
        throw notFound()

      if (request.method === 'OPTIONS') {
        const headers = new Headers({
          'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
          'access-control-allow-headers': 'authorization, content-type',
          'access-control-max-age': '600',
        })
        cors(request, headers)
        return new Response(null, {status: 204, headers})
      }

      const parts = url.pathname
        .slice(prefix.length)
        .split('/')
        .filter((p) => p !== '')

      if (parts.length === 1 && parts[0] === 'health') {
        if (request.method !== 'GET') throw methodNotAllowed()
        const body: VersionsHealth = {
          ok: true,
          name: VERSIONS_SERVER_NAME,
          apiVersion: VERSIONS_API_VERSION,
        }
        return json(request, 200, body)
      }

      if (parts[0] !== 'sites' && parts[0] !== 'admin') throw notFound()
      const auth = await authenticate(request)
      if (parts[0] === 'sites') {
        if (parts.length < 2) throw notFound()
        return await siteRoute(request, auth, parts.slice(1))
      }
      if (parts.length < 2) throw notFound()
      return await adminRoute(request, auth, parts.slice(1))
    } catch (e) {
      if (e instanceof HttpError)
        return json(request, e.status, {
          ok: false,
          error: e.code,
          message: e.message,
        })
      if (e instanceof StorageConflictError)
        return json(request, 409, {
          ok: false,
          error: 'conflict',
          message: e.message,
        })
      return json(request, 500, {
        ok: false,
        error: 'server',
        message: 'The versions server failed to handle this request.',
      })
    }
  }
}

function methodNotAllowed() {
  return new HttpError(405, 'bad-request', 'Method not allowed here.')
}

function allowedOrigins(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined
  if (
    !Array.isArray(value) ||
    value.length > 50 ||
    !value.every((o) => {
      if (typeof o !== 'string') return false
      try {
        return new URL(o).origin === o
      } catch {
        return false
      }
    })
  )
    throw badRequest(
      '`allowedOrigins` must be a list of origins like `https://review.example.com`.',
    )
  return value.length ? (value as string[]) : undefined
}
