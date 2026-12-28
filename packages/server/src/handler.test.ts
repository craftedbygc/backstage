import http from 'http'
import type {AddressInfo} from 'net'
import {createVersionsHandler} from './handler'
import type {VersionsHandler} from './handler'
import {createVersionsServer} from './node'
import {memoryStorage} from './storage/memory'
import type {VersionsStorage} from './storage/types'
import type {RemoteVersionMeta} from './protocol'

const ROOT = 'root-key-for-tests'
const ORIGIN = 'https://review.example.com'

const state = (revision: string, extra: Record<string, unknown> = {}) => ({
  sheetsById: {Home: {staticOverrides: {byObject: {}}, ...extra}},
  revisionHistory: [revision, 'older'],
  definitionVersion: '0.4.0',
})

let storage: VersionsStorage
let handler: VersionsHandler
let clock: Date

function call(
  method: string,
  path: string,
  opts: {key?: string; body?: unknown; origin?: string} = {},
) {
  const headers = new Headers()
  if (opts.key) headers.set('authorization', `Bearer ${opts.key}`)
  if (opts.origin) headers.set('origin', opts.origin)
  if (opts.body !== undefined) headers.set('content-type', 'application/json')
  return handler(
    new Request(`https://versions.example${path}`, {
      method,
      headers,
      body:
        opts.body === undefined
          ? undefined
          : typeof opts.body === 'string'
            ? opts.body
            : JSON.stringify(opts.body),
    }),
  )
}

async function callJson(
  method: string,
  path: string,
  opts: Parameters<typeof call>[2] = {},
) {
  const res = await call(method, path, opts)
  return {status: res.status, body: await res.json(), headers: res.headers}
}

/** Creates account `acme` with site `web`; returns the keys. */
async function setup() {
  const account = await callJson('POST', '/v1/admin/accounts', {
    key: ROOT,
    body: {id: 'acme', name: 'Acme'},
  })
  expect(account.status).toBe(201)
  const admin: string = account.body.adminKey.key
  expect(admin).toMatch(/^bs_admin_[0-9a-z]{10}_[0-9a-z]{32}$/)

  const site = await callJson('POST', '/v1/admin/sites', {
    key: admin,
    body: {id: 'web', name: 'Website'},
  })
  expect(site.status).toBe(201)

  const key = await callJson('POST', '/v1/admin/sites/web/keys', {
    key: admin,
    body: {name: 'client team'},
  })
  expect(key.status).toBe(201)
  const siteKey: string = key.body.key.key
  expect(siteKey).toMatch(/^bs_site_[0-9a-z]{10}_[0-9a-z]{32}$/)
  return {admin, siteKey, siteKeyId: key.body.key.id as string}
}

const P = '/v1/sites/web/projects/home/versions'

const save = (key: string, extra: Record<string, unknown> = {}) =>
  callJson('POST', P, {
    key,
    body: {
      state: state('r_theirs', {edited: true}),
      baseState: state('r_base'),
      label: 'Hero intro, slower ease',
      note: 'Client wanted the title to land later.',
      author: {name: 'Maya'},
      source: {env: 'remote', url: 'https://review.example.com/'},
      summary: {changed: 9, sheets: ['Home']},
      ...extra,
    },
  })

beforeEach(() => {
  storage = memoryStorage()
  clock = new Date('2026-12-19T10:00:00.000Z')
  handler = createVersionsHandler({
    storage,
    rootKey: ROOT,
    now: () => clock,
  })
})

test('health needs no key', async () => {
  const res = await callJson('GET', '/v1/health')
  expect(res.status).toBe(200)
  expect(res.body).toEqual({
    ok: true,
    name: 'backstage-versions-server',
    apiVersion: 1,
  })
})

test('unknown paths are 404', async () => {
  expect((await call('GET', '/elsewhere')).status).toBe(404)
  expect((await call('GET', '/v1/nope')).status).toBe(404)
})

test('CORS preflight is answered for any origin', async () => {
  const res = await call('OPTIONS', P, {origin: 'https://anything.example'})
  expect(res.status).toBe(204)
  expect(res.headers.get('access-control-allow-origin')).toBe(
    'https://anything.example',
  )
  expect(res.headers.get('access-control-allow-headers')).toContain(
    'authorization',
  )
})

describe('auth', () => {
  test('requests without a key, or with a wrong one, are 401', async () => {
    await setup()
    expect((await callJson('GET', P)).status).toBe(401)
    const wrong = await callJson('GET', P, {
      key: 'bs_site_aaaaaaaaaa_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    })
    expect(wrong.status).toBe(401)
    expect(wrong.body.error).toBe('unauthorized')
    expect((await callJson('GET', P, {key: 'garbage'})).status).toBe(401)
  })

  test('GET /v1/sites/:siteId checks a key', async () => {
    const {siteKey, siteKeyId} = await setup()
    const res = await callJson('GET', '/v1/sites/web', {key: siteKey})
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      ok: true,
      site: {id: 'web', name: 'Website'},
      key: {id: siteKeyId, name: 'client team', kind: 'site'},
    })
  })

  test("a site key can't reach another site", async () => {
    const {admin, siteKey} = await setup()
    await callJson('POST', '/v1/admin/sites', {key: admin, body: {id: 'app'}})
    const other = await callJson(
      'GET',
      '/v1/sites/app/projects/home/versions',
      {
        key: siteKey,
      },
    )
    expect(other.status).toBe(403)
    const missing = await callJson('GET', '/v1/sites/nope', {key: siteKey})
    expect(missing.status).toBe(403)
  })

  test("a site key can't use admin routes, and an admin key can't reach other accounts", async () => {
    const {admin, siteKey} = await setup()
    expect(
      (await callJson('GET', '/v1/admin/sites', {key: siteKey})).status,
    ).toBe(403)

    const beta = await callJson('POST', '/v1/admin/accounts', {
      key: ROOT,
      body: {id: 'beta'},
    })
    const betaAdmin: string = beta.body.adminKey.key
    expect(
      (await callJson('GET', '/v1/admin/sites/web/keys', {key: betaAdmin}))
        .status,
    ).toBe(404)
    expect((await callJson('GET', P, {key: betaAdmin})).status).toBe(403)
    // The account's own admin key may use site routes.
    expect((await callJson('GET', P, {key: admin})).status).toBe(200)
  })

  test('only the root key manages accounts', async () => {
    const {admin} = await setup()
    expect(
      (await callJson('GET', '/v1/admin/accounts', {key: admin})).status,
    ).toBe(403)
    const list = await callJson('GET', '/v1/admin/accounts', {key: ROOT})
    expect(list.body.accounts.map((a: {id: string}) => a.id)).toEqual(['acme'])
    expect((await callJson('GET', P, {key: ROOT})).status).toBe(403)
  })

  test('a revoked key stops working; others keep working', async () => {
    const {admin, siteKey, siteKeyId} = await setup()
    const second = await callJson('POST', '/v1/admin/sites/web/keys', {
      key: admin,
      body: {name: 'Maya'},
    })
    const revoke = await callJson(
      'DELETE',
      `/v1/admin/sites/web/keys/${siteKeyId}`,
      {key: admin},
    )
    expect(revoke.status).toBe(200)
    expect(revoke.body.key.revokedAt).toBe(clock.toISOString())
    expect(revoke.body.key.hash).toBeUndefined()
    expect((await callJson('GET', P, {key: siteKey})).status).toBe(401)
    expect((await callJson('GET', P, {key: second.body.key.key})).status).toBe(
      200,
    )
    const keys = await callJson('GET', '/v1/admin/sites/web/keys', {key: admin})
    expect(keys.body.keys).toHaveLength(2)
    expect(keys.body.keys[0].hash).toBeUndefined()
    expect(
      (
        await callJson('DELETE', '/v1/admin/sites/web/keys/zzzzzzzzzz', {
          key: admin,
        })
      ).status,
    ).toBe(404)
  })

  test('allowed origins are enforced when the site has them', async () => {
    const {admin, siteKey} = await setup()
    expect(
      (await callJson('GET', P, {key: siteKey, origin: 'https://x.example'}))
        .status,
    ).toBe(200)
    const patched = await callJson('PATCH', '/v1/admin/sites/web', {
      key: admin,
      body: {allowedOrigins: [ORIGIN]},
    })
    expect(patched.body.site.allowedOrigins).toEqual([ORIGIN])
    const refused = await callJson('GET', P, {
      key: siteKey,
      origin: 'https://x.example',
    })
    expect(refused.status).toBe(403)
    const allowed = await callJson('GET', P, {key: siteKey, origin: ORIGIN})
    expect(allowed.status).toBe(200)
    expect(allowed.headers.get('access-control-allow-origin')).toBe(ORIGIN)
    expect(
      (
        await callJson('PATCH', '/v1/admin/sites/web', {
          key: admin,
          body: {allowedOrigins: ['not a url']},
        })
      ).status,
    ).toBe(400)
    await callJson('PATCH', '/v1/admin/sites/web', {
      key: admin,
      body: {allowedOrigins: ['http://localhost:*']},
    })
    const from = async (origin: string) =>
      (await callJson('GET', P, {key: siteKey, origin})).status
    expect(await from('http://localhost:8083')).toBe(200)
    expect(await from('http://localhost.evil.example')).toBe(403)
  })
})

describe('versions', () => {
  test('save, list, get', async () => {
    const {siteKey} = await setup()
    const saved = await save(siteKey)
    expect(saved.status).toBe(201)
    const version: RemoteVersionMeta = saved.body.version
    expect(version).toEqual({
      id: expect.stringMatching(/^[0-9A-Z]{26}$/),
      site: 'web',
      projectId: 'home',
      label: 'Hero intro, slower ease',
      note: 'Client wanted the title to land later.',
      author: {name: 'Maya'},
      createdAt: clock.toISOString(),
      updatedAt: clock.toISOString(),
      source: {env: 'remote', url: 'https://review.example.com/'},
      revision: 'r_theirs',
      baseRevision: 'r_base',
      definitionVersion: '0.4.0',
      summary: {changed: 9, sheets: ['Home']},
      status: 'open',
    })

    const list = await callJson('GET', P, {key: siteKey})
    expect(list.body).toEqual({ok: true, items: [version]})

    const got = await callJson('GET', `${P}/${version.id}`, {key: siteKey})
    expect(got.status).toBe(200)
    expect(got.body.version).toEqual({
      ...version,
      state: state('r_theirs', {edited: true}),
      baseState: state('r_base'),
    })
  })

  test('project ids are free text, URL-encoded', async () => {
    const {siteKey} = await setup()
    const path = `/v1/sites/web/projects/${encodeURIComponent(
      'Home page / hero',
    )}/versions`
    const saved = await callJson('POST', path, {
      key: siteKey,
      body: {
        state: state('r1'),
        baseState: state('r0'),
        label: 'x',
        author: {name: 'Sam'},
      },
    })
    expect(saved.status).toBe(201)
    expect(saved.body.version.projectId).toBe('Home page / hero')
    expect(saved.body.version.summary).toEqual({changed: 0, sheets: ['Home']})
    expect(saved.body.version.source).toEqual({env: 'remote'})
    expect(
      (await callJson('GET', path, {key: siteKey})).body.items,
    ).toHaveLength(1)
    expect((await callJson('GET', P, {key: siteKey})).body.items).toHaveLength(
      0,
    )
  })

  test('list pages newest first and filters by status', async () => {
    const {siteKey} = await setup()
    const ids: string[] = []
    for (let i = 0; i < 5; i++) {
      clock = new Date(clock.getTime() + 1000)
      ids.push((await save(siteKey, {label: `v${i}`})).body.version.id)
    }
    const page1 = await callJson('GET', `${P}?limit=2`, {key: siteKey})
    expect(page1.body.items.map((v: RemoteVersionMeta) => v.label)).toEqual([
      'v4',
      'v3',
    ])
    const page2 = await callJson(
      'GET',
      `${P}?limit=2&cursor=${page1.body.cursor}`,
      {key: siteKey},
    )
    expect(page2.body.items.map((v: RemoteVersionMeta) => v.label)).toEqual([
      'v2',
      'v1',
    ])

    await callJson('PATCH', `${P}/${ids[0]}`, {
      key: siteKey,
      body: {status: 'merged'},
    })
    const merged = await callJson('GET', `${P}?status=merged`, {key: siteKey})
    expect(merged.body.items.map((v: RemoteVersionMeta) => v.label)).toEqual([
      'v0',
    ])
    expect(
      (await callJson('GET', `${P}?status=nope`, {key: siteKey})).status,
    ).toBe(400)
    expect((await callJson('GET', `${P}?limit=0`, {key: siteKey})).status).toBe(
      400,
    )
    expect(
      (await callJson('GET', `${P}?cursor=../x`, {key: siteKey})).status,
    ).toBe(400)
  })

  test('rename, note and status; the snapshot never changes', async () => {
    const {siteKey} = await setup()
    const {id} = (await save(siteKey)).body.version
    clock = new Date('2026-12-19T11:00:00.000Z')
    const patched = await callJson('PATCH', `${P}/${id}`, {
      key: siteKey,
      body: {label: '  Renamed  ', note: null, status: 'dismissed'},
    })
    expect(patched.status).toBe(200)
    expect(patched.body.version).toMatchObject({
      label: 'Renamed',
      status: 'dismissed',
      updatedAt: '2026-12-19T11:00:00.000Z',
      createdAt: '2026-12-19T10:00:00.000Z',
    })
    expect(patched.body.version.note).toBeUndefined()
    const got = await callJson('GET', `${P}/${id}`, {key: siteKey})
    expect(got.body.version.state).toEqual(state('r_theirs', {edited: true}))
    expect(
      (
        await callJson('PATCH', `${P}/${id}`, {
          key: siteKey,
          body: {label: ''},
        })
      ).status,
    ).toBe(400)
  })

  test('delete is soft and can be undone for 30 days', async () => {
    const {siteKey} = await setup()
    const {id} = (await save(siteKey)).body.version
    expect(
      (await callJson('DELETE', `${P}/${id}`, {key: siteKey})).status,
    ).toBe(200)
    expect((await callJson('GET', `${P}/${id}`, {key: siteKey})).status).toBe(
      404,
    )
    expect((await callJson('GET', P, {key: siteKey})).body.items).toEqual([])
    expect(
      (await callJson('DELETE', `${P}/${id}`, {key: siteKey})).status,
    ).toBe(404)

    const restored = await callJson('POST', `${P}/${id}/restore`, {
      key: siteKey,
    })
    expect(restored.status).toBe(200)
    expect(restored.body.version.deletedAt).toBeUndefined()
    expect((await callJson('GET', `${P}/${id}`, {key: siteKey})).status).toBe(
      200,
    )

    await callJson('DELETE', `${P}/${id}`, {key: siteKey})
    clock = new Date(clock.getTime() + 31 * 24 * 60 * 60 * 1000)
    expect(
      (await callJson('POST', `${P}/${id}/restore`, {key: siteKey})).status,
    ).toBe(404)
  })

  test('a base with no revisions (project made in code) is accepted', async () => {
    const {siteKey} = await setup()
    const saved = await save(siteKey, {
      baseState: {
        sheetsById: {},
        revisionHistory: [],
        definitionVersion: '0.4.0',
      },
    })
    expect(saved.status).toBe(201)
    expect('baseRevision' in saved.body.version).toBe(false)
  })

  test('save validates its input', async () => {
    const {siteKey} = await setup()
    const bad = async (extra: Record<string, unknown>) =>
      (await save(siteKey, extra)).status
    expect(await bad({state: {nope: true}})).toBe(400)
    expect(await bad({baseState: undefined})).toBe(400)
    expect(await bad({state: {...state('x'), revisionHistory: []}})).toBe(400)
    expect(await bad({label: ''})).toBe(400)
    expect(await bad({label: 'x'.repeat(121)})).toBe(400)
    expect(await bad({note: 'x'.repeat(2001)})).toBe(400)
    expect(await bad({author: {}})).toBe(400)
    expect(await bad({author: 'Maya'})).toBe(400)
    expect(await bad({source: {env: 'staging'}})).toBe(400)
    expect(await bad({summary: {changed: -1, sheets: []}})).toBe(400)
    expect(
      (await callJson('POST', P, {key: siteKey, body: 'not json'})).status,
    ).toBe(400)
    expect(
      (
        await callJson(
          'POST',
          `/v1/sites/web/projects/${'x'.repeat(201)}/versions`,
          {key: siteKey, body: {}},
        )
      ).status,
    ).toBe(400)
  })

  test('bodies over the limit are 413', async () => {
    const {siteKey} = await setup()
    handler = createVersionsHandler({storage, maxBodyBytes: 100})
    const res = await save(siteKey)
    expect(res.status).toBe(413)
    expect(res.body.error).toBe('too-large')
  })

  test('unknown version ids are 404', async () => {
    const {siteKey} = await setup()
    expect(
      (await callJson('GET', `${P}/01JF0000000000000000000000`, {key: siteKey}))
        .status,
    ).toBe(404)
    expect((await callJson('GET', `${P}/nope`, {key: siteKey})).status).toBe(
      404,
    )
  })
})

describe('publish requests', () => {
  const REQUESTS = '/v1/sites/web/requests'

  async function saved() {
    const {siteKey: key} = await setup()
    const {id} = (await save(key)).body.version
    const send = (method: string, suffix: string, body?: unknown) =>
      callJson(method, `${P}/${id}${suffix}`, {key, body})
    const list = async () =>
      (await callJson('GET', REQUESTS, {key})).body.items as RemoteVersionMeta[]
    return {id, key, send, list}
  }
  const charlie = {name: 'Charlie'}
  const sam = {name: 'Sam'}

  test('two people asking at once both see the request that stands', async () => {
    const {send, list} = await saved()
    // Both read the version before either writes.
    const {get} = storage.versions
    let bothRead!: () => void
    const waiting = new Promise<void>((resolve) => (bothRead = resolve))
    let reads = 0
    storage.versions.get = async (...args) => {
      const record = await get(...args)
      if (++reads === 2) bothRead()
      await waiting
      return record
    }
    const both = await Promise.all([
      send('POST', '/request', {by: charlie, note: 'Mine'}),
      send('POST', '/request', {by: sam}),
    ])
    expect(both.map((r) => r.status)).toEqual([200, 200])
    const [stands] = await list()
    expect(both.map((r) => r.body.version)).toEqual([stands, stands])
  })

  test('ask, and take it back', async () => {
    const {id, send, list} = await saved()
    expect(await list()).toEqual([])
    const asked = await send('POST', '/request', {
      note: ' For Monday ',
      by: charlie,
    })
    expect(asked.status).toBe(200)
    const request = {at: clock.toISOString(), by: charlie, note: 'For Monday'}
    expect(asked.body.version).toMatchObject({id, status: 'open', request})
    expect(await list()).toEqual([asked.body.version])

    // Asking twice keeps the first.
    clock = new Date('2026-12-19T11:00:00.000Z')
    const again = await send('POST', '/request', {by: sam})
    expect(again.body.version.request).toEqual(request)

    const withdrawn = await send('DELETE', '/request')
    expect(withdrawn.status).toBe(200)
    expect(withdrawn.body.version.request).toBeUndefined()
    expect(await list()).toEqual([])
    expect((await send('DELETE', '/request')).status).toBe(200)
  })

  test('the first answer counts, but a merge replaces dismissed', async () => {
    const {send, list} = await saved()
    await send('POST', '/request', {by: charlie})
    const dismissed = await send('PATCH', '', {status: 'dismissed', by: sam})
    const resolution = {at: clock.toISOString(), by: sam}
    expect(dismissed.body.version).toMatchObject({
      status: 'dismissed',
      resolution,
      request: {by: charlie},
    })
    expect(await list()).toHaveLength(1)

    clock = new Date('2026-12-19T11:00:00.000Z')
    const second = await send('PATCH', '', {status: 'dismissed', by: charlie})
    expect(second.status).toBe(200)
    expect(second.body.version.resolution).toEqual(resolution)

    const merged = await send('PATCH', '', {status: 'merged'})
    expect(merged.body.version).toMatchObject({
      status: 'merged',
      resolution: {at: clock.toISOString(), by: {name: 'Someone'}},
    })
    for (const [method, suffix, body] of [
      ['PATCH', '', {status: 'dismissed', by: sam}],
      ['PATCH', '', {status: 'open', fromStatus: 'dismissed'}],
      ['POST', '/request', {by: charlie}],
      ['DELETE', '/request', undefined],
    ] as const) {
      expect(await send(method, suffix, body)).toMatchObject({
        status: 409,
        body: {error: 'conflict'},
      })
    }
    expect((await list())[0]).toEqual(merged.body.version)

    const reopened = await send('PATCH', '', {
      status: 'open',
      fromStatus: 'merged',
    })
    expect(reopened.body.version).toMatchObject({
      status: 'open',
      request: {by: charlie},
    })
    expect(reopened.body.version.resolution).toBeUndefined()
  })

  test('asking again for a dismissed version reopens it', async () => {
    const {send} = await saved()
    await send('POST', '/request', {by: charlie})
    await send('PATCH', '', {status: 'dismissed', by: sam})
    clock = new Date('2026-12-19T11:00:00.000Z')
    const {version} = (await send('POST', '/request', {by: charlie})).body
    expect(version).toMatchObject({
      status: 'open',
      request: {at: clock.toISOString()},
    })
    expect(version.resolution).toBeUndefined()
  })

  test('answered ones leave the list after 30 days, waiting ones stay', async () => {
    const {key, send, list} = await saved()
    await send('POST', '/request', {by: charlie})
    await send('PATCH', '', {status: 'merged', by: sam})
    const waiting = (await save(key)).body.version.id
    await callJson('POST', `${P}/${waiting}/request`, {
      key,
      body: {by: charlie},
    })
    expect(await list()).toHaveLength(2)
    clock = new Date(clock.getTime() + 31 * 24 * 60 * 60 * 1000)
    expect((await list()).map((v) => v.id)).toEqual([waiting])
  })

  test('checks its input, and keeps deleted versions out', async () => {
    const {send, list} = await saved()
    expect((await send('POST', '/request', {})).status).toBe(400)
    expect((await send('GET', '/request')).status).toBe(405)
    expect(
      (await send('POST', '/request', {by: charlie, note: 'x'.repeat(2001)}))
        .status,
    ).toBe(400)
    await send('POST', '/request', {by: charlie})
    await send('DELETE', '')
    expect(await list()).toEqual([])
    expect((await send('POST', '/request', {by: charlie})).status).toBe(404)
    await send('POST', '/restore')
    expect(await list()).toHaveLength(1)
  })
})

describe('admin', () => {
  test('site ids are checked and unique', async () => {
    const {admin} = await setup()
    expect(
      (
        await callJson('POST', '/v1/admin/sites', {
          key: admin,
          body: {id: 'Bad Id'},
        })
      ).status,
    ).toBe(400)
    const dup = await callJson('POST', '/v1/admin/sites', {
      key: admin,
      body: {id: 'web'},
    })
    expect(dup.status).toBe(409)
    expect(dup.body.error).toBe('conflict')
    const sites = await callJson('GET', '/v1/admin/sites', {key: admin})
    expect(sites.body.sites.map((s: {id: string}) => s.id)).toEqual(['web'])
  })

  test('without a root key, nobody can create accounts', async () => {
    handler = createVersionsHandler({storage})
    const res = await callJson('POST', '/v1/admin/accounts', {
      key: ROOT,
      body: {id: 'acme'},
    })
    expect(res.status).toBe(401)
  })
})

test('runs behind a base path and in a Node http server', async () => {
  const server = createVersionsServer({
    storage: memoryStorage(),
    basePath: '/api',
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const {port} = server.address() as AddressInfo
    const body = await new Promise<string>((resolve, reject) => {
      http
        .get(`http://127.0.0.1:${port}/api/v1/health`, (res) => {
          let data = ''
          res.on('data', (c) => (data += c))
          res.on('end', () => resolve(data))
        })
        .on('error', reject)
    })
    expect(JSON.parse(body).name).toBe('backstage-versions-server')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

describe('default keys, projects and the admin page', () => {
  const withSecret = (keySecret: string) => {
    handler = createVersionsHandler({
      storage,
      rootKey: ROOT,
      keySecret,
      now: () => clock,
    })
  }

  test('without a key secret, sites get no default key', async () => {
    const {admin} = await setup()
    const site = await callJson('POST', '/v1/admin/sites', {
      key: admin,
      body: {id: 'app'},
    })
    expect(site.status).toBe(201)
    expect(site.body.defaultKey).toBeUndefined()
    const got = await callJson('GET', '/v1/admin/sites/app/default-key', {
      key: admin,
    })
    expect(got.status).toBe(404)
    const created = await callJson('POST', '/v1/admin/sites/app/default-key', {
      key: admin,
    })
    expect(created.status).toBe(400)
    expect(created.body.message).toContain('BACKSTAGE_VERSIONS_KEY_SECRET')
  })

  test('a new site gets a default key that works and can be shown again', async () => {
    withSecret('secret-one')
    const {admin} = await setup()
    const site = await callJson('POST', '/v1/admin/sites', {
      key: admin,
      body: {id: 'app', name: 'App'},
    })
    const key: string = site.body.defaultKey.key
    expect(site.body.defaultKey).toMatchObject({
      name: 'Everyone',
      isDefault: true,
    })
    const shown = await callJson('GET', '/v1/admin/sites/app/default-key', {
      key: admin,
    })
    expect(shown.body.key).toMatchObject({key, isDefault: true})
    expect(shown.body.key).not.toHaveProperty('encryptedKey')
    expect(shown.body.key).not.toHaveProperty('hash')
    expect((await callJson('GET', '/v1/sites/app', {key})).status).toBe(200)
    // Site keys can't read it.
    expect(
      (await callJson('GET', '/v1/admin/sites/app/default-key', {key})).status,
    ).toBe(403)

    // Another server secret can't decrypt it: rotate to recover.
    withSecret('secret-two')
    const wrong = await callJson('GET', '/v1/admin/sites/app/default-key', {
      key: admin,
    })
    expect(wrong.status).toBe(409)
    const rotated = await callJson('POST', '/v1/admin/sites/app/default-key', {
      key: admin,
    })
    expect(rotated.status).toBe(201)
    expect((await callJson('GET', '/v1/sites/app', {key})).status).toBe(401)
    expect(
      (await callJson('GET', '/v1/sites/app', {key: rotated.body.key.key}))
        .status,
    ).toBe(200)
  })

  test('projects and lists with deleted versions', async () => {
    const {admin, siteKey} = await setup()
    const first = await save(siteKey)
    clock = new Date('2026-12-19T11:00:00.000Z')
    await save(siteKey)
    const projects = await callJson('GET', '/v1/admin/sites/web/projects', {
      key: admin,
    })
    expect(projects.body.projects).toEqual([
      {
        projectId: first.body.version.projectId,
        versions: 2,
        deleted: 0,
        lastSavedAt: '2026-12-19T11:00:00.000Z',
      },
    ])
    expect(
      (await callJson('GET', '/v1/admin/sites/web/projects', {key: siteKey}))
        .status,
    ).toBe(403)

    const base = `/v1/sites/web/projects/${encodeURIComponent(
      first.body.version.projectId,
    )}/versions`
    await call('DELETE', `${base}/${first.body.version.id}`, {key: admin})
    const plain = await callJson('GET', base, {key: admin})
    expect(plain.body.items).toHaveLength(1)
    expect(plain.body.items[0]).not.toHaveProperty('deletedAt')
    const all = await callJson('GET', `${base}?deleted=include`, {key: admin})
    expect(all.body.items).toHaveLength(2)
    expect(all.body.items[1].deletedAt).toBeDefined()
    expect(
      (await callJson('GET', `${base}?deleted=yes`, {key: admin})).status,
    ).toBe(400)
  })

  test('the admin page is served with a strict CSP', async () => {
    const page = await call('GET', '/')
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toContain('text/html')
    expect(page.headers.get('content-security-policy')).toContain(
      "script-src 'self'",
    )
    expect(await page.text()).toContain('<div id="app">')
    const js = await call('GET', '/admin.js')
    expect(js.headers.get('content-type')).toContain('javascript')
    expect((await call('GET', '/admin.css')).status).toBe(200)
    expect((await call('GET', '/nope')).status).toBe(404)
    expect((await call('POST', '/')).status).toBe(404)

    handler = createVersionsHandler({storage, basePath: '/versions'})
    const redirect = await call('GET', '/versions')
    expect(redirect.status).toBe(308)
    expect(redirect.headers.get('location')).toBe('/versions/')
    expect((await call('GET', '/versions/')).status).toBe(200)
    expect((await call('GET', '/')).status).toBe(404)
  })
})
