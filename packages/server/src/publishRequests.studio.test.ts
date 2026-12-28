/*
 * @jest-environment ./packages/dev-server/devEnv/jsdomWithFetch.js
 *
 * Asking for a version to be published: Studio's side against the real
 * handler, as a reviewer on the site and as a developer.
 */
import {webcrypto} from 'crypto'
import {TextDecoder, TextEncoder} from 'util'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {devServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import {publishToProject} from '@unseenco/backstage/studio/devServer/publish'
import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {setWrittenProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {httpVersionsProvider} from '@unseenco/backstage/studio/remoteVersions/httpVersionsProvider'
import {
  applyMergeSession,
  openMerge,
} from '@unseenco/backstage/studio/remoteVersions/mergeSession'
import {applyVersion} from '@unseenco/backstage/studio/remoteVersions/preview'
import {
  CHECK_MS,
  requestPublish,
  startPublishRequestChecks,
  withdrawRequest,
} from '@unseenco/backstage/studio/remoteVersions/publishRequests'
import {
  accessKeyRequest,
  saveVersion,
  setAuthorName,
  setRemoteVersionsOption,
  setVersionStatus,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {RemoteVersionsError} from '@unseenco/backstage/studio/remoteVersions/types'
import type {PlacedVersion} from '@unseenco/backstage/studio/remoteVersions/types'
import {STUDIO_SESSION_PREFIX} from '@unseenco/backstage-shared/studioAuthProtocol'
import {createVersionsHandler} from './handler'
import {memoryStorage} from './storage/memory'

const ENDPOINT = 'https://versions.example/v1'
const ROOT = 'root-key-for-tests'
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const settle = () => new Promise((resolve) => setTimeout(resolve, 60))

Object.assign(globalThis, {TextDecoder, TextEncoder})
Object.defineProperty(globalThis, 'crypto', {value: webcrypto})

const realFetch = globalThis.fetch
let stop: (() => void) | undefined
let everyMinute: () => void

beforeEach(() => {
  localStorage.clear()
  jest.spyOn(globalThis, 'setInterval').mockImplementation(((
    fn: () => void,
    ms: number,
  ) => {
    if (ms === CHECK_MS) everyMinute = fn
    return 0
  }) as never)
})
afterEach(() => {
  stop?.()
  stop = undefined
  jest.restoreAllMocks()
  globalThis.fetch = realFetch
  setRemoteVersionsOption(undefined)
  devServerStatus.set({state: 'disabled'})
  notificationsStore.clear()
})

const titles = () => notificationsStore.getSnapshot().map((n) => n.title)
const act = (label: string) => {
  const n = notificationsStore
    .getSnapshot()
    .find((x) => x.actions.some((a) => a.label === label))!
  return notificationsStore.runAction(
    n.id,
    n.actions.findIndex((a) => a.label === label),
  )
}

async function setup() {
  const {studio, obj, objPublicAPI} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const {projectId} = obj.template.project.address
  const handler = createVersionsHandler({
    storage: memoryStorage(),
    rootKey: ROOT,
  })
  const calls: string[] = []
  const server = (async (input: string, init?: RequestInit) => {
    calls.push(`${init?.method} ${input.slice(ENDPOINT.length)}`)
    return handler(new Request(input, init))
  }) as typeof fetch
  const post = async (url: string, key: string, body: unknown) =>
    (
      await handler(
        new Request(`${ENDPOINT}${url}`, {
          method: 'POST',
          headers: {authorization: `Bearer ${key}`},
          body: JSON.stringify(body),
        }),
      )
    ).json()
  const admin = (await post('/admin/accounts', ROOT, {id: 'acme'})).adminKey.key
  await post('/admin/sites', admin, {id: 'web', name: 'Web'})
  const devKey = (await post('/admin/sites/web/keys', admin, {name: 'All'})).key
    .key as string

  // The dev server: takes whatever is written.
  let file = clone(studio.createContentOfSaveFile(projectId))
  setWrittenProjectState(projectId, clone(file))
  globalThis.fetch = (async (_url: string, init: RequestInit = {}) => {
    if (init.method === 'PUT') file = JSON.parse(init.body as string)
    return {
      ok: true,
      json: async () =>
        init.method === 'PUT' ? {ok: true, path: 's.json'} : clone(file),
    }
  }) as unknown as typeof fetch
  devServerStatus.set({
    state: 'connected',
    url: 'http://test',
    projects: [projectId],
    revisions: {},
  } as unknown as ReturnType<typeof devServerStatus.get>)

  const provider = httpVersionsProvider({
    endpoint: ENDPOINT,
    site: 'web',
    devKey,
    fetch: server,
  })
  const list = async (): Promise<PlacedVersion[]> =>
    (await provider.list(projectId)).items.map((v) => ({...v, place: 'remote'}))
  return {
    projectId,
    calls,
    provider,
    list,
    setX: (x: number) =>
      studio.transaction(({set}) => set(objPublicAPI.props.position.x, x)),
    /** Opens the page as someone, in a browser of their own unless told. */
    async open(mode: 'dev' | 'remote', name: string, sameBrowser = false) {
      stop?.()
      notificationsStore.clear()
      if (!sameBrowser) localStorage.clear()
      setAuthorName(name)
      setRemoteVersionsOption({mode, provider})
      stop = startPublishRequestChecks()
      await settle()
    },
    async save(label: string) {
      const saved = await saveVersion({label, authorName: 'Charlie'})
      // Projects of earlier tests are still on the page.
      const own = saved!.find((v) => v.projectId === projectId)!
      return {...own, place: 'remote'} as PlacedVersion
    },
    /** The site is deployed with this state. */
    deploy: (state: OnDiskState) => setWrittenProjectState(projectId, state),
    file: () => clone(file),
  }
}

test('checks on load and every minute, not while hidden or without a key', async () => {
  const t = await setup()
  await t.open('remote', 'Charlie')
  const REQUESTS = 'GET /sites/web/requests'
  expect(t.calls).toEqual([REQUESTS])
  everyMinute()
  await settle()
  expect(t.calls).toEqual([REQUESTS, REQUESTS])

  jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  everyMinute()
  await settle()
  expect(t.calls).toHaveLength(2)
  stop?.()
  jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')

  t.provider.accessKey!.set(undefined)
  await t.open('dev', 'Sam')
  expect(t.calls).toHaveLength(2)
  expect(accessKeyRequest.get()).toBeUndefined()
})

test('a developer hears once, and when someone else answers', async () => {
  const t = await setup()
  await t.open('remote', 'Charlie')
  t.setX(2)
  const version = await t.save('rave')
  expect(await requestPublish(version, {note: 'For Monday'})).toBe(true)

  await t.open('dev', 'Sam')
  expect(titles()).toEqual(['Charlie asks to publish “rave”'])
  expect(notificationsStore.getSnapshot()[0]).toMatchObject({
    message: '“For Monday”',
    plainText: true,
    quiet: false,
  })
  everyMinute()
  await settle()
  expect(titles()).toHaveLength(1)

  // After a reload it waits behind the bell.
  await t.open('dev', 'Sam', true)
  expect(notificationsStore.getSnapshot()).toMatchObject([{quiet: true}])

  await t.provider.update(t.projectId, version.id, {
    status: 'merged',
    by: {name: 'Maya'},
  })
  everyMinute()
  await settle()
  expect(titles()).toEqual(['Maya merged “rave”'])
  expect(notificationsStore.getSnapshot()[0].quiet).toBe(true)
})

test('closing hides it here; dismissing the request answers it for everyone', async () => {
  const t = await setup()
  await t.open('remote', 'Charlie')
  t.setX(2)
  const version = await t.save('rave')
  expect(await requestPublish(version, {})).toBe(true)

  await t.open('dev', 'Sam')
  notificationsStore.dismiss(notificationsStore.getSnapshot()[0].id)
  await t.open('dev', 'Sam', true)
  // open() closes what's left, which is nothing: it stays hidden.
  expect(titles()).toEqual([])
  expect((await t.list())[0].status).toBe('open')

  await t.open('dev', 'Maya')
  await act('Dismiss request')
  await settle()
  expect((await t.list())[0]).toMatchObject({
    status: 'dismissed',
    resolution: {by: {name: 'Maya'}},
  })
  everyMinute()
  await settle()
  expect(titles()).toEqual([])

  // Too late for Sam, whose page is a minute behind.
  await t.provider.update(t.projectId, version.id, {status: 'merged'})
  expect(await setVersionStatus(version, 'dismissed', 'open')).toBe(false)
  expect((await t.list())[0].status).toBe('merged')
})

test('withdrawing takes the notification away without a word', async () => {
  const t = await setup()
  await t.open('remote', 'Charlie')
  t.setX(2)
  const version = await t.save('rave')
  expect(await requestPublish(version, {})).toBe(true)
  await t.open('dev', 'Sam')
  expect(titles()).toHaveLength(1)
  expect(await withdrawRequest(version)).toBe(true)
  everyMinute()
  await settle()
  expect(titles()).toEqual([])
})

test('publishing after editing from the version marks it merged, once', async () => {
  const t = await setup()
  await t.open('remote', 'Charlie')
  t.setX(2)
  const version = await t.save('rave')
  expect(await requestPublish(version, {})).toBe(true)
  t.setX(9)

  await t.open('dev', 'Sam')
  await applyVersion(version)
  // The versions server is down just then: tried again on the next check.
  const update = jest
    .spyOn(t.provider, 'update')
    .mockRejectedValueOnce(new Error('offline'))
  expect(await publishToProject([t.projectId])).toBe('saved')
  await settle()
  expect((await t.list())[0].status).toBe('open')
  everyMinute()
  await settle()
  expect(update).toHaveBeenCalledTimes(2)
  expect((await t.list())[0]).toMatchObject({
    status: 'merged',
    resolution: {by: {name: 'Sam'}},
  })
  expect(titles()).toContain('Marked “rave” as merged')

  await act('Reopen')
  t.setX(10)
  expect(await publishToProject([t.projectId])).toBe('saved')
  await settle()
  expect((await t.list())[0].status).toBe('open')
})

/** Sam has the page open, then Charlie asks, then Sam publishes. */
async function askedWhileOpen() {
  const t = await setup()
  await t.open('remote', 'Charlie')
  t.setX(2)
  const version = await t.save('rave')
  t.setX(9)
  await t.open('dev', 'Sam')
  await applyVersion(version)
  await t.provider.requests!.create(t.projectId, version.id, {
    by: {name: 'Charlie'},
  })
  return {...t, version}
}

test.each(['fails', 'is overtaken'])(
  'publishing marks it merged when the check after it %s',
  async (what) => {
    const t = await askedWhileOpen()
    let release!: () => void
    const list = jest.spyOn(t.provider.requests!, 'list')
    if (what === 'fails') list.mockRejectedValueOnce(new Error('offline'))
    else
      list.mockReturnValueOnce(
        new Promise((resolve) => (release = () => resolve([]))),
      )
    expect(await publishToProject([t.projectId])).toBe('saved')
    everyMinute()
    release?.()
    await settle()
    expect((await t.list())[0].status).toBe('merged')
  },
)

test('checks while it is being marked do not mark it again', async () => {
  const t = await askedWhileOpen()
  let release!: () => void
  const update = t.provider.update
  const held = jest
    .spyOn(t.provider, 'update')
    .mockImplementation(async (...args) => {
      await new Promise<void>((resolve) => (release = resolve))
      return update(...args)
    })
  await publishToProject([t.projectId])
  await settle()
  everyMinute()
  await settle()
  expect(held).toHaveBeenCalledTimes(1)
  release()
  await settle()
  expect(held).toHaveBeenCalledTimes(1)
  expect(titles().filter((x) => x.startsWith('Marked'))).toHaveLength(1)
})

test('the merge dialog marks its own version', async () => {
  const t = await setup()
  await t.open('remote', 'Charlie')
  t.setX(2)
  const version = await t.save('rave')
  await requestPublish(version, {})
  await t.open('dev', 'Sam')
  await openMerge(version)
  await applyMergeSession({save: true})
  await settle()
  expect((await t.list())[0].status).toBe('merged')
  expect(titles()).toEqual(['Merged “rave”'])
})

describe('a sign-in the server no longer accepts', () => {
  const REQUESTS = 'GET /sites/web/requests'
  async function signedIn() {
    localStorage.setItem(
      `backstage.remoteVersions.session:${ENDPOINT}#web`,
      JSON.stringify({
        session: `${STUDIO_SESSION_PREFIX}ended`,
        expiresAt: '2999-01-01T00:00:00.000Z',
        person: {id: 'p1', name: 'Charlie', email: 'c@example.com'},
      }),
    )
    const t = await setup()
    expect(t.provider.signIn!.session()).toBeDefined()
    return t
  }

  test('goes on with the key', async () => {
    const t = await signedIn()
    await t.open('dev', 'Sam')
    expect(t.provider.signIn!.session()).toBeUndefined()
    expect(t.calls).toEqual([REQUESTS, REQUESTS])
    expect(titles()).toEqual(['You were signed out'])
    everyMinute()
    await settle()
    expect(t.calls).toHaveLength(3)
    expect(titles()).toHaveLength(1)
    expect(t.provider.accessKey!.has()).toBe(true)
  })

  test('stops checking without one, and asks for nothing', async () => {
    const t = await signedIn()
    t.provider.accessKey!.set(undefined)
    await t.open('remote', 'Charlie')
    everyMinute()
    await settle()
    expect(t.calls).toEqual([REQUESTS])
    expect(titles()).toEqual(['You were signed out'])
    expect(accessKeyRequest.get()).toBeUndefined()
  })
})

test('a provider of your own that refuses is asked once a minute, no more', async () => {
  const t = await setup()
  const list = jest
    .fn()
    .mockRejectedValue(new RemoteVersionsError('unauthorized', 'No.', 401))
  setRemoteVersionsOption({
    mode: 'dev',
    provider: {
      ...t.provider,
      signIn: undefined,
      accessKey: undefined,
      requests: {...t.provider.requests!, list},
    },
  })
  stop = startPublishRequestChecks()
  await settle()
  expect(list).toHaveBeenCalledTimes(1)
})

test('tells whoever asked once it is live, not when it is merged', async () => {
  const t = await setup()
  await t.open('remote', 'Charlie')
  const before = t.file()
  t.setX(2)
  const version = await t.save('rave')
  expect(await requestPublish(version, {})).toBe(true)

  await t.open('dev', 'Sam')
  await applyVersion(version)
  await publishToProject([t.projectId])
  await settle()
  const after = t.file()
  expect((await t.list())[0].status).toBe('merged')

  t.deploy(before)
  await t.open('remote', 'Charlie')
  expect(titles()).toEqual([])

  t.deploy(after)
  await t.open('remote', 'Somebody else')
  expect(titles()).toEqual([])
  await t.open('remote', 'Charlie')
  expect(titles()).toEqual(['“rave” is live'])
  await t.open('remote', 'Charlie', true)
  expect(titles()).toEqual([])
})
