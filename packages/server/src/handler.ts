import {
  decryptKey,
  encryptKey,
  generateKey,
  keyKind,
  parseSessionToken,
  safeEqual,
  sha256Hex,
  ulid,
} from './crypto'
import {isAllowedOriginEntry, originIsAllowed} from './allowedOrigins'
import {createStudioSignIn, studioPerson} from './identity/studioSignIn'
import type {GoogleConfig} from './identity/google'
import type {
  IdentityStore,
  PersonRecord,
  StudioSessionRecord,
} from './identity/types'
import {sessionFromSubprotocols} from './relayProtocol'
import {STUDIO_SESSION_PREFIX} from './studioAuthProtocol'
import {adminAsset} from './adminUi/assets'
import {isClaudeIssuer} from './connector/claude'
import {HttpError} from './httpError'
import {
  ANSWERED_REQUEST_DAYS,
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
  PublishRequestList,
  RemoteVersion,
  RemoteVersionMeta,
  SiteInfo,
  VersionAuthor,
  VersionList,
  VersionSource,
  VersionStatus,
  VersionSummary,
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
  /**
   * People, Studio sign-in and Studio sessions. Leave it out (as the
   * self-hosted Node server does) and only keys work: the sign-in routes
   * don't exist and a `bs_user_` session is just an unknown key.
   */
  identity?: {
    store: IdentityStore
    /** Without it the sign-in popup says it isn't set up. */
    google?: GoogleConfig
    /**
     * The redirect URI registered with Google for Studio's popup. Default:
     * the request's own origin plus `/v1/sign-in/callback`, which is the
     * Worker's own host, never a proxy's.
     */
    signInRedirectUri?: string
  }
  /**
   * The live relay to open Studio tabs, which only the hosted Worker has.
   * Without it `/v1/sites/<id>/relay` doesn't exist.
   */
  relay?: RelayGateway
  /**
   * Whether a person has connected Claude, which only a server with the
   * connector knows. Studio then leaves those steps out.
   */
  hasConnectedClaude?: (personId: string, accountId: string) => Promise<boolean>
  /** Clock, for tests. */
  now?: () => Date
}

/** Who a relay socket belongs to. The server sets this, a tab can't. */
export type RelayWho = {
  accountId: string
  siteId: string
  personId: string
  /** The Studio session the tab connected with: revoking it closes the socket. */
  authSessionId: string
  /** When that session ends (ISO date): the socket is closed then, not only at the upgrade. */
  expiresAt: string
}

/** The hosted Worker's relay, as the handler sees it. */
export interface RelayGateway {
  /** Takes over the WebSocket upgrade for a signed-in person's tab. */
  connect(request: Request, who: RelayWho): Promise<Response>
  /** Closes the account's matching sockets (all that match every field given). */
  disconnect(
    accountId: string,
    match: {authSessionId?: string; siteId?: string},
  ): Promise<void>
}

/** A web-standard handler: works anywhere `Request`/`Response` exist. */
export type VersionsHandler = (request: Request) => Promise<Response>

const ID = new RegExp(ID_PATTERN_SOURCE)
const KEY_ID = /^[0-9a-z]{10}$/
const VERSION_ID = /^[0-9A-Z]{26}$/
const DAY_MS = 24 * 60 * 60 * 1000

const badRequest = (message: string) =>
  new HttpError(400, 'bad-request', message)
const notFound = (message = 'Not found.') =>
  new HttpError(404, 'not-found', message)
const forbidden = (message: string) => new HttpError(403, 'forbidden', message)
const conflict = (message: string) => new HttpError(409, 'conflict', message)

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

/**
 * Who is behind a request: the signed-in person, whatever the body says, or
 * the name (and id) given with a key.
 */
function who(auth: Auth, value: unknown, field: string): VersionAuthor {
  if (auth.kind === 'session')
    return {id: auth.person.id, name: auth.person.name}
  if (!isRecord(value)) throw badRequest(`\`${field}\` must be \`{name}\`.`)
  const out: VersionAuthor = {
    name: text(value.name, `${field}.name`, VERSIONS_LIMITS.authorName),
  }
  const authorId = optionalText(
    value.id,
    `${field}.id`,
    VERSIONS_LIMITS.authorId,
  )
  if (authorId) out.id = authorId
  return out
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

type Auth =
  | {kind: 'root'}
  | {kind: 'site' | 'admin'; key: KeyRecord}
  | {kind: 'session'; session: StudioSessionRecord; person: PersonRecord}

/**
 * Renaming, editing the note of, deleting and restoring a version: a key may
 * for any of its site's versions, a signed-in person only for their own. A
 * version saved with a key has no person behind it, so only a key changes it.
 */
function assertMayChange(auth: Auth, record: VersionRecord, what: string) {
  if (auth.kind === 'session' && record.author.id !== auth.person.id)
    throw forbidden(
      `You can only ${what} versions you saved while signed in. The site's access key can ${what} any version.`,
    )
}

export function createVersionsHandler(
  options: VersionsHandlerOptions,
): VersionsHandler {
  const {storage} = options
  const {directory, versions} = storage
  const basePath = (options.basePath ?? '').replace(/\/$/, '')
  const prefix = basePath + VERSIONS_API_PREFIX
  const maxBodyBytes = options.maxBodyBytes ?? VERSIONS_LIMITS.maxBodyBytes
  const now = options.now ?? (() => new Date())
  const {identity, relay} = options
  const signIn =
    identity &&
    createStudioSignIn({
      store: identity.store,
      directory,
      google: identity.google,
      callbackPath: prefix + '/sign-in/callback',
      redirectUri: identity.signInRedirectUri,
      now,
    })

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
    if (key.startsWith(STUDIO_SESSION_PREFIX)) return authenticateSession(key)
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

  /** A Studio session token's session and person; refused if it's no good. */
  async function authenticateSession(token: string): Promise<Auth> {
    const refused = () =>
      new HttpError(
        401,
        'unauthorized',
        'Studio session not recognised, expired or signed out.',
      )
    const parsed = identity && parseSessionToken(token)
    if (!identity || !parsed) throw refused()
    const session = await identity.store.getSession(parsed.id)
    if (
      !session ||
      session.revokedAt ||
      Date.parse(session.expiresAt) <= now().getTime() ||
      !safeEqual(await sha256Hex(parsed.secret), session.secretHash)
    )
      throw refused()
    const person = await identity.store.getPerson(session.personId)
    if (!person) throw refused()
    return {kind: 'session', session, person}
  }

  /**
   * How far a signed-in person is with connecting Claude, from what the
   * server has seen: never a guess from their email. Only a hint for Studio,
   * so a failure to look it up says nothing instead of failing the request.
   */
  async function claudeSetup(
    personId: string,
    accountId: string,
  ): Promise<SiteInfo['claude']> {
    if (!options.hasConnectedClaude || !identity) return undefined
    try {
      if (await options.hasConnectedClaude(personId, accountId))
        return 'connected'
      return (await identity.store.listIssuers(accountId)).length > 0
        ? 'automatic'
        : undefined
    } catch {
      return undefined
    }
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
      (auth.kind === 'session'
        ? auth.session.siteId === site.id &&
          // Membership is looked up each time, so removing someone ends
          // their sessions at once.
          (await identity!.store.isMember(site.accountId, auth.person.id))
        : auth.kind === 'site'
          ? auth.key.siteId === site.id
          : auth.key.accountId === site.accountId)
    // Same answer for "no such site" and "not your site".
    if (!site || !allowed) throw forbidden('This key is not for that site.')
    const origin = request.headers.get('origin')
    if (auth.kind === 'session') {
      // A session belongs to the page it was made on, and that page has to
      // still be on the site's list.
      if (!originIsAllowed(site.allowedOrigins, auth.session.origin))
        throw forbidden('Sign-in is no longer allowed from that page.')
      if (origin && origin !== auth.session.origin)
        throw forbidden(`This session is for another origin than ${origin}.`)
    } else if (
      auth.kind === 'site' &&
      origin &&
      site.allowedOrigins?.length &&
      !originIsAllowed(site.allowedOrigins, origin)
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
      const claude =
        auth.kind === 'session' && site.mcpEnabled
          ? await claudeSetup(auth.person.id, site.accountId)
          : undefined
      const body: SiteInfo = {
        ok: true,
        site: {id: site.id, name: site.name},
        key:
          auth.kind === 'session'
            ? {id: auth.session.id, name: auth.person.name, kind: 'user'}
            : {id: auth.key.id, name: auth.key.name, kind: auth.key.kind},
        ...(site.mcpEnabled ? {mcpEnabled: true} : {}),
        ...(auth.kind === 'session' ? {person: studioPerson(auth.person)} : {}),
        ...(claude ? {claude} : {}),
      }
      return json(request, 200, body)
    }

    if (parts[1] === 'session' && parts.length === 2) {
      // Signing out: only a session can end itself.
      if (method !== 'DELETE') throw methodNotAllowed()
      if (auth.kind !== 'session')
        throw badRequest('Only a Studio session can sign out.')
      await identity!.store.revokeSession(auth.session.id, now().toISOString())
      await relay?.disconnect(site.accountId, {authSessionId: auth.session.id})
      return json(request, 200, {ok: true})
    }

    if (parts[1] === 'requests' && parts.length === 2) {
      if (method !== 'GET') throw methodNotAllowed()
      const since = now().getTime() - ANSWERED_REQUEST_DAYS * DAY_MS
      const items = await versions.listRequests(
        {accountId: site.accountId, siteId: site.id},
        {
          answeredSince: new Date(since).toISOString(),
          limit: VERSIONS_LIMITS.requestsLimit,
        },
      )
      const body: PublishRequestList = {ok: true, items: items.map(meta)}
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
      if (method === 'POST') return saveVersion(request, auth, scope)
      throw methodNotAllowed()
    }

    const versionId = parts[4]
    if (!VERSION_ID.test(versionId)) throw notFound('No such version.')

    if (parts.length === 6 && parts[5] === 'restore') {
      if (method !== 'POST') throw methodNotAllowed()
      const record = await versions.get(scope, versionId)
      if (!record) throw notFound('No such version.')
      assertMayChange(auth, record, 'restore')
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
    const forRequest = parts.length === 6 && parts[5] === 'request'
    if (parts.length !== 5 && !forRequest) throw notFound()

    const record = await versions.get(scope, versionId)
    if (!record || record.deletedAt) throw notFound('No such version.')

    if (forRequest) {
      if (method === 'POST') return askToPublish(request, auth, scope, record)
      if (method === 'DELETE') return withdraw(request, auth, scope, record)
      throw methodNotAllowed()
    }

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
      // Status stays open to everyone: merging marks other people's versions.
      if (body.label !== undefined || body.note !== undefined)
        assertMayChange(auth, record, 'rename')
      const patch: VersionPatchRecord = {updatedAt: now().toISOString()}
      if (body.label !== undefined)
        patch.label = text(body.label, 'label', VERSIONS_LIMITS.label)
      if (body.note !== undefined)
        patch.note =
          optionalText(body.note, 'note', VERSIONS_LIMITS.note) ?? null
      const updated =
        body.status === undefined
          ? await versions.update(scope, versionId, patch)
          : await changeStatus(auth, scope, versionId, body, patch)
      if (!updated) throw notFound('No such version.')
      return json(request, 200, {ok: true, version: meta(updated)})
    }

    if (method === 'DELETE') {
      assertMayChange(auth, record, 'delete')
      const at = now().toISOString()
      await versions.update(scope, versionId, {deletedAt: at, updatedAt: at})
      return json(request, 200, {ok: true})
    }

    throw methodNotAllowed()
  }

  /**
   * A status answers a publish request, and developers may answer at the same
   * time: the first answer counts. Setting the status a version already has
   * keeps who set it. Merging also replaces `dismissed`, since the state is in
   * the project by then.
   */
  async function changeStatus(
    auth: Auth,
    scope: VersionScope,
    versionId: string,
    body: Record<string, unknown>,
    patch: VersionPatchRecord,
  ): Promise<VersionRecord | undefined> {
    const to = status(body.status)
    const others = VERSION_STATUSES.filter((s) => s !== to)
    const from =
      body.fromStatus !== undefined
        ? [status(body.fromStatus)]
        : to === 'dismissed'
          ? (['open'] as const)
          : others
    const by =
      auth.kind === 'session' || body.by !== undefined
        ? who(auth, body.by, 'by')
        : {name: 'Someone'}
    const changed = await versions.update(
      scope,
      versionId,
      {
        ...patch,
        status: to,
        resolution: to === 'open' ? null : {at: patch.updatedAt, by},
      },
      {status: from.filter((s) => s !== to)},
    )
    if (changed) return changed
    const current = await versions.get(scope, versionId)
    if (!current || current.deletedAt) return undefined
    if (current.status !== to)
      throw conflict(`This version is already ${current.status}.`)
    const {updatedAt: _at, ...rest} = patch
    return Object.keys(rest).length > 0
      ? versions.update(scope, versionId, patch)
      : current
  }

  /** `POST …/request`. Asking again for a dismissed version reopens it. */
  async function askToPublish(
    request: Request,
    auth: Auth,
    scope: VersionScope,
    record: VersionRecord,
  ): Promise<Response> {
    const body = await readBody(request)
    const by = who(auth, body.by, 'by')
    const note = optionalText(body.note, 'note', VERSIONS_LIMITS.note)
    const at = now().toISOString()
    const updated = await versions.update(
      scope,
      record.id,
      {
        status: 'open',
        resolution: null,
        request: note ? {at, by, note} : {at, by},
        updatedAt: at,
      },
      {status: ['open', 'dismissed'], notWaiting: true},
    )
    if (updated) return json(request, 200, {ok: true, version: meta(updated)})
    // Someone asked first, maybe just now: their request stands.
    const current = await versions.get(scope, record.id)
    if (!current || current.deletedAt) throw notFound('No such version.')
    if (current.status === 'merged')
      throw conflict('This version is already merged.')
    if (current.status !== 'open' || !current.request)
      throw conflict('Someone else just changed this version. Try again.')
    return json(request, 200, {ok: true, version: meta(current)})
  }

  /** `DELETE …/request`: takes back a request nobody has answered. */
  async function withdraw(
    request: Request,
    auth: Auth,
    scope: VersionScope,
    record: VersionRecord,
  ): Promise<Response> {
    if (!record.request)
      return json(request, 200, {ok: true, version: meta(record)})
    if (auth.kind === 'session' && record.request.by.id !== auth.person.id)
      throw forbidden(
        "You can only withdraw requests you made while signed in. The site's access key can withdraw any request.",
      )
    const updated = await versions.update(
      scope,
      record.id,
      {request: null, updatedAt: now().toISOString()},
      {status: ['open']},
    )
    if (!updated) throw conflict('This request was already answered.')
    return json(request, 200, {ok: true, version: meta(updated)})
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
    auth: Auth,
    scope: VersionScope,
  ): Promise<Response> {
    const body = await readBody(request)
    if (!isOnDiskState(body.state))
      throw badRequest('`state` must be a project state (OnDiskState).')
    if (!isOnDiskState(body.baseState, true))
      throw badRequest('`baseState` must be a project state (OnDiskState).')
    const author = who(auth, body.author, 'author')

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

    if (parts[0] === 'accounts' && parts[2] === 'domains') {
      // Which Workspace domains belong to an account: the one place a
      // company's domain is named. Root key only, as with creating accounts.
      if (auth.kind !== 'root')
        throw forbidden('Only the root key manages account domains.')
      if (!identity) throw notFound()
      if (parts.length > 4) throw notFound()
      const account = await directory.getAccount(parts[1])
      if (!account) throw notFound('No such account.')
      if (parts.length === 3) {
        if (method === 'GET')
          return json(request, 200, {
            ok: true,
            domains: await identity.store.listDomains(account.id),
          })
        if (method === 'POST') {
          const body = await readBody(request)
          const domain = domainName(body.domain)
          await identity.store.addDomain(
            domain,
            account.id,
            now().toISOString(),
          )
          return json(request, 201, {ok: true, domain})
        }
        throw methodNotAllowed()
      }
      if (method !== 'DELETE') throw methodNotAllowed()
      const removed = await identity.store.removeDomain(
        domainName(decodeURIComponent(parts[3])),
        account.id,
      )
      if (!removed) throw notFound('No such domain.')
      return json(request, 200, {ok: true})
    }

    if (parts[0] === 'accounts' && parts[2] === 'issuers') {
      // Which Claude organisations may sign this account's people in. As
      // sensitive as the domains above, so the root key again.
      if (auth.kind !== 'root')
        throw forbidden('Only the root key manages trusted issuers.')
      if (!identity) throw notFound()
      if (parts.length > 4) throw notFound()
      const account = await directory.getAccount(parts[1])
      if (!account) throw notFound('No such account.')
      if (parts.length === 3) {
        if (method === 'GET')
          return json(request, 200, {
            ok: true,
            issuers: await identity.store.listIssuers(account.id),
          })
        if (method === 'POST') {
          const {issuer} = await readBody(request)
          if (!isClaudeIssuer(issuer))
            throw badRequest(
              '`issuer` must be the issuer URL Claude shows, like `https://identity.anthropic.com/issuers/<id>`.',
            )
          await identity.store.addIssuer(
            issuer,
            account.id,
            now().toISOString(),
          )
          return json(request, 201, {ok: true, issuer})
        }
        throw methodNotAllowed()
      }
      if (method !== 'DELETE') throw methodNotAllowed()
      const removed = await identity.store.removeIssuer(
        decodeURIComponent(parts[3]),
        account.id,
      )
      if (!removed) throw notFound('No such issuer.')
      return json(request, 200, {ok: true})
    }

    if (parts[0] === 'accounts' && parts[2] === 'members') {
      // Who is in an account, and taking them out. Root key only, like the
      // domains that let people in.
      if (auth.kind !== 'root')
        throw forbidden('Only the root key manages account members.')
      if (!identity) throw notFound()
      if (parts.length > 4) throw notFound()
      const account = await directory.getAccount(parts[1])
      if (!account) throw notFound('No such account.')
      if (parts.length === 3) {
        if (method !== 'GET') throw methodNotAllowed()
        return json(request, 200, {
          ok: true,
          members: (await identity.store.listMembers(account.id)).map((m) => ({
            personId: m.person.id,
            name: m.person.name,
            email: m.person.email,
            role: m.role,
            joinedAt: m.joinedAt,
          })),
        })
      }
      if (method !== 'DELETE') throw methodNotAllowed()
      const personId = decodeURIComponent(parts[3])
      const person = await identity.store.getPerson(personId)
      const removed =
        person &&
        (await identity.store.removeMembership(
          account.id,
          personId,
          now().toISOString(),
        ))
      if (!person || !removed) throw notFound('No such member of this account.')
      // Their sessions are revoked, so they stop at the next request; this
      // also closes the tabs connected right now.
      // A relay that fails to answer mustn't hide that the removal happened.
      await Promise.allSettled(
        removed.revokedSessionIds.map(async (sessionId) =>
          relay?.disconnect(account.id, {authSessionId: sessionId}),
        ),
      )
      // Signing in again makes them a member again while their domain is
      // listed, so the caller has to know.
      const domain = person.email.split('@')[1]?.toLowerCase()
      const rejoins =
        !!domain &&
        (await identity.store.accountForDomain(domain)) === account.id
      return json(request, 200, {
        ok: true,
        removed: {personId, name: person.name, email: person.email},
        sessionsEnded: removed.revokedSessionIds.length,
        rejoinsThrough: rejoins ? domain : null,
      })
    }

    if (parts[0] === 'accounts' && parts[2] === 'claude-links') {
      // An address that changed hands: auto-connect waits for its next Google
      // sign-in instead of trusting the last one.
      if (auth.kind !== 'root')
        throw forbidden('Only the root key resets Claude links.')
      if (!identity || parts.length !== 4) throw notFound()
      if (method !== 'DELETE') throw methodNotAllowed()
      const account = await directory.getAccount(parts[1])
      if (!account) throw notFound('No such account.')
      const found = await identity.store.resetClaudeLinks(
        account.id,
        decodeURIComponent(parts[3]).toLowerCase(),
        now().toISOString(),
      )
      if (!found) throw notFound('Nobody in this account has this email.')
      return json(request, 200, {ok: true})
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
        if (body.mcpEnabled !== undefined) {
          if (typeof body.mcpEnabled !== 'boolean')
            throw badRequest('`mcpEnabled` must be true or false.')
          patch.mcpEnabled = body.mcpEnabled
        }
        const updated = await directory.updateSite(site.id, patch)
        // Tabs already connected lose the access that was just taken away.
        if (
          (site.mcpEnabled && patch.mcpEnabled === false) ||
          patch.allowedOrigins
        )
          await relay?.disconnect(site.accountId, {siteId: site.id})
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

    if (parts[2] === 'sessions') {
      if (!identity) throw notFound()
      if (parts.length === 3) {
        if (method !== 'GET') throw methodNotAllowed()
        const sessions = await identity.store.listSessions(
          site.id,
          now().toISOString(),
        )
        return json(request, 200, {
          ok: true,
          sessions: sessions.map((s) => ({
            id: s.id,
            person: studioPerson(s.person),
            origin: s.origin,
            createdAt: s.createdAt,
            expiresAt: s.expiresAt,
          })),
        })
      }
      if (parts.length === 4) {
        if (method !== 'DELETE') throw methodNotAllowed()
        const session = await identity.store.getSession(parts[3])
        if (!session || session.siteId !== site.id)
          throw notFound('No such session.')
        await identity.store.revokeSession(session.id, now().toISOString())
        await relay?.disconnect(site.accountId, {authSessionId: session.id})
        return json(request, 200, {ok: true})
      }
      throw notFound()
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

  /**
   * `GET /v1/sites/<siteId>/relay`: a WebSocket from a signed-in person's
   * Studio tab. The session travels as a subprotocol (see relayProtocol.ts).
   */
  async function relayRoute(request: Request, siteId: string) {
    if (request.method !== 'GET') throw methodNotAllowed()
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket')
      throw new HttpError(426, 'bad-request', 'Open this with a WebSocket.')
    const token = sessionFromSubprotocols(
      request.headers.get('sec-websocket-protocol'),
    )
    if (!token)
      throw new HttpError(
        401,
        'unauthorized',
        'Send a Studio session as a WebSocket subprotocol.',
      )
    // A shared key doesn't say whose tab it is, so it can't connect an agent.
    if (!token.startsWith(STUDIO_SESSION_PREFIX))
      throw forbidden('Sign in to connect an agent.')
    const auth = await authenticateSession(token)
    if (auth.kind !== 'session') throw forbidden('Sign in to connect an agent.')
    const site = await siteFor(auth, siteId, request)
    // Browsers always send the page's origin on a WebSocket; one without it
    // isn't a page.
    if (request.headers.get('origin') !== auth.session.origin)
      throw forbidden('Connect from the page that signed in.')
    if (!site.mcpEnabled)
      throw forbidden('Agents are not turned on for this site.')
    return relay!.connect(request, {
      accountId: site.accountId,
      siteId: site.id,
      personId: auth.person.id,
      authSessionId: auth.session.id,
      expiresAt: auth.session.expiresAt,
    })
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

      // Studio's sign-in popup and the session exchange: no key yet.
      if (signIn) {
        if (
          parts[0] === 'sign-in' &&
          parts.length === 2 &&
          parts[1] === 'callback'
        ) {
          if (request.method !== 'GET') throw methodNotAllowed()
          return await signIn.callback(request)
        }
        if (parts[0] === 'sites' && parts.length === 3) {
          if (parts[2] === 'sign-in') {
            if (request.method !== 'GET') throw methodNotAllowed()
            return await signIn.start(request, parts[1])
          }
          if (parts[2] === 'session' && request.method === 'POST')
            return json(
              request,
              201,
              await signIn.exchange(request, parts[1], await readBody(request)),
            )
        }
      }
      if (
        relay &&
        parts[0] === 'sites' &&
        parts.length === 3 &&
        parts[2] === 'relay'
      )
        return await relayRoute(request, parts[1])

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

/** A lowercase domain name like `example.com`. */
function domainName(value: unknown): string {
  const domain = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(
      domain,
    ) ||
    domain.length > 253
  )
    throw badRequest('`domain` must be a domain name like `example.com`.')
  return domain
}

function allowedOrigins(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined
  if (
    !Array.isArray(value) ||
    value.length > 50 ||
    !value.every((o) => typeof o === 'string' && isAllowedOriginEntry(o))
  )
    throw badRequest(
      '`allowedOrigins` must be a list of origins like `https://review.example.com`, `http://localhost:*` or `https://deploy-preview-*--your-site.netlify.app`.',
    )
  return value.length ? (value as string[]) : undefined
}
