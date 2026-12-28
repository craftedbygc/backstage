import fs from 'fs'
import os from 'os'
import path from 'path'
import * as shared from '@unseenco/backstage-shared/versionsProtocol'
import {createDevStateHandler} from './handler'
import type {DevStateHandler} from './handler'
import {
  VERSION_ID,
  VERSION_RESTORE_DAYS,
  newVersionId,
  versionsDirFor,
} from './versionFiles'
import {VERSION_STATUSES, VERSION_TEXT_LIMITS} from './versionRoutes'

const DAY_MS = 24 * 60 * 60 * 1000

const state = (revision: string) => ({
  sheetsById: {Main: {staticOverrides: {byObject: {}}}},
  revisionHistory: [revision],
  definitionVersion: '0.4.0',
})

const input = (extra: Record<string, unknown> = {}) => ({
  state: state('r2'),
  baseState: state('r1'),
  label: 'First idea',
  author: {name: 'Sam'},
  ...extra,
})

let root: string
let clock: number
let handle: DevStateHandler

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-versions-'))
  fs.writeFileSync(
    path.join(root, 'backstage.config.json'),
    JSON.stringify({
      projects: {home: 'home.json', 'a b': 'ab.json', 'a?b': 'ab2.json'},
    }),
  )
  clock = Date.parse('2026-01-01T00:00:00.000Z')
  handle = createDevStateHandler({cwd: root, now: () => new Date(clock)})
})

afterEach(() => {
  fs.rmSync(root, {recursive: true, force: true})
  jest.restoreAllMocks()
})

const call = async (
  method: string,
  route: string,
  body?: unknown,
  headers: Record<string, string> = {},
) => {
  const res = await handle(
    new Request(`http://localhost:5173/__backstage${route}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        host: 'localhost:5173',
        origin: 'http://localhost:5173',
        'x-backstage-dev': '1',
        ...headers,
      },
    }),
  )
  const text = await res.text()
  return {
    status: res.status,
    headers: res.headers,
    body: text ? JSON.parse(text) : undefined,
  }
}

const save = async (extra?: Record<string, unknown>, project = 'home') => {
  const res = await call('POST', `/versions/${project}`, input(extra))
  expect(res.status).toBe(201)
  return res.body.version
}

const labels = async (project = 'home') =>
  (await call('GET', `/versions/${project}`)).body.items.map(
    (v: {label: string}) => v.label,
  )

const fileOf = (id: string, suffix = '.json') =>
  path.join(versionsDirFor(root, 'home'), id + suffix)

test('the constants match the versions protocol', () => {
  expect(VERSION_RESTORE_DAYS).toBe(shared.VERSION_RESTORE_DAYS)
  expect(VERSION_STATUSES).toEqual(shared.VERSION_STATUSES)
  expect(shared.VERSIONS_LIMITS).toMatchObject(VERSION_TEXT_LIMITS)
})

test('ids sort by creation, within a millisecond too', () => {
  const ids = [5, 5, 5, 4, 6].map((ms) => newVersionId(ms + 2e12))
  expect(ids.every((id) => VERSION_ID.test(id))).toBe(true)
  expect([...ids].sort()).toEqual(ids)
  expect(new Set(ids).size).toBe(ids.length)
})

test('save, list, read, change, delete and restore a version', async () => {
  expect((await call('GET', '/versions/home')).body).toEqual({
    ok: true,
    items: [],
  })

  const saved = await save({note: ' Bigger title '})
  expect(saved).toEqual({
    id: expect.stringMatching(VERSION_ID),
    site: '',
    projectId: 'home',
    label: 'First idea',
    note: 'Bigger title',
    author: {name: 'Sam'},
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    source: {env: 'dev'},
    revision: 'r2',
    baseRevision: 'r1',
    definitionVersion: '0.4.0',
    summary: {changed: 0, sheets: ['Main']},
    status: 'open',
  })
  expect(
    fs.readFileSync(path.join(root, '.backstage/.gitignore'), 'utf8'),
  ).toMatch(/^\*$/m)

  const route = `/versions/home/${saved.id}`
  expect((await call('GET', route)).body.version).toEqual({
    ...saved,
    state: state('r2'),
    baseState: state('r1'),
  })

  clock += 1000
  const patched = await call('PATCH', route, {
    label: 'Second name',
    note: null,
    status: 'merged',
  })
  expect(patched.body.version).toMatchObject({
    label: 'Second name',
    status: 'merged',
    updatedAt: '2026-01-01T00:00:01.000Z',
  })
  expect(patched.body.version).not.toHaveProperty('note')

  expect((await call('DELETE', route)).body).toEqual({ok: true})
  expect(await labels()).toEqual([])
  expect((await call('GET', route)).status).toBe(404)
  expect((await call('PATCH', route, {label: 'x'})).status).toBe(404)
  expect((await call('DELETE', route)).status).toBe(404)

  const restored = await call('POST', `${route}/restore`)
  expect(restored.status).toBe(200)
  expect(restored.body.version).not.toHaveProperty('deletedAt')
  expect(await labels()).toEqual(['Second name'])
})

test('lists newest first', async () => {
  await save({label: 'one'})
  await save({label: 'two'})
  clock += 1000
  await save({label: 'three'})
  expect(await labels()).toEqual(['three', 'two', 'one'])
})

test('keeps projects whose ids sanitise alike apart', async () => {
  await save({label: 'spaced'}, 'a%20b')
  await save({label: 'asked'}, 'a%3Fb')
  expect(await labels('a%20b')).toEqual(['spaced'])
  expect(await labels('a%3Fb')).toEqual(['asked'])
})

test('accepts a base state with no history', async () => {
  const saved = await save({
    baseState: {...state('x'), revisionHistory: []},
  })
  expect(saved).not.toHaveProperty('baseRevision')
})

test('refuses bad input', async () => {
  const post = (extra: Record<string, unknown>) =>
    call('POST', '/versions/home', input(extra))
  const invalid = await post({state: {sheetsById: {}}})
  expect(invalid.status).toBe(400)
  expect(invalid.body.message).toMatch(/`state` is not a valid/)
  expect((await post({baseState: {}})).status).toBe(400)
  expect((await post({label: 'x'.repeat(121)})).status).toBe(400)
  expect((await post({label: '  '})).status).toBe(400)
  expect((await post({note: 'x'.repeat(2001)})).status).toBe(400)
  expect((await post({author: {name: 'x'.repeat(81)}})).status).toBe(400)
  expect((await post({source: {env: 'other'}})).status).toBe(400)
  expect(await labels()).toEqual([])

  const {id} = await save()
  const patch = await call('PATCH', `/versions/home/${id}`, {status: 'gone'})
  expect(patch.status).toBe(400)
})

test('limits the body like PUT /state', async () => {
  handle = createDevStateHandler({cwd: root, maxBodyBytes: 10})
  const res = await call('POST', '/versions/home', input())
  expect(res.status).toBe(413)
  expect(res.body.error).toBe('too-large')
})

test('refuses bad ids, routes, projects and callers', async () => {
  for (const id of ['abc', '..%2F..%2Fbackstage.config', '0'.repeat(27)]) {
    expect((await call('GET', `/versions/home/${id}`)).status).toBe(404)
    expect((await call('DELETE', `/versions/home/${id}`)).status).toBe(404)
  }
  expect((await call('GET', '/versions/home/%2e%2e')).status).toBe(404)
  expect((await call('GET', '/state/home/extra')).status).toBe(404)
  expect((await call('PUT', '/versions/home', {})).status).toBe(405)
  expect((await call('GET', '/versions/nope')).body.error).toBe(
    'unknown-project',
  )
  const foreign = await call('GET', '/versions/home', undefined, {
    origin: 'https://evil.example',
  })
  expect(foreign.status).toBe(403)
  const bare = await call('GET', '/versions/home', undefined, {
    'x-backstage-dev': '',
  })
  expect(bare.status).toBe(400)
})

test('allows PATCH and DELETE from a browser, and reports versions', async () => {
  const preflight = await call('OPTIONS', '/versions/home/x', undefined, {
    'access-control-request-method': 'PATCH',
  })
  expect(preflight.status).toBe(204)
  const methods = preflight.headers.get('access-control-allow-methods')
  expect(methods).toContain('PATCH')
  expect(methods).toContain('DELETE')
  expect((await call('GET', '/health')).body.versions).toBe(true)
})

test('after 30 days a deleted version is gone at the next save', async () => {
  const old = await save({label: 'old'})
  const recent = await save({label: 'recent'})
  await call('DELETE', `/versions/home/${old.id}`)
  clock += 20 * DAY_MS
  await call('DELETE', `/versions/home/${recent.id}`)
  clock += 11 * DAY_MS

  const late = await call('POST', `/versions/home/${old.id}/restore`)
  expect(late.status).toBe(404)
  expect(fs.existsSync(fileOf(old.id))).toBe(true)

  await save({label: 'new'})
  expect(fs.existsSync(fileOf(old.id))).toBe(false)
  expect(fs.existsSync(fileOf(old.id, '.body.json'))).toBe(false)
  const back = await call('POST', `/versions/home/${recent.id}/restore`)
  expect(back.status).toBe(200)
})

test('skips damaged files, warning once', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const broken = await save({label: 'broken'})
  const partial = await save({label: 'partial'})
  await save({label: 'fine'})
  fs.writeFileSync(fileOf(broken.id), '{"id":')
  fs.writeFileSync(fileOf(partial.id), JSON.stringify({id: partial.id}))

  expect(await labels()).toEqual(['fine'])
  expect(await labels()).toEqual(['fine'])
  expect(warn).toHaveBeenCalledTimes(2)
  expect((await call('GET', `/versions/home/${broken.id}`)).status).toBe(404)
})

test('a missing body file is a not-found', async () => {
  const {id} = await save()
  fs.rmSync(fileOf(id, '.body.json'))
  const res = await call('GET', `/versions/home/${id}`)
  expect(res.status).toBe(404)
  expect(res.body.error).toBe('not-found')
})
