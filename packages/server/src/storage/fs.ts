import {promises as fs} from 'fs'
import path from 'path'
import {createHash} from 'crypto'
import {ID_PATTERN_SOURCE} from '../protocol'
import type {
  AccountRecord,
  Directory,
  KeyRecord,
  SiteRecord,
  VersionBody,
  VersionRecord,
  VersionScope,
  VersionStore,
  VersionsStorage,
} from './types'
import {
  StorageConflictError,
  applyVersionPatch,
  pageVersions,
  pickRequests,
  summarizeProject,
} from './types'

const ID = new RegExp(ID_PATTERN_SOURCE)
const KEY_ID = /^[0-9a-z]{10}$/
const VERSION_ID = /^[0-9A-Z]{26}$/
const HASH = /^[0-9a-f]{64}$/

function checked(value: string, pattern: RegExp, what: string): string {
  if (!pattern.test(value)) throw new Error(`Invalid ${what}: ${value}`)
  return value
}

async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw e
  }
}

let tmpCounter = 0
async function writeTmp(file: string, value: unknown): Promise<string> {
  await fs.mkdir(path.dirname(file), {recursive: true})
  const tmp = `${file}.${process.pid}.${Date.now()}.${tmpCounter++}.tmp`
  await fs.writeFile(tmp, JSON.stringify(value), 'utf8')
  return tmp
}

/** Replaces the file in one step, so a reader never sees half of it. */
async function writeJson(file: string, value: unknown): Promise<void> {
  const tmp = await writeTmp(file, value)
  try {
    await fs.rename(tmp, file)
  } catch (e) {
    await fs.rm(tmp, {force: true})
    throw e
  }
}

/** Writes the file only if it doesn't exist yet. */
async function createJson(
  file: string,
  value: unknown,
  what: string,
): Promise<void> {
  const tmp = await writeTmp(file, value)
  try {
    await fs.link(tmp, file)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST')
      throw new StorageConflictError(`${what} exists`)
    throw e
  } finally {
    await fs.rm(tmp, {force: true})
  }
}

async function readDirJson<T>(dir: string): Promise<T[]> {
  let names: string[]
  try {
    names = await fs.readdir(dir)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw e
  }
  const out: T[] = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    const value = await readJson<T>(path.join(dir, name))
    if (value) out.push(value)
  }
  return out
}

/**
 * Keeps everything as JSON files under `root`. For local testing and a single
 * Node process; not safe with several processes writing the same folder.
 *
 * ```
 * accounts/<accountId>.json
 * sites/<siteId>.json
 * keys/<keyId>.json, key-hashes/<sha256>.json
 * versions/<accountId>/<siteId>/<sha256(projectId)>/<versionId>.json   meta
 *                                                   /<versionId>.body.json   {state, baseState}
 * ```
 */
export function fileStorage(root: string): VersionsStorage {
  const accountFile = (id: string) =>
    path.join(root, 'accounts', `${checked(id, ID, 'account id')}.json`)
  const siteFile = (id: string) =>
    path.join(root, 'sites', `${checked(id, ID, 'site id')}.json`)
  const keyFile = (id: string) =>
    path.join(root, 'keys', `${checked(id, KEY_ID, 'key id')}.json`)
  const hashFile = (hash: string) =>
    path.join(root, 'key-hashes', `${checked(hash, HASH, 'key hash')}.json`)

  const directory: Directory = {
    async createAccount(account) {
      await createJson(
        accountFile(account.id),
        account,
        `Account ${account.id}`,
      )
    },
    getAccount: async (id) => readJson<AccountRecord>(accountFile(id)),
    async listAccounts() {
      const all = await readDirJson<AccountRecord>(path.join(root, 'accounts'))
      return all.sort((a, b) => (a.id < b.id ? -1 : 1))
    },
    async createSite(site) {
      await createJson(siteFile(site.id), site, `Site ${site.id}`)
    },
    getSite: async (id) => readJson<SiteRecord>(siteFile(id)),
    async listSites(accountId) {
      const all = await readDirJson<SiteRecord>(path.join(root, 'sites'))
      return all
        .filter((s) => s.accountId === accountId)
        .sort((a, b) => (a.id < b.id ? -1 : 1))
    },
    async updateSite(id, patch) {
      const site = await readJson<SiteRecord>(siteFile(id))
      if (!site) return undefined
      const next = {...site, ...patch}
      await writeJson(siteFile(id), next)
      return next
    },
    async createKey(key) {
      await createJson(keyFile(key.id), key, `Key ${key.id}`)
      await writeJson(hashFile(key.hash), {id: key.id})
    },
    async findKeyByHash(hash) {
      if (!HASH.test(hash)) return undefined
      const ref = await readJson<{id: string}>(hashFile(hash))
      return ref ? readJson<KeyRecord>(keyFile(ref.id)) : undefined
    },
    async listKeys(scope) {
      const all = await readDirJson<KeyRecord>(path.join(root, 'keys'))
      return all
        .filter((k) =>
          'siteId' in scope
            ? k.kind === 'site' && k.siteId === scope.siteId
            : k.kind === 'admin' && k.accountId === scope.accountId,
        )
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
    },
    async revokeKey(id, at) {
      const key = await readJson<KeyRecord>(keyFile(id))
      if (!key) return undefined
      const next = {...key, revokedAt: key.revokedAt ?? at}
      await writeJson(keyFile(id), next)
      return next
    },
  }

  const projectDir = (scope: VersionScope) =>
    path.join(
      root,
      'versions',
      checked(scope.accountId, ID, 'account id'),
      checked(scope.siteId, ID, 'site id'),
      // Project ids are free text: hash them into a safe folder name.
      createHash('sha256').update(scope.projectId).digest('hex'),
    )
  const metaFile = (scope: VersionScope, id: string) =>
    path.join(
      projectDir(scope),
      `${checked(id, VERSION_ID, 'version id')}.json`,
    )
  const bodyFile = (scope: VersionScope, id: string) =>
    path.join(
      projectDir(scope),
      `${checked(id, VERSION_ID, 'version id')}.body.json`,
    )

  /** Every version of a site, deleted ones included, by project. */
  async function siteVersions(accountId: string, siteId: string) {
    const siteDir = path.join(
      root,
      'versions',
      checked(accountId, ID, 'account id'),
      checked(siteId, ID, 'site id'),
    )
    let dirs: string[]
    try {
      dirs = await fs.readdir(siteDir)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw e
    }
    const out: {projectId: string; items: VersionRecord[]}[] = []
    for (const d of dirs) {
      const project = await readJson<{projectId: string}>(
        path.join(siteDir, d, 'project.json'),
      )
      if (!project) continue
      const {projectId} = project
      const {items} = await versions.list(
        {accountId, siteId, projectId},
        {limit: Number.MAX_SAFE_INTEGER, includeDeleted: true},
      )
      out.push({projectId, items})
    }
    return out
  }

  /** The last update of each file still running, so they run one by one. */
  const updating = new Map<string, Promise<unknown>>()

  async function oneByOne<T>(file: string, fn: () => Promise<T>): Promise<T> {
    const run = (updating.get(file) ?? Promise.resolve()).then(fn, fn)
    updating.set(file, run)
    try {
      return await run
    } finally {
      if (updating.get(file) === run) updating.delete(file)
    }
  }

  const versions: VersionStore = {
    async listProjects({accountId, siteId}) {
      return (await siteVersions(accountId, siteId))
        .filter(({items}) => items.length > 0)
        .map(({projectId, items}) => summarizeProject(projectId, items))
        .sort((x, y) => (x.projectId < y.projectId ? -1 : 1))
    },
    async listRequests({accountId, siteId}, query) {
      const projects = await siteVersions(accountId, siteId)
      return pickRequests(
        projects.flatMap(({items}) => items),
        query,
      )
    },
    async list(scope, query) {
      const dir = projectDir(scope)
      let names: string[]
      try {
        names = await fs.readdir(dir)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {items: []}
        throw e
      }
      const ids = names
        .filter((n) => /^[0-9A-Z]{26}\.json$/.test(n))
        .map((n) => n.slice(0, -'.json'.length))
        .sort((a, b) => (a < b ? 1 : -1))
      const records: VersionRecord[] = []
      for (const id of ids) {
        const r = await readJson<VersionRecord>(path.join(dir, `${id}.json`))
        if (r) records.push(r)
      }
      return pageVersions(records, query)
    },
    get: (scope, id) =>
      VERSION_ID.test(id)
        ? readJson<VersionRecord>(metaFile(scope, id))
        : Promise.resolve(undefined),
    getBody: (scope, id) =>
      VERSION_ID.test(id)
        ? readJson<VersionBody>(bodyFile(scope, id))
        : Promise.resolve(undefined),
    async create(scope, record, body) {
      if (await readJson(metaFile(scope, record.id)))
        throw new StorageConflictError(`Version ${record.id} exists`)
      // Body first: a meta file without its body would list a broken version.
      await writeJson(bodyFile(scope, record.id), body)
      await fs.writeFile(
        path.join(projectDir(scope), 'project.json'),
        JSON.stringify({projectId: scope.projectId}),
        'utf8',
      )
      await createJson(
        metaFile(scope, record.id),
        record,
        `Version ${record.id}`,
      )
    },
    async update(scope, id, patch, ifStatus) {
      if (!VERSION_ID.test(id)) return undefined
      const file = metaFile(scope, id)
      return oneByOne(file, async () => {
        const record = await readJson<VersionRecord>(file)
        if (!record || (ifStatus && !ifStatus.includes(record.status)))
          return undefined
        const next = applyVersionPatch(record, patch)
        await writeJson(file, next)
        return next
      })
    },
    async purge(scope, id) {
      if (!VERSION_ID.test(id)) return false
      const record = await readJson<VersionRecord>(metaFile(scope, id))
      if (!record) return false
      await fs.rm(metaFile(scope, id), {force: true})
      await fs.rm(bodyFile(scope, id), {force: true})
      return true
    },
  }

  return {directory, versions}
}
