/**
 * Wire protocol of the Backstage versions server. Studio has its own copy in
 * `backstage/shared/src/versionsProtocol.ts` (this package can't import the
 * private shared package at runtime); `protocol.test.ts` keeps them equal.
 *
 * Wire protocol shared by the Backstage versions server and Studio.
 *
 * A remote site (a deployed build with Studio loaded) saves named versions of
 * a project's state; local dev lists, previews and merges them. Every request
 * except a CORS preflight and the health check carries
 * `authorization: Bearer <key>`.
 */

/** Bumped when the routes or payloads change incompatibly. */
export const VERSIONS_API_VERSION = 1

/** Every route starts with this, after the server's own base path. */
export const VERSIONS_API_PREFIX = '/v1'

/** Name the health check answers with. */
export const VERSIONS_SERVER_NAME = 'backstage-versions-server'

/** Unseen's hosted versions server: Studio's default `endpoint`. */
export const DEFAULT_VERSIONS_ENDPOINT =
  'https://backstage-server.unseen-studio.workers.dev/v1'

/** Site access keys: `bs_site_<keyId>_<secret>`. Never shipped in builds. */
export const SITE_KEY_PREFIX = 'bs_site_'

/** Account admin keys: `bs_admin_<keyId>_<secret>`. Manage sites and keys. */
export const ADMIN_KEY_PREFIX = 'bs_admin_'

export const VERSION_STATUSES = ['open', 'merged', 'dismissed'] as const

/** Soft-deleted versions can be restored for this many days. */
export const VERSION_RESTORE_DAYS = 30

export const VERSIONS_LIMITS = {
  /** Largest request body, in bytes. */
  maxBodyBytes: 32 * 1024 * 1024,
  label: 120,
  note: 2000,
  authorName: 80,
  authorId: 200,
  projectId: 200,
  siteName: 120,
  keyName: 80,
  sourceUrl: 2000,
  buildId: 200,
  /** Most versions one list call returns. */
  listLimit: 200,
  /** Versions a list call returns when it doesn't say. */
  defaultListLimit: 50,
  /** Most publish requests one call returns, newest first. */
  requestsLimit: 100,
}

/** An answered publish request stays in the requests list this many days. */
export const ANSWERED_REQUEST_DAYS = 30

/**
 * Site and account ids: lowercase letters, digits and dashes, starting with a
 * letter or digit, at most 63 characters. They appear in URLs and storage keys.
 */
export const ID_PATTERN_SOURCE = '^[a-z0-9][a-z0-9-]{0,62}$'

export type VersionStatus = (typeof VERSION_STATUSES)[number]

/** The parts of a project's on-disk state the server checks. */
export type OnDiskStateLike = {
  sheetsById: Record<string, unknown>
  revisionHistory: string[]
  definitionVersion: string
  [key: string]: unknown
}

export type VersionAuthor = {name: string; id?: string}

export type VersionSource = {
  /** Where the version was saved from. */
  env: 'remote' | 'dev'
  /** Page URL, without the access key. */
  url?: string
  buildId?: string
}

export type VersionSummary = {
  /** Changed props, compared with the build's state. */
  changed: number
  /** Sheets that changed. */
  sheets: string[]
}

/** Someone asked for this version to be published. */
export type PublishRequest = {
  at: string
  /** With their `id` when they are signed in, else self-declared. */
  by: VersionAuthor
  note?: string
}

/** Who merged or dismissed a version. */
export type VersionResolution = {
  at: string
  by: VersionAuthor
}

export type RemoteVersionMeta = {
  /** ULID: sorts by creation time. */
  id: string
  site: string
  projectId: string
  label: string
  note?: string
  /**
   * The signed-in person, with their `id`. Self-declared when saved with a
   * key.
   */
  author: VersionAuthor
  createdAt: string
  /** Bumps on rename, note, status and publish request changes. */
  updatedAt: string
  source: VersionSource
  /** `state.revisionHistory[0]` */
  revision: string
  /** `baseState.revisionHistory[0]` */
  baseRevision?: string
  definitionVersion: string
  summary: VersionSummary
  status: VersionStatus
  /**
   * Set once someone asks for it to be published. `status` answers it: `open`
   * is still waiting.
   */
  request?: PublishRequest
  /** Set while `status` is `merged` or `dismissed`. */
  resolution?: VersionResolution
  /** Only in lists asked for with `deleted=include`: when it was deleted. */
  deletedAt?: string
}

export type RemoteVersion = RemoteVersionMeta & {
  /** What the editor saved. */
  state: OnDiskStateLike
  /** What that build shipped: the merge base. */
  baseState: OnDiskStateLike
}

/** Body of `POST /v1/sites/:siteId/projects/:projectId/versions`. */
export type SaveVersionInput = {
  state: OnDiskStateLike
  baseState: OnDiskStateLike
  label: string
  note?: string
  author: VersionAuthor
  source?: VersionSource
  summary?: VersionSummary
}

/** Body of `PATCH …/versions/:id`. `note: null` clears the note. */
export type VersionPatch = {
  label?: string
  note?: string | null
  status?: VersionStatus
  /**
   * With `status`: only change it from this one, else answer `conflict`. For
   * `dismissed` the default is `open`, so it never undoes a merge.
   */
  fromStatus?: VersionStatus
  /** With `status`: who is asking, when a key is used. */
  by?: VersionAuthor
}

/**
 * Body of `POST …/versions/:id/request`: ask for a version to be published.
 * `DELETE` on the same path withdraws it.
 */
export type PublishRequestInput = {
  note?: string
  /** Needed with a key; a signed-in person is known. */
  by?: VersionAuthor
}

/**
 * `GET /v1/sites/:siteId/requests`: versions of every project that are waiting
 * to be published, and those answered in the last
 * {@link ANSWERED_REQUEST_DAYS} days. Newest request first.
 */
export type PublishRequestList = {
  ok: true
  items: RemoteVersionMeta[]
}

export type VersionsHealth = {
  ok: true
  name: typeof VERSIONS_SERVER_NAME
  apiVersion: number
}

/**
 * `GET /v1/sites/:siteId`: checks a key or a Studio session. For a session,
 * `key.kind` is `'user'`, `key.name` is the person's name and `person` says
 * who. `mcpEnabled` is present (true) when agents may reach this site's Studio tabs.
 */
export type SiteInfo = {
  ok: true
  site: {id: string; name: string}
  key: {id: string; name: string; kind: 'site' | 'admin' | 'user'}
  person?: {id: string; name: string; email: string}
  mcpEnabled?: boolean
  /**
   * For a session where agents are on: `connected` when this person has
   * connected Claude to the server, `automatic` when the site's account lets a
   * Claude organisation connect its members itself. Absent otherwise.
   */
  claude?: 'connected' | 'automatic'
}

export type VersionList = {
  ok: true
  items: RemoteVersionMeta[]
  /** Pass back as `cursor` for the next page; absent on the last page. */
  cursor?: string
}

export type VersionsErrorCode =
  | 'bad-request'
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'too-large'
  | 'conflict'
  | 'server'

export type VersionsError = {
  ok: false
  error: VersionsErrorCode
  message: string
}
