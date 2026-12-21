/**
 * The Worker entry, bundled the way Wrangler bundles it, running in Miniflare
 * with D1 and R2 bindings: bootstrap with the root key, then save and read a
 * version with a site key.
 */
import fs from 'fs'
import path from 'path'
import {build} from 'esbuild'

// Untyped for the reason given in `storage/cloudflare.test.ts`.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {Miniflare, convertV4MiniflareOptions} = require('miniflare')

jest.setTimeout(60_000)

const ROOT = 'worker-test-root-key'
const BASE = 'http://versions.test/v1'
let mf: any

beforeAll(async () => {
  const bundle = await build({
    entryPoints: [path.join(__dirname, 'worker.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    external: ['cloudflare:*'],
    target: 'es2022',
    write: false,
  })
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: '2026-12-01',
      d1Databases: ['DB'],
      r2Buckets: ['VERSIONS_BUCKET'],
      bindings: {
        BACKSTAGE_VERSIONS_ROOT_KEY: ROOT,
        BACKSTAGE_VERSIONS_KEY_SECRET: 'key-secret-for-tests',
        BACKSTAGE_VERSIONS_MAX_BODY_BYTES: '20000',
      },
    }),
  )
  const db = await mf.getD1Database('DB')
  const dir = path.join(__dirname, '../migrations')
  for (const file of fs.readdirSync(dir).sort())
    for (const sql of fs
      .readFileSync(path.join(dir, file), 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run()
})

afterAll(async () => {
  await mf?.dispose()
})

async function call(
  method: string,
  route: string,
  key?: string,
  body?: unknown,
): Promise<any> {
  const res = await mf.dispatchFetch(BASE + route, {
    method,
    headers: {
      ...(key ? {authorization: `Bearer ${key}`} : {}),
      ...(body ? {'content-type': 'application/json'} : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return {status: res.status, ...(await res.json())}
}

test('the Worker serves the API from D1 and R2', async () => {
  expect(await call('GET', '/health')).toMatchObject({status: 200, ok: true})

  const account = await call('POST', '/admin/accounts', ROOT, {id: 'acme'})
  expect(account.status).toBe(201)
  const admin = account.adminKey.key
  const site = await call('POST', '/admin/sites', admin, {
    id: 'web',
    name: 'Web',
  })
  expect(site.status).toBe(201)
  // The default key, encrypted in D1, comes back the same.
  expect(
    (await call('GET', '/admin/sites/web/default-key', admin)).key.key,
  ).toBe(site.defaultKey.key)
  const siteKey = (
    await call('POST', '/admin/sites/web/keys', admin, {name: 'Reviewers'})
  ).key.key

  const state = (r: string) => ({
    sheetsById: {Home: {}},
    revisionHistory: [r],
    definitionVersion: '0.4.0',
  })
  const versions = '/sites/web/projects/Home%20page/versions'
  const saved = await call('POST', versions, siteKey, {
    state: state('r2'),
    baseState: state('r1'),
    label: 'First',
    author: {name: 'Maya'},
  })
  expect(saved).toMatchObject({status: 201, ok: true})
  const list = await call('GET', versions, siteKey)
  expect(list.items.map((v: any) => v.label)).toEqual(['First'])
  expect(
    (await call('GET', '/admin/sites/web/projects', admin)).projects,
  ).toMatchObject([{projectId: 'Home page', versions: 1, deleted: 0}])
  const full = await call('GET', `${versions}/${saved.version.id}`, siteKey)
  expect(full.version.state).toEqual(state('r2'))
  expect(full.version.baseState).toEqual(state('r1'))
  // Served by splicing the stored body in: the meta must still be all there.
  expect(full.version).toEqual({
    ...saved.version,
    state: state('r2'),
    baseState: state('r1'),
  })

  const tooLarge = await call('POST', versions, siteKey, {
    state: {...state('r3'), padding: 'x'.repeat(30000)},
    baseState: state('r1'),
    label: 'Big',
    author: {name: 'Maya'},
  })
  expect(tooLarge).toMatchObject({status: 413, error: 'too-large'})

  expect((await call('GET', versions, 'bs_site_nope_nope')).status).toBe(401)
})

test('the Worker serves the admin page', async () => {
  const page = await mf.dispatchFetch(BASE.replace(/v1$/, ''))
  expect(page.status).toBe(200)
  expect(page.headers.get('content-security-policy')).toContain(
    "default-src 'none'",
  )
  expect(await page.text()).toContain('admin.js')
})
