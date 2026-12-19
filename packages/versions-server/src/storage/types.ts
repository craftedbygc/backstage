import type {
  OnDiskStateLike,
  RemoteVersionMeta,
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
    patch: Partial<Pick<SiteRecord, 'name' | 'allowedOrigins' | 'updatedAt'>>,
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
  updatedAt: string
}

/** Versions and their state blobs, per account → site → project. */
export interface VersionStore {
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
  update(
    scope: VersionScope,
    id: string,
    patch: VersionPatchRecord,
  ): Promise<VersionRecord | undefined>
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
  return next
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
