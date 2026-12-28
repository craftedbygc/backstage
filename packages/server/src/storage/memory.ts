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

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

function scopeKey(scope: VersionScope): string {
  return JSON.stringify([scope.accountId, scope.siteId, scope.projectId])
}

/** Keeps everything in memory. For tests, demos and the playground. */
export function memoryStorage(): VersionsStorage {
  const accounts = new Map<string, AccountRecord>()
  const sites = new Map<string, SiteRecord>()
  const keys = new Map<string, KeyRecord>()
  const projects = new Map<
    string,
    Map<string, {record: VersionRecord; body: VersionBody}>
  >()

  const directory: Directory = {
    async createAccount(account) {
      if (accounts.has(account.id))
        throw new StorageConflictError(`Account ${account.id} exists`)
      accounts.set(account.id, clone(account))
    },
    async getAccount(id) {
      const a = accounts.get(id)
      return a && clone(a)
    },
    async listAccounts() {
      return [...accounts.values()]
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map(clone)
    },
    async createSite(site) {
      if (sites.has(site.id))
        throw new StorageConflictError(`Site ${site.id} exists`)
      sites.set(site.id, clone(site))
    },
    async getSite(id) {
      const s = sites.get(id)
      return s && clone(s)
    },
    async listSites(accountId) {
      return [...sites.values()]
        .filter((s) => s.accountId === accountId)
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map(clone)
    },
    async updateSite(id, patch) {
      const s = sites.get(id)
      if (!s) return undefined
      const next = {...s, ...clone(patch)}
      sites.set(id, next)
      return clone(next)
    },
    async createKey(key) {
      if (keys.has(key.id))
        throw new StorageConflictError(`Key ${key.id} exists`)
      keys.set(key.id, clone(key))
    },
    async findKeyByHash(hash) {
      for (const k of keys.values()) if (k.hash === hash) return clone(k)
      return undefined
    },
    async listKeys(scope) {
      return [...keys.values()]
        .filter((k) =>
          'siteId' in scope
            ? k.kind === 'site' && k.siteId === scope.siteId
            : k.kind === 'admin' && k.accountId === scope.accountId,
        )
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
        .map(clone)
    },
    async revokeKey(id, at) {
      const k = keys.get(id)
      if (!k) return undefined
      const next = {...k, revokedAt: k.revokedAt ?? at}
      keys.set(id, next)
      return clone(next)
    },
  }

  const project = (scope: VersionScope) => {
    const key = scopeKey(scope)
    let p = projects.get(key)
    if (!p) projects.set(key, (p = new Map()))
    return p
  }

  const versions: VersionStore = {
    async listProjects({accountId, siteId}) {
      const out = []
      for (const [key, p] of projects) {
        const [a, s, projectId] = JSON.parse(key) as string[]
        if (a !== accountId || s !== siteId || p.size === 0) continue
        out.push(
          summarizeProject(
            projectId,
            [...p.values()].map((v) => v.record),
          ),
        )
      }
      return out.sort((x, y) => (x.projectId < y.projectId ? -1 : 1))
    },
    async list(scope, query) {
      const all = [...project(scope).values()]
        .map((v) => v.record)
        .sort((a, b) => (a.id < b.id ? 1 : -1))
      return clone(pageVersions(all, query))
    },
    async get(scope, id) {
      const v = project(scope).get(id)
      return v && clone(v.record)
    },
    async getBody(scope, id) {
      const v = project(scope).get(id)
      return v && clone(v.body)
    },
    async create(scope, record, body) {
      const p = project(scope)
      if (p.has(record.id))
        throw new StorageConflictError(`Version ${record.id} exists`)
      p.set(record.id, {record: clone(record), body: clone(body)})
    },
    async update(scope, id, patch, ifStatus) {
      const v = project(scope).get(id)
      if (!v || (ifStatus && !ifStatus.includes(v.record.status)))
        return undefined
      v.record = applyVersionPatch(v.record, patch)
      return clone(v.record)
    },
    async listRequests({accountId, siteId}, query) {
      const all: VersionRecord[] = []
      for (const [key, p] of projects) {
        const [a, s] = JSON.parse(key) as string[]
        if (a !== accountId || s !== siteId) continue
        for (const v of p.values()) all.push(v.record)
      }
      return clone(pickRequests(all, query))
    },
    async purge(scope, id) {
      return project(scope).delete(id)
    },
  }

  return {directory, versions}
}
