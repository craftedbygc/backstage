/**
 * Cloudflare storage: accounts, sites, keys and the version index in D1, and
 * each version's `{state, baseState}` in R2. Create the tables with the SQL in
 * `migrations/` (`wrangler d1 migrations apply`).
 *
 * Typed against the small part of the D1 and R2 bindings it uses, so the
 * package doesn't need `@cloudflare/workers-types`; a Worker passes its
 * `env.DB` and `env.VERSIONS_BUCKET` as they are.
 */
import type {
  AccountRecord,
  Directory,
  KeyRecord,
  SiteRecord,
  VersionBody,
  VersionPatchRecord,
  VersionRecord,
  VersionScope,
  VersionStore,
  VersionsStorage,
} from './types'
import {StorageConflictError} from './types'

type D1Value = string | number | null

/** The part of a D1 prepared statement this storage uses. */
export interface D1StatementLike {
  bind(...values: D1Value[]): D1StatementLike
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{results: T[]}>
  run(): Promise<{meta: {changes: number}}>
}

/** The part of a D1 database binding this storage uses. */
export interface D1DatabaseLike {
  prepare(query: string): D1StatementLike
  /** Runs the statements in one transaction. */
  batch(statements: D1StatementLike[]): Promise<unknown[]>
}

/** The part of an R2 bucket binding this storage uses. */
export interface R2BucketLike {
  get(key: string): Promise<{text(): Promise<string>} | null>
  put(
    key: string,
    value: string,
    options?: {httpMetadata?: {contentType?: string}},
  ): Promise<unknown>
  delete(key: string): Promise<void>
}

export type CloudflareStorageOptions = {
  /** D1 database with the tables from `migrations/`. */
  db: D1DatabaseLike
  /** R2 bucket for version bodies. */
  bucket: R2BucketLike
}

type SiteRow = {
  id: string
  account_id: string
  name: string
  allowed_origins: string | null
  mcp_enabled: number
  created_at: string
  updated_at: string
}

type KeyRow = {
  id: string
  kind: 'site' | 'admin'
  account_id: string
  site_id: string | null
  name: string
  hash: string
  created_at: string
  revoked_at: string | null
  is_default: number
  encrypted_key: string | null
}

type VersionRow = {
  account_id: string
  site_id: string
  project_id: string
  id: string
  label: string
  note: string | null
  author_name: string
  author_id: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  status: VersionRecord['status']
  source: string
  revision: string
  base_revision: string | null
  definition_version: string
  changed: number
  sheets: string
  requested_at: string | null
  requested_by_name: string | null
  requested_by_id: string | null
  request_note: string | null
  resolved_at: string | null
  resolved_by_name: string | null
  resolved_by_id: string | null
}

function siteFromRow(row: SiteRow): SiteRecord {
  const site: SiteRecord = {
    id: row.id,
    accountId: row.account_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
  if (row.allowed_origins !== null)
    site.allowedOrigins = JSON.parse(row.allowed_origins)
  if (row.mcp_enabled) site.mcpEnabled = true
  return site
}

function keyFromRow(row: KeyRow): KeyRecord {
  const key: KeyRecord = {
    id: row.id,
    kind: row.kind,
    accountId: row.account_id,
    name: row.name,
    hash: row.hash,
    createdAt: row.created_at,
  }
  if (row.site_id !== null) key.siteId = row.site_id
  if (row.revoked_at !== null) key.revokedAt = row.revoked_at
  if (row.is_default) key.isDefault = true
  if (row.encrypted_key !== null) key.encryptedKey = row.encrypted_key
  return key
}

function versionFromRow(row: VersionRow): VersionRecord {
  const v: VersionRecord = {
    id: row.id,
    site: row.site_id,
    projectId: row.project_id,
    label: row.label,
    author: {name: row.author_name},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    source: JSON.parse(row.source),
    revision: row.revision,
    definitionVersion: row.definition_version,
    summary: {changed: row.changed, sheets: JSON.parse(row.sheets)},
    status: row.status,
  }
  if (row.note !== null) v.note = row.note
  if (row.author_id !== null) v.author.id = row.author_id
  if (row.base_revision !== null) v.baseRevision = row.base_revision
  if (row.deleted_at !== null) v.deletedAt = row.deleted_at
  if (row.requested_at !== null) {
    v.request = {
      at: row.requested_at,
      by: person(row.requested_by_name, row.requested_by_id),
    }
    if (row.request_note !== null) v.request.note = row.request_note
  }
  if (row.resolved_at !== null) {
    v.resolution = {
      at: row.resolved_at,
      by: person(row.resolved_by_name, row.resolved_by_id),
    }
  }
  return v
}

const person = (name: string | null, id: string | null) =>
  id === null ? {name: name ?? ''} : {name: name ?? '', id}

/** The columns a patch changes, and nothing else. */
function patchColumns(patch: VersionPatchRecord): Record<string, D1Value> {
  const set: Record<string, D1Value> = {updated_at: patch.updatedAt}
  if (patch.label !== undefined) set.label = patch.label
  if (patch.note !== undefined) set.note = patch.note
  if (patch.status !== undefined) set.status = patch.status
  if (patch.deletedAt !== undefined) set.deleted_at = patch.deletedAt
  if (patch.request !== undefined) {
    set.requested_at = patch.request?.at ?? null
    set.requested_by_name = patch.request?.by.name ?? null
    set.requested_by_id = patch.request?.by.id ?? null
    set.request_note = patch.request?.note ?? null
  }
  if (patch.resolution !== undefined) {
    set.resolved_at = patch.resolution?.at ?? null
    set.resolved_by_name = patch.resolution?.by.name ?? null
    set.resolved_by_id = patch.resolution?.by.id ?? null
  }
  return set
}

/** Where a version's body lives in R2. Project ids may hold any character. */
export function versionBodyKey(scope: VersionScope, id: string): string {
  return [
    'accounts',
    scope.accountId,
    'sites',
    scope.siteId,
    'projects',
    encodeURIComponent(scope.projectId),
    'versions',
    `${id}.json`,
  ].join('/')
}

const SCOPE_WHERE = 'account_id = ? AND site_id = ? AND project_id = ?'
const scopeValues = (s: VersionScope) => [s.accountId, s.siteId, s.projectId]

/** D1 for accounts, sites, keys and the version index; R2 for bodies. */
export function cloudflareStorage({
  db,
  bucket,
}: CloudflareStorageOptions): VersionsStorage {
  /** Runs an insert that does nothing on a duplicate key; throws then. */
  async function insertOnce(
    sql: string,
    values: D1Value[],
    what: string,
  ): Promise<void> {
    const result = await db
      .prepare(`${sql} ON CONFLICT DO NOTHING`)
      .bind(...values)
      .run()
    if (result.meta.changes === 0)
      throw new StorageConflictError(`${what} exists`)
  }

  const getSite = async (id: string) => {
    const row = await db
      .prepare('SELECT * FROM sites WHERE id = ?')
      .bind(id)
      .first<SiteRow>()
    return row ? siteFromRow(row) : undefined
  }

  const getKey = async (id: string) => {
    const row = await db
      .prepare('SELECT * FROM keys WHERE id = ?')
      .bind(id)
      .first<KeyRow>()
    return row ? keyFromRow(row) : undefined
  }

  const directory: Directory = {
    async createAccount(account: AccountRecord) {
      await insertOnce(
        'INSERT INTO accounts (id, name, created_at) VALUES (?, ?, ?)',
        [account.id, account.name, account.createdAt],
        `Account ${account.id}`,
      )
    },
    async getAccount(id) {
      const row = await db
        .prepare('SELECT id, name, created_at FROM accounts WHERE id = ?')
        .bind(id)
        .first<{id: string; name: string; created_at: string}>()
      return row
        ? {id: row.id, name: row.name, createdAt: row.created_at}
        : undefined
    },
    async listAccounts() {
      const {results} = await db
        .prepare('SELECT id, name, created_at FROM accounts ORDER BY id')
        .all<{id: string; name: string; created_at: string}>()
      return results.map((r) => ({
        id: r.id,
        name: r.name,
        createdAt: r.created_at,
      }))
    },
    async createSite(site) {
      await insertOnce(
        'INSERT INTO sites (id, account_id, name, allowed_origins, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          site.id,
          site.accountId,
          site.name,
          site.allowedOrigins ? JSON.stringify(site.allowedOrigins) : null,
          site.createdAt,
          site.updatedAt,
        ],
        `Site ${site.id}`,
      )
    },
    getSite,
    async listSites(accountId) {
      const {results} = await db
        .prepare('SELECT * FROM sites WHERE account_id = ? ORDER BY id')
        .bind(accountId)
        .all<SiteRow>()
      return results.map(siteFromRow)
    },
    async updateSite(id, patch) {
      const site = await getSite(id)
      if (!site) return undefined
      const next: SiteRecord = {...site}
      if (patch.name !== undefined) next.name = patch.name
      if (patch.updatedAt !== undefined) next.updatedAt = patch.updatedAt
      if (patch.allowedOrigins !== undefined)
        next.allowedOrigins = patch.allowedOrigins
      if (patch.mcpEnabled !== undefined) {
        if (patch.mcpEnabled) next.mcpEnabled = true
        else delete next.mcpEnabled
      }
      await db
        .prepare(
          'UPDATE sites SET name = ?, allowed_origins = ?, mcp_enabled = ?, updated_at = ? WHERE id = ?',
        )
        .bind(
          next.name,
          next.allowedOrigins ? JSON.stringify(next.allowedOrigins) : null,
          next.mcpEnabled ? 1 : 0,
          next.updatedAt,
          id,
        )
        .run()
      return next
    },
    async createKey(key) {
      await insertOnce(
        'INSERT INTO keys (id, kind, account_id, site_id, name, hash, created_at, revoked_at, is_default, encrypted_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          key.id,
          key.kind,
          key.accountId,
          key.siteId ?? null,
          key.name,
          key.hash,
          key.createdAt,
          key.revokedAt ?? null,
          key.isDefault ? 1 : 0,
          key.encryptedKey ?? null,
        ],
        `Key ${key.id}`,
      )
    },
    async findKeyByHash(hash) {
      const row = await db
        .prepare('SELECT * FROM keys WHERE hash = ?')
        .bind(hash)
        .first<KeyRow>()
      return row ? keyFromRow(row) : undefined
    },
    async listKeys(scope) {
      const statement =
        'siteId' in scope
          ? db
              .prepare(
                "SELECT * FROM keys WHERE kind = 'site' AND site_id = ? ORDER BY created_at, id",
              )
              .bind(scope.siteId)
          : db
              .prepare(
                "SELECT * FROM keys WHERE kind = 'admin' AND account_id = ? ORDER BY created_at, id",
              )
              .bind(scope.accountId)
      const {results} = await statement.all<KeyRow>()
      return results.map(keyFromRow)
    },
    async revokeKey(id, at) {
      await db
        .prepare(
          'UPDATE keys SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?',
        )
        .bind(at, id)
        .run()
      return getKey(id)
    },
  }

  const get = async (scope: VersionScope, id: string) => {
    const row = await db
      .prepare(`SELECT * FROM versions WHERE ${SCOPE_WHERE} AND id = ?`)
      .bind(...scopeValues(scope), id)
      .first<VersionRow>()
    return row ? versionFromRow(row) : undefined
  }

  const getBodyText = async (scope: VersionScope, id: string) => {
    const object = await bucket.get(versionBodyKey(scope, id))
    return object ? object.text() : undefined
  }

  const versions: VersionStore = {
    async listProjects({accountId, siteId}) {
      const {results} = await db
        .prepare(
          `SELECT project_id,
             SUM(CASE WHEN deleted_at IS NULL THEN 1 ELSE 0 END) AS live,
             SUM(CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END) AS deleted,
             MAX(created_at) AS last_saved_at
           FROM versions WHERE account_id = ? AND site_id = ?
           GROUP BY project_id ORDER BY project_id`,
        )
        .bind(accountId, siteId)
        .all<{
          project_id: string
          live: number
          deleted: number
          last_saved_at: string
        }>()
      return results.map((r) => ({
        projectId: r.project_id,
        versions: r.live,
        deleted: r.deleted,
        lastSavedAt: r.last_saved_at,
      }))
    },
    async list(scope, query) {
      const where = [SCOPE_WHERE]
      const values: D1Value[] = scopeValues(scope)
      if (!query.includeDeleted) where.push('deleted_at IS NULL')
      if (query.status) {
        where.push('status = ?')
        values.push(query.status)
      }
      if (query.cursor) {
        where.push('id < ?')
        values.push(query.cursor)
      }
      // One extra row says whether there's another page.
      values.push(query.limit + 1)
      const {results} = await db
        .prepare(
          `SELECT * FROM versions WHERE ${where.join(
            ' AND ',
          )} ORDER BY id DESC LIMIT ?`,
        )
        .bind(...values)
        .all<VersionRow>()
      const items = results.slice(0, query.limit).map(versionFromRow)
      return results.length > query.limit
        ? {items, cursor: items[items.length - 1].id}
        : {items}
    },
    get,
    async getBody(scope, id) {
      const text = await getBodyText(scope, id)
      return text === undefined ? undefined : (JSON.parse(text) as VersionBody)
    },
    getBodyText,
    async create(scope, record: VersionRecord, body: VersionBody) {
      // The row first: a duplicate id must not overwrite the existing body.
      await insertOnce(
        `INSERT INTO versions (account_id, site_id, project_id, id, label, note, author_name, author_id, created_at, updated_at, deleted_at, status, source, revision, base_revision, definition_version, changed, sheets) VALUES (${Array(
          18,
        )
          .fill('?')
          .join(', ')})`,
        [
          ...scopeValues(scope),
          record.id,
          record.label,
          record.note ?? null,
          record.author.name,
          record.author.id ?? null,
          record.createdAt,
          record.updatedAt,
          record.deletedAt ?? null,
          record.status,
          JSON.stringify(record.source),
          record.revision,
          record.baseRevision ?? null,
          record.definitionVersion,
          record.summary.changed,
          JSON.stringify(record.summary.sheets),
        ],
        `Version ${record.id}`,
      )
      try {
        // Exactly `{"state":…,"baseState":…}`: see `getBodyText`.
        await bucket.put(
          versionBodyKey(scope, record.id),
          JSON.stringify({state: body.state, baseState: body.baseState}),
          {
            httpMetadata: {contentType: 'application/json'},
          },
        )
      } catch (err) {
        // Don't leave an index row whose body is missing.
        await db
          .prepare(`DELETE FROM versions WHERE ${SCOPE_WHERE} AND id = ?`)
          .bind(...scopeValues(scope), record.id)
          .run()
        throw err
      }
    },
    async update(scope, id, patch, onlyIf) {
      const set = patchColumns(patch)
      const where = [SCOPE_WHERE, 'id = ?']
      if (onlyIf?.status)
        where.push(`status IN (${onlyIf.status.map(() => '?')})`)
      if (onlyIf?.notWaiting)
        where.push(`NOT (status = 'open' AND requested_at IS NOT NULL)`)
      // One statement, so nothing can change between the check and the write.
      const row = await db
        .prepare(
          `UPDATE versions SET ${Object.keys(set)
            .map((column) => `${column} = ?`)
            .join(', ')} WHERE ${where.join(' AND ')} RETURNING *`,
        )
        .bind(
          ...Object.values(set),
          ...scopeValues(scope),
          id,
          ...(onlyIf?.status ?? []),
        )
        .first<VersionRow>()
      return row ? versionFromRow(row) : undefined
    },
    async listRequests({accountId, siteId}, {answeredSince, limit}) {
      const {results} = await db
        .prepare(
          `SELECT * FROM versions
           WHERE account_id = ? AND site_id = ? AND requested_at IS NOT NULL
             AND deleted_at IS NULL AND (status = 'open' OR resolved_at >= ?)
           ORDER BY status = 'open' DESC, requested_at DESC, id DESC LIMIT ?`,
        )
        .bind(accountId, siteId, answeredSince, limit)
        .all<VersionRow>()
      return results.map(versionFromRow)
    },
    async purge(scope, id) {
      const result = await db
        .prepare(`DELETE FROM versions WHERE ${SCOPE_WHERE} AND id = ?`)
        .bind(...scopeValues(scope), id)
        .run()
      await bucket.delete(versionBodyKey(scope, id))
      return result.meta.changes > 0
    },
  }

  return {directory, versions}
}
