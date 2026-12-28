/**
 * Behaviour every storage backend must have. A backend's test file calls
 * `describeVersionsStorage('my backend', async () => ({storage, cleanup}))`.
 *
 * Uses Jest's globals; not part of the package's runtime entry points.
 */
import type {
  KeyRecord,
  SiteRecord,
  VersionBody,
  VersionPatchRecord,
  VersionRecord,
  VersionScope,
  VersionsStorage,
} from './types'
import {StorageConflictError} from './types'

export type StorageFactory = () => Promise<{
  storage: VersionsStorage
  cleanup?: () => Promise<void>
}>

const T0 = '2026-12-19T10:00:00.000Z'

const state = (revision: string, extra: Record<string, unknown> = {}) => ({
  sheetsById: {Home: {staticOverrides: {byObject: {}}, ...extra}},
  revisionHistory: [revision],
  definitionVersion: '0.4.0',
})

const body = (revision: string): VersionBody => ({
  state: state(revision, {n: revision}),
  baseState: state('base'),
})

let idCounter = 0
/** Distinct, increasing ULID-shaped ids. */
function versionId(): string {
  idCounter++
  return `01JF${String(idCounter).padStart(22, '0')}`
}

function version(scope: VersionScope, label: string): VersionRecord {
  return {
    id: versionId(),
    site: scope.siteId,
    projectId: scope.projectId,
    label,
    author: {name: 'Maya'},
    createdAt: T0,
    updatedAt: T0,
    source: {env: 'remote'},
    revision: `r_${label}`,
    baseRevision: 'base',
    definitionVersion: '0.4.0',
    summary: {changed: 1, sheets: ['Home']},
    status: 'open',
  }
}

const site = (id: string, accountId = 'acme'): SiteRecord => ({
  id,
  accountId,
  name: id,
  createdAt: T0,
  updatedAt: T0,
})

const key = (
  id: string,
  hash: string,
  extra: Partial<KeyRecord> = {},
): KeyRecord => ({
  id,
  kind: 'site',
  accountId: 'acme',
  siteId: 'web',
  name: id,
  hash,
  createdAt: T0,
  ...extra,
})

const hash = (c: string) => c.repeat(64)

export function describeVersionsStorage(
  name: string,
  factory: StorageFactory,
): void {
  describe(`versions storage: ${name}`, () => {
    let storage: VersionsStorage
    let cleanup: (() => Promise<void>) | undefined

    beforeEach(async () => {
      ;({storage, cleanup} = await factory())
    })
    afterEach(async () => {
      await cleanup?.()
    })

    describe('directory', () => {
      test('accounts: create, get, list, conflict', async () => {
        const d = storage.directory
        await d.createAccount({id: 'acme', name: 'Acme', createdAt: T0})
        await d.createAccount({id: 'beta', name: 'Beta', createdAt: T0})
        expect(await d.getAccount('acme')).toEqual({
          id: 'acme',
          name: 'Acme',
          createdAt: T0,
        })
        expect(await d.getAccount('nope')).toBeUndefined()
        expect((await d.listAccounts()).map((a) => a.id)).toEqual([
          'acme',
          'beta',
        ])
        await expect(
          d.createAccount({id: 'acme', name: 'Again', createdAt: T0}),
        ).rejects.toBeInstanceOf(StorageConflictError)
      })

      test('sites: create, get, list by account, update, conflict', async () => {
        const d = storage.directory
        await d.createSite(site('web'))
        await d.createSite(site('app'))
        await d.createSite(site('other', 'beta'))
        expect((await d.listSites('acme')).map((s) => s.id)).toEqual([
          'app',
          'web',
        ])
        await expect(d.createSite(site('web', 'beta'))).rejects.toBeInstanceOf(
          StorageConflictError,
        )
        const updated = await d.updateSite('web', {
          name: 'Website',
          allowedOrigins: ['https://review.example'],
          updatedAt: '2026-12-20T00:00:00.000Z',
        })
        expect(updated).toMatchObject({
          id: 'web',
          accountId: 'acme',
          name: 'Website',
          allowedOrigins: ['https://review.example'],
        })
        expect(await d.getSite('web')).toEqual(updated)
        expect(await d.updateSite('nope', {name: 'x'})).toBeUndefined()
      })

      test('keys: create, find by hash, list, revoke', async () => {
        const d = storage.directory
        await d.createKey(key('k000000001', hash('a')))
        await d.createKey(
          key('k000000002', hash('b'), {createdAt: '2026-12-19T11:00:00.000Z'}),
        )
        await d.createKey(
          key('k000000003', hash('c'), {kind: 'admin', siteId: undefined}),
        )
        expect(await d.findKeyByHash(hash('b'))).toMatchObject({
          id: 'k000000002',
          siteId: 'web',
        })
        expect(await d.findKeyByHash(hash('d'))).toBeUndefined()
        expect((await d.listKeys({siteId: 'web'})).map((k) => k.id)).toEqual([
          'k000000001',
          'k000000002',
        ])
        expect(
          (await d.listKeys({accountId: 'acme', kind: 'admin'})).map(
            (k) => k.id,
          ),
        ).toEqual(['k000000003'])
        await expect(
          d.createKey(key('k000000001', hash('e'))),
        ).rejects.toBeInstanceOf(StorageConflictError)

        const revoked = await d.revokeKey('k000000001', T0)
        expect(revoked?.revokedAt).toBe(T0)
        expect((await d.findKeyByHash(hash('a')))?.revokedAt).toBe(T0)
        // Revoking again keeps the first time.
        expect(
          (await d.revokeKey('k000000001', '2027-01-01T00:00:00.000Z'))
            ?.revokedAt,
        ).toBe(T0)
        expect(await d.revokeKey('k00000000x', T0)).toBeUndefined()
      })

      test('keys: a default key keeps its encrypted copy', async () => {
        const d = storage.directory
        await d.createKey(
          key('k000000004', hash('e'), {
            isDefault: true,
            encryptedKey: 'v1.aXY.Y2lwaGVy',
          }),
        )
        await d.createKey(
          key('k000000005', hash('f'), {createdAt: '2026-12-19T11:00:00.000Z'}),
        )
        const [def, plain] = await d.listKeys({siteId: 'web'})
        expect(def).toMatchObject({
          id: 'k000000004',
          isDefault: true,
          encryptedKey: 'v1.aXY.Y2lwaGVy',
        })
        expect(plain.isDefault).toBeUndefined()
        expect(plain.encryptedKey).toBeUndefined()
        expect((await d.revokeKey('k000000004', T0))?.encryptedKey).toBe(
          'v1.aXY.Y2lwaGVy',
        )
      })
    })

    describe('versions', () => {
      const scope: VersionScope = {
        accountId: 'acme',
        siteId: 'web',
        projectId: 'Home page / hero',
      }

      test('create, get, getBody', async () => {
        const v = version(scope, 'first')
        const b = body('r1')
        await storage.versions.create(scope, v, b)
        expect(await storage.versions.get(scope, v.id)).toEqual(v)
        expect(await storage.versions.getBody(scope, v.id)).toEqual(b)
        expect(
          await storage.versions.get(scope, '01JF0000000000000000000000'),
        ).toBeUndefined()
        expect(await storage.versions.get(scope, 'not-an-id')).toBeUndefined()
        await expect(
          storage.versions.create(scope, v, body('r2')),
        ).rejects.toBeInstanceOf(StorageConflictError)
        expect(await storage.versions.getBody(scope, v.id)).toEqual(b)
      })

      test('scopes are separate', async () => {
        const v = version(scope, 'first')
        await storage.versions.create(scope, v, body('r1'))
        for (const other of [
          {...scope, projectId: 'Other'},
          {...scope, siteId: 'app'},
          {...scope, accountId: 'beta'},
        ]) {
          expect(await storage.versions.get(other, v.id)).toBeUndefined()
          expect(
            (await storage.versions.list(other, {limit: 10})).items,
          ).toEqual([])
        }
      })

      test('list: newest first, paged, filtered', async () => {
        const created: VersionRecord[] = []
        for (const label of ['a', 'b', 'c', 'd', 'e']) {
          const v = version(scope, label)
          created.push(v)
          await storage.versions.create(scope, v, body(label))
        }
        await storage.versions.update(scope, created[1].id, {
          status: 'merged',
          updatedAt: T0,
        })
        await storage.versions.update(scope, created[3].id, {
          deletedAt: T0,
          updatedAt: T0,
        })

        const page1 = await storage.versions.list(scope, {limit: 2})
        expect(page1.items.map((v) => v.label)).toEqual(['e', 'c'])
        expect(page1.cursor).toBeDefined()
        const page2 = await storage.versions.list(scope, {
          limit: 2,
          cursor: page1.cursor,
        })
        expect(page2.items.map((v) => v.label)).toEqual(['b', 'a'])
        expect(page2.cursor).toBeUndefined()

        const merged = await storage.versions.list(scope, {
          limit: 10,
          status: 'merged',
        })
        expect(merged.items.map((v) => v.label)).toEqual(['b'])

        const withDeleted = await storage.versions.list(scope, {
          limit: 10,
          includeDeleted: true,
        })
        expect(withDeleted.items.map((v) => v.label)).toEqual([
          'e',
          'd',
          'c',
          'b',
          'a',
        ])
      })

      test('update: label, note, status, soft delete and restore', async () => {
        const v = version(scope, 'first')
        await storage.versions.create(scope, v, body('r1'))
        const later = '2026-12-19T12:00:00.000Z'
        let r = await storage.versions.update(scope, v.id, {
          label: 'renamed',
          note: 'a note',
          status: 'dismissed',
          updatedAt: later,
        })
        expect(r).toMatchObject({
          label: 'renamed',
          note: 'a note',
          status: 'dismissed',
          updatedAt: later,
          createdAt: T0,
        })
        r = await storage.versions.update(scope, v.id, {
          note: null,
          deletedAt: later,
          updatedAt: later,
        })
        expect(r?.note).toBeUndefined()
        expect(r?.deletedAt).toBe(later)
        expect((await storage.versions.get(scope, v.id))?.deletedAt).toBe(later)
        r = await storage.versions.update(scope, v.id, {
          deletedAt: null,
          updatedAt: later,
        })
        expect(r?.deletedAt).toBeUndefined()
        expect(r?.label).toBe('renamed')
        expect(
          await storage.versions.update(scope, '01JF0000000000000000000000', {
            updatedAt: later,
          }),
        ).toBeUndefined()
      })

      test('update: only from the given statuses, and one of two at once wins', async () => {
        const v = version(scope, 'first')
        await storage.versions.create(scope, v, body('r1'))
        const answer = (status: 'merged' | 'dismissed', name: string) =>
          storage.versions.update(
            scope,
            v.id,
            {status, resolution: {at: T0, by: {name}}, updatedAt: T0},
            {status: ['open']},
          )
        const answers = await Promise.all([
          answer('merged', 'Sam'),
          answer('dismissed', 'Maya'),
          // Other fields aren't lost to an answer at the same moment.
          storage.versions.update(scope, v.id, {label: 'new', updatedAt: T0}),
        ])
        const won = answers.slice(0, 2).filter(Boolean)
        expect(won).toHaveLength(1)
        const stored = await storage.versions.get(scope, v.id)
        expect(stored).toMatchObject({
          label: 'new',
          status: won[0]!.status,
          resolution: won[0]!.resolution,
        })
        expect(await answer('merged', 'Late')).toBeUndefined()
        expect(await storage.versions.get(scope, v.id)).toEqual(stored)

        const reopened = await storage.versions.update(scope, v.id, {
          status: 'open',
          resolution: null,
          updatedAt: T0,
        })
        expect(reopened).toEqual({...v, label: 'new'})
      })

      test('update: of two requests at once, the first one stays', async () => {
        const v = version(scope, 'first')
        await storage.versions.create(scope, v, body('r1'))
        const ask = (name: string) =>
          storage.versions.update(
            scope,
            v.id,
            {
              status: 'open',
              resolution: null,
              request: {at: T0, by: {name}, note: name},
              updatedAt: T0,
            },
            {status: ['open', 'dismissed'], notWaiting: true},
          )
        const asked = async () => {
          const won = (await Promise.all([ask('Maya'), ask('Sam')])).filter(
            Boolean,
          )
          expect(won).toHaveLength(1)
          expect(await storage.versions.get(scope, v.id)).toEqual(won[0])
        }
        await asked()
        // Once it's dismissed, asking again replaces the old request.
        await storage.versions.update(scope, v.id, {
          status: 'dismissed',
          resolution: {at: T0, by: {name: 'Dev'}},
          updatedAt: T0,
        })
        await asked()
      })

      test('listRequests: waiting and recently answered, across projects', async () => {
        const other = {...scope, projectId: 'Another'}
        const at = (day: number) => `2026-12-${day}T10:00:00.000Z`
        const ask = async (
          where: VersionScope,
          label: string,
          day: number,
          patch: Partial<VersionPatchRecord> = {},
        ) => {
          const v = version(where, label)
          await storage.versions.create(where, v, body(label))
          await storage.versions.update(where, v.id, {
            request: {
              at: at(day),
              by: {name: 'Charlie', id: 'p1'},
              note: 'pls',
            },
            updatedAt: at(day),
            ...patch,
          })
          return v
        }
        const by = {name: 'Sam'}
        await storage.versions.create(
          scope,
          version(scope, 'never asked'),
          body('x'),
        )
        const waiting = await ask(scope, 'waiting', 11)
        await ask(other, 'merged', 12, {
          status: 'merged',
          resolution: {at: at(20), by},
        })
        await ask(scope, 'long ago', 13, {
          status: 'dismissed',
          resolution: {at: at(14), by},
        })
        await ask(scope, 'deleted', 15, {deletedAt: T0})
        const elsewhere = {...scope, siteId: 'app'}
        await ask(elsewhere, 'other site', 16)

        const query = {answeredSince: at(18), limit: 10}
        const items = await storage.versions.listRequests(scope, query)
        expect(items.map((v) => v.label)).toEqual(['waiting', 'merged'])
        expect(items[1]).toMatchObject({
          projectId: 'Another',
          resolution: {at: at(20), by},
        })
        expect(items[0]).toEqual({
          ...waiting,
          updatedAt: at(11),
          request: {at: at(11), by: {name: 'Charlie', id: 'p1'}, note: 'pls'},
        })
        // Waiting ones come first, so a full list keeps them, however old.
        await ask(scope, 'waiting too', 17)
        expect(
          (
            await storage.versions.listRequests(scope, {...query, limit: 2})
          ).map((v) => v.label),
        ).toEqual(['waiting too', 'waiting'])

        await storage.versions.update(scope, waiting.id, {
          request: null,
          updatedAt: T0,
        })
        expect(
          (await storage.versions.get(scope, waiting.id))?.request,
        ).toBeUndefined()
        expect(
          (await storage.versions.listRequests(scope, query)).map(
            (v) => v.label,
          ),
        ).toEqual(['waiting too', 'merged'])
      })

      test('listProjects: per project counts, by projectId', async () => {
        const other = {...scope, projectId: 'Another'}
        const a = version(scope, 'a')
        const b = {
          ...version(scope, 'b'),
          createdAt: '2026-12-19T11:00:00.000Z',
        }
        const c = version(other, 'c')
        await storage.versions.create(scope, a, body('a'))
        await storage.versions.create(scope, b, body('b'))
        await storage.versions.create(other, c, body('c'))
        await storage.versions.create(
          {...scope, siteId: 'app'},
          version({...scope, siteId: 'app'}, 'x'),
          body('x'),
        )
        await storage.versions.update(scope, a.id, {
          deletedAt: T0,
          updatedAt: T0,
        })
        expect(
          await storage.versions.listProjects({
            accountId: 'acme',
            siteId: 'web',
          }),
        ).toEqual([
          {projectId: 'Another', versions: 1, deleted: 0, lastSavedAt: T0},
          {
            projectId: scope.projectId,
            versions: 1,
            deleted: 1,
            lastSavedAt: '2026-12-19T11:00:00.000Z',
          },
        ])
        await storage.versions.purge(other, c.id)
        expect(
          (
            await storage.versions.listProjects({
              accountId: 'acme',
              siteId: 'web',
            })
          ).map((p) => p.projectId),
        ).toEqual([scope.projectId])
        expect(
          await storage.versions.listProjects({
            accountId: 'beta',
            siteId: 'web',
          }),
        ).toEqual([])
      })

      test('purge removes the version and its body', async () => {
        const v = version(scope, 'first')
        await storage.versions.create(scope, v, body('r1'))
        expect(await storage.versions.purge(scope, v.id)).toBe(true)
        expect(await storage.versions.get(scope, v.id)).toBeUndefined()
        expect(await storage.versions.getBody(scope, v.id)).toBeUndefined()
        expect(await storage.versions.purge(scope, v.id)).toBe(false)
      })
    })
  })
}
