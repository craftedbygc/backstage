import type {
  OnDiskStateLike,
  PublishRequest,
  RemoteVersionMeta,
  VersionResolution,
  VersionStatus,
} from '../protocol'

/**
 * Storage the versions server runs on. A backend implements both halves (or
 * pairs two backends: one good at versioned blobs, one at small tables) and
 * passes the conformance suite in `conformance.ts`.
 *
 * The handler validates ids, sizes and permissions before calling these; a
 * backend only stores and finds.
 */
export interface VersionsStorage {
  directory: Directory
  versions: VersionStore
}

export type AccountRecord = {
  id: string
  name: string
  createdAt: string
}

export type SiteRecord = {
  id: string
  accountId: string
  name: string
  /** When set, requests from other origins are refused. */
  allowedOrigins?: string[]
  /** Agents may reach this site's open Studio tabs. Absent means off. */
  mcpEnabled?: boolean
  createdAt: string
  updatedAt: string
}

export type KeyRecord = {
  /** The `<keyId>` part of the key. */
  id: string
  kind: 'site' | 'admin'
  accountId: string
  /** Site keys only. */
  siteId?: string
  name: string
  /** SHA-256 of the whole key, hex. The key itself is never stored. */
  hash: string
  createdAt: string
  revokedAt?: string
  /** The site's default key, which the admin page can show again. */
  isDefault?: boolean
  /**
   * Default keys only: the key encrypted with the server's key secret
   * (`v1.<iv>.<ciphertext>`, base64url), so it can be shown again. Without
   * the secret it can't be read; never sent to clients as is.
   */
  encryptedKey?: string
}

/** Accounts, sites and keys. */
export interface Directory {
  /** Throws {@link StorageConflictError} if the id is taken. */
  createAccount(account: AccountRecord): Promise<void>
  getAccount(id: string): Promise<AccountRecord | undefined>
  listAccounts(): Promise<AccountRecord[]>

  /** Throws {@link StorageConflictError} if the id is taken (by any account). */
  createSite(site: SiteRecord): Promise<void>
  getSite(id: string): Promise<SiteRecord | undefined>
  /** Sorted by id. */
  listSites(accountId: string): Promise<SiteRecord[]>
  updateSite(
    id: string,
    patch: Partial<
      Pick<SiteRecord, 'name' | 'allowedOrigins' | 'mcpEnabled' | 'updatedAt'>
    >,
  ): Promise<SiteRecord | undefined>

  /** Throws {@link StorageConflictError} if the id is taken. */
  createKey(key: KeyRecord): Promise<void>
  findKeyByHash(hash: string): Promise<KeyRecord | undefined>
  /** Revoked keys included; sorted by creation time. */
  listKeys(
    scope: {accountId: string; kind: 'admin'} | {siteId: string},
  ): Promise<KeyRecord[]>
  /** Marks the key revoked; `undefined` if there's no such key. */
  revokeKey(id: string, at: string): Promise<KeyRecord | undefined>
}

export type VersionScope = {
  accountId: string
  siteId: string
  projectId: string
}

/** What a backend stores per version: the API's meta, plus soft deletion. */
export type VersionRecord = RemoteVersionMeta & {
  deletedAt?: string
}

export type VersionBody = {
  state: OnDiskStateLike
  baseState: OnDiskStateLike
}

export type ListVersionsQuery = {
  status?: VersionStatus
  /** Default false: soft-deleted versions are left out. */
  includeDeleted?: boolean
  limit: number
  /** From a previous page's `cursor`. */
  cursor?: string
}

export type VersionPatchRecord = {
  label?: string
  /** `null` clears it. */
  note?: string | null
  status?: VersionStatus
  /** `null` restores a soft-deleted version. */
  deletedAt?: string | null
  /** `null` withdraws it. */
  request?: PublishRequest | null
  /** `null` clears it, when a version is open again. */
  resolution?: VersionResolution | null
  updatedAt: string
}

/** One project of a site, for the admin page. */
export type ProjectSummary = {
  projectId: string
  /** Versions not soft-deleted. */
  versions: number
  /** Soft-deleted versions (restorable). */
  deleted: number
  /** `createdAt` of the newest version, deleted ones included. */
  lastSavedAt: string
}

/** Versions and their state blobs, per account → site → project. */
/** What must still be true of a version for an update to go through. */
export type VersionCondition = {
  /** It has one of these statuses. */
  status?: readonly VersionStatus[]
  /** Nobody's publish request is waiting for an answer on it. */
  notWaiting?: true
}

export interface VersionStore {
  /** Projects with at least one version (deleted ones count), by projectId. */
  listProjects(scope: {
    accountId: string
    siteId: string
  }): Promise<ProjectSummary[]>
  /** Newest first (ids are ULIDs). */
  list(
    scope: VersionScope,
    query: ListVersionsQuery,
  ): Promise<{items: VersionRecord[]; cursor?: string}>
  /** Soft-deleted versions included; the caller decides. */
  get(scope: VersionScope, id: string): Promise<VersionRecord | undefined>
  getBody(scope: VersionScope, id: string): Promise<VersionBody | undefined>
  /**
   * Optional: the body as stored, JSON text of exactly
   * `{"state":…,"baseState":…}` (in that order, nothing else). When a backend
   * has it, the handler serves a version without parsing and re-serializing
   * its state, which keeps large versions cheap on CPU-limited hosts.
   */
  getBodyText?(scope: VersionScope, id: string): Promise<string | undefined>
  /** Throws {@link StorageConflictError} if the id is taken. */
  create(
    scope: VersionScope,
    record: VersionRecord,
    body: VersionBody,
  ): Promise<void>
  /**
   * Changes only the patch's fields. With `onlyIf`, only while the version
   * meets it, checked and changed in one step: of two people answering at
   * once, one gets `undefined`, as for a missing version.
   */
  update(
    scope: VersionScope,
    id: string,
    patch: VersionPatchRecord,
    onlyIf?: VersionCondition,
  ): Promise<VersionRecord | undefined>
  /**
   * A site's versions with a publish request, without deleted ones: those
   * still open, then those answered since `answeredSince`. Newest request
   * first in each, so a full list drops answered ones before waiting ones.
   */
  listRequests(
    scope: {accountId: string; siteId: string},
    query: {answeredSince: string; limit: number},
  ): Promise<VersionRecord[]>
  /** Deletes for good, blob included. For retention jobs. */
  purge(scope: VersionScope, id: string): Promise<boolean>
}

export class StorageConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StorageConflictError'
  }
}

/** Applies a patch the way every backend must. */
export function applyVersionPatch(
  record: VersionRecord,
  patch: VersionPatchRecord,
): VersionRecord {
  const next: VersionRecord = {...record, updatedAt: patch.updatedAt}
  if (patch.label !== undefined) next.label = patch.label
  if (patch.status !== undefined) next.status = patch.status
  if (patch.note === null) delete next.note
  else if (patch.note !== undefined) next.note = patch.note
  if (patch.deletedAt === null) delete next.deletedAt
  else if (patch.deletedAt !== undefined) next.deletedAt = patch.deletedAt
  if (patch.request === null) delete next.request
  else if (patch.request !== undefined) next.request = patch.request
  if (patch.resolution === null) delete next.resolution
  else if (patch.resolution !== undefined) next.resolution = patch.resolution
  return next
}

/** Whether a version may be changed, the way every backend must decide. */
export function meetsCondition(
  record: VersionRecord,
  onlyIf: VersionCondition | undefined,
): boolean {
  if (onlyIf?.status && !onlyIf.status.includes(record.status)) return false
  return !(onlyIf?.notWaiting && record.status === 'open' && record.request)
}

/** Picks and sorts publish requests the way every backend must. */
export function pickRequests(
  records: VersionRecord[],
  query: {answeredSince: string; limit: number},
): VersionRecord[] {
  return records
    .filter(
      (v) =>
        v.request &&
        !v.deletedAt &&
        (v.status === 'open' ||
          (v.resolution && v.resolution.at >= query.answeredSince)),
    )
    .sort((a, b) => {
      const waiting = Number(b.status === 'open') - Number(a.status === 'open')
      if (waiting !== 0) return waiting
      if (a.request!.at !== b.request!.at)
        return a.request!.at < b.request!.at ? 1 : -1
      return a.id < b.id ? 1 : -1
    })
    .slice(0, query.limit)
}

/** Sums up one project's versions the way every backend must. */
export function summarizeProject(
  projectId: string,
  records: VersionRecord[],
): ProjectSummary {
  let lastSavedAt = ''
  let deleted = 0
  for (const r of records) {
    if (r.deletedAt) deleted++
    if (r.createdAt > lastSavedAt) lastSavedAt = r.createdAt
  }
  return {projectId, versions: records.length - deleted, deleted, lastSavedAt}
}

/** Pages a newest-first list the way every backend must. */
export function pageVersions(
  newestFirst: VersionRecord[],
  query: ListVersionsQuery,
): {items: VersionRecord[]; cursor?: string} {
  const matching = newestFirst.filter(
    (v) =>
      (query.includeDeleted || !v.deletedAt) &&
      (!query.status || v.status === query.status) &&
      (!query.cursor || v.id < query.cursor),
  )
  const items = matching.slice(0, query.limit)
  return matching.length > query.limit
    ? {items, cursor: items[items.length - 1].id}
    : {items}
}
