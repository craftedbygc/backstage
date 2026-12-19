import {createVersionsHandler} from './handler'
import {memoryStorage} from './storage/memory'
import {
  DEFAULT_VERSIONS_ENDPOINT,
  httpVersionsProvider,
} from '@unseenco/backstage/studio/remoteVersions/httpVersionsProvider'
import {RemoteVersionsError} from '@unseenco/backstage/studio/remoteVersions/types'

const ROOT = 'root-key-for-tests'
const ENDPOINT = 'https://versions.example/v1'

const state = (revision: string) => ({
  sheetsById: {Home: {n: revision}},
  revisionHistory: [revision],
  definitionVersion: '0.4.0',
})

// Studio's provider against the real handler, through a fetch that calls it.
describe('httpVersionsProvider ↔ versions server', () => {
  let siteKey: string
  let fetchFn: typeof fetch

  beforeEach(async () => {
    const handler = createVersionsHandler({
      storage: memoryStorage(),
      rootKey: ROOT,
    })
    fetchFn = (input, init) =>
      handler(new Request(String(input), init as RequestInit))
    const post = async (path: string, key: string, body: unknown) =>
      (
        await fetchFn(`${ENDPOINT}${path}`, {
          method: 'POST',
          headers: {authorization: `Bearer ${key}`},
          body: JSON.stringify(body),
        })
      ).json()
    const account = await post('/admin/accounts', ROOT, {id: 'acme'})
    await post('/admin/sites', account.adminKey.key, {id: 'web', name: 'Web'})
    siteKey = (
      await post('/admin/sites/web/keys', account.adminKey.key, {name: 'Maya'})
    ).key.key
  })

  test('without a key, calls fail with no-key and nothing is sent', async () => {
    const fetchSpy = jest.fn(fetchFn)
    const p = httpVersionsProvider({
      endpoint: ENDPOINT,
      site: 'web',
      fetch: fetchSpy,
    })
    expect(p.accessKey?.has()).toBe(false)
    await expect(p.list('home')).rejects.toMatchObject({code: 'no-key'})
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test('checkAccess checks a candidate key without keeping it', async () => {
    const p = httpVersionsProvider({
      endpoint: ENDPOINT,
      site: 'web',
      fetch: fetchFn,
    })
    const access = await p.checkAccess(siteKey)
    expect(access.site).toEqual({id: 'web', name: 'Web'})
    expect(access.key?.name).toBe('Maya')
    expect(p.accessKey?.has()).toBe(false)
    const wrong = p.checkAccess(
      'bs_site_aaaaaaaaaa_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    )
    await expect(wrong).rejects.toBeInstanceOf(RemoteVersionsError)
    await expect(wrong).rejects.toMatchObject({
      code: 'unauthorized',
      status: 401,
    })
  })

  test('save, list, get, update, remove, restore', async () => {
    const p = httpVersionsProvider({
      endpoint: ENDPOINT + '/',
      site: 'web',
      devKey: siteKey,
      fetch: fetchFn,
    })
    const projectId = 'Home / hero'
    const saved = await p.save(projectId, {
      state: state('r1'),
      baseState: state('r0'),
      label: 'First',
      author: {name: 'Maya'},
      summary: {changed: 1, sheets: ['Home']},
    })
    expect(saved).toMatchObject({projectId, label: 'First', status: 'open'})

    expect((await p.list(projectId)).items.map((v) => v.id)).toEqual([saved.id])
    expect((await p.list(projectId, {status: 'merged'})).items).toEqual([])

    const full = await p.get(projectId, saved.id)
    expect(full.state).toEqual(state('r1'))
    expect(full.baseState).toEqual(state('r0'))

    const renamed = await p.update(projectId, saved.id, {
      label: 'Renamed',
      status: 'merged',
    })
    expect(renamed).toMatchObject({label: 'Renamed', status: 'merged'})

    await p.remove(projectId, saved.id)
    await expect(p.get(projectId, saved.id)).rejects.toMatchObject({
      code: 'not-found',
    })
    expect((await p.restore(projectId, saved.id)).id).toBe(saved.id)
    expect((await p.get(projectId, saved.id)).label).toBe('Renamed')
  })

  test('network failures become RemoteVersionsError(network)', async () => {
    const p = httpVersionsProvider({
      endpoint: ENDPOINT,
      site: 'web',
      devKey: siteKey,
      fetch: () => Promise.reject(new Error('offline')),
    })
    await expect(p.list('home')).rejects.toMatchObject({code: 'network'})
  })
})

test('httpVersionsProvider defaults to the hosted endpoint', async () => {
  const fetchSpy = jest.fn(
    async (..._args: unknown[]) =>
      new Response(
        JSON.stringify({ok: true, site: {id: 'web', name: 'Web'}, key: {}}),
      ),
  )
  const p = httpVersionsProvider({
    site: 'web',
    fetch: fetchSpy as unknown as typeof fetch,
  })
  await p.checkAccess('bs_site_abcdefghij_secret')
  expect(DEFAULT_VERSIONS_ENDPOINT).toBe(
    'https://backstage-versions.unseen-studio.workers.dev/v1',
  )
  expect(String(fetchSpy.mock.calls[0][0])).toBe(
    `${DEFAULT_VERSIONS_ENDPOINT}/sites/web`,
  )
})
