/**
 * Runs the conformance suite against real D1 and R2 semantics, using
 * Miniflare (the local Workers runtime that `wrangler dev` uses).
 */
import fs from 'fs'
import path from 'path'
import {describeVersionsStorage} from './conformance'
import type {D1DatabaseLike, R2BucketLike} from './cloudflare'
import {cloudflareStorage, versionBodyKey} from './cloudflare'

// Required untyped: Miniflare's types pull in `@cloudflare/workers-types`,
// whose `.ts` sources don't compile with this repo's TypeScript and DOM lib.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {Miniflare, convertV4MiniflareOptions} = require('miniflare')

jest.setTimeout(30_000)

const migrationsDir = path.join(__dirname, '../../migrations')

/** The statements of every migration, in order, without comments. */
function migrationStatements(): string[] {
  return fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .flatMap((f) =>
      fs
        .readFileSync(path.join(migrationsDir, f), 'utf8')
        .replace(/--.*$/gm, '')
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean),
    )
}

let mf: any
let bindings: Promise<{db: any; bucket: any}> | undefined

/** One Miniflare for the file, with the migrations applied once. */
function getBindings() {
  if (!bindings) {
    mf = new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script: 'export default {fetch() {return new Response("")}}',
        compatibilityDate: '2026-12-01',
        d1Databases: ['DB'],
        r2Buckets: ['VERSIONS_BUCKET'],
      }),
    )
    bindings = (async () => {
      const db = await mf!.getD1Database('DB')
      for (const sql of migrationStatements()) await db.prepare(sql).run()
      const bucket = await mf!.getR2Bucket('VERSIONS_BUCKET')
      return {db, bucket}
    })()
  }
  return bindings
}

afterAll(async () => {
  await mf?.dispose()
})

async function wipe({db, bucket}: {db: any; bucket: any}) {
  for (const table of ['accounts', 'sites', 'keys', 'versions'])
    await db.prepare(`DELETE FROM ${table}`).run()
  const {objects} = await bucket.list()
  for (const o of objects) await bucket.delete(o.key)
}

describeVersionsStorage('cloudflare (D1 + R2 in Miniflare)', async () => {
  const b = await getBindings()
  return {
    storage: cloudflareStorage({
      db: b.db as D1DatabaseLike,
      bucket: b.bucket as R2BucketLike,
    }),
    cleanup: () => wipe(b),
  }
})

test('cloudflare storage keeps bodies in R2 under the blob layout', async () => {
  const b = await getBindings()
  try {
    const {versions} = cloudflareStorage({db: b.db, bucket: b.bucket})
    const scope = {accountId: 'acme', siteId: 'web', projectId: 'Hero / intro'}
    const state = {
      sheetsById: {},
      revisionHistory: ['r1'],
      definitionVersion: '0.4.0',
    }
    await versions.create(
      scope,
      {
        id: '01JF0000000000000000000099',
        site: 'web',
        projectId: scope.projectId,
        label: 'x',
        author: {name: 'Maya', id: 'u1'},
        createdAt: 't',
        updatedAt: 't',
        source: {env: 'remote', url: 'https://review.example/'},
        revision: 'r1',
        definitionVersion: '0.4.0',
        summary: {changed: 0, sheets: []},
        status: 'open',
      },
      {state, baseState: state},
    )
    const key = versionBodyKey(scope, '01JF0000000000000000000099')
    expect(key).toBe(
      'accounts/acme/sites/web/projects/Hero%20%2F%20intro/versions/01JF0000000000000000000099.json',
    )
    const object = await b.bucket.get(key)
    expect(JSON.parse(await object.text())).toEqual({state, baseState: state})
    expect(
      (await versions.get(scope, '01JF0000000000000000000099'))?.author,
    ).toEqual({name: 'Maya', id: 'u1'})
  } finally {
    await wipe(b)
  }
})
