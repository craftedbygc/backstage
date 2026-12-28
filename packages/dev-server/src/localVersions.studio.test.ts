/*
 * @jest-environment ./packages/dev-server/devEnv/jsdomWithFetch.js
 *
 * Studio's local versions against the real request handler: save, use, share.
 */
import fs from 'fs'
import os from 'os'
import path from 'path'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {val} from '@unseenco/backstage/dataverse'
import initialiseProjectState from '@unseenco/backstage/projects/initialiseProjectState'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  devServerStatus,
  localVersionsUrl,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import {setWrittenProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {localVersionsProvider} from '@unseenco/backstage/studio/remoteVersions/localVersionsProvider'
import {
  applyVersion,
  notePreviewedVersionListed,
  previewState,
  togglePreview,
} from '@unseenco/backstage/studio/remoteVersions/preview'
import {
  getSavePlace,
  saveVersion,
  setRemoteVersionsOption,
  versionPlaces,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {shareVersion} from '@unseenco/backstage/studio/remoteVersions/shareVersion'
import type {
  PlacedVersion,
  RemoteVersionsProvider,
  SaveVersionInput,
} from '@unseenco/backstage/studio/remoteVersions/types'
import {createDevStateHandler} from './handler'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

const realFetch = globalThis.fetch
let root: string

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-local-versions-'))
})
afterEach(() => {
  globalThis.fetch = realFetch
  localVersionsUrl.set(undefined)
  devServerStatus.set({state: 'disabled'})
  previewState.set(undefined)
  setRemoteVersionsOption(undefined)
  fs.rmSync(root, {recursive: true, force: true})
})

async function setup({configured = true} = {}) {
  const {studio, obj, objPublicAPI} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const project = obj.template.project
  const {projectId} = project.address
  const projects = configured ? {[projectId]: 'state.json'} : {}
  fs.writeFileSync(
    path.join(root, 'backstage.config.json'),
    JSON.stringify({projects}),
  )
  const handler = createDevStateHandler({cwd: root})
  globalThis.fetch = async (input, init) => {
    const request = new Request(input as string, init)
    request.headers.set('host', 'localhost')
    return (await handler(request)) ?? new Response()
  }
  const url = 'http://localhost/__backstage'
  localVersionsUrl.set(url)
  devServerStatus.set({
    state: 'connected',
    url,
    projects: Object.keys(projects),
    revisions: {},
  } as unknown as ReturnType<typeof devServerStatus.get>)

  const setX = (x: number) =>
    studio.transaction(({set}) => set(objPublicAPI.props.position.x, x))
  const place = 'computer' as const
  return {
    studio,
    projectId,
    setX,
    x: () => (objPublicAPI.value.position as {x: number}).x,
    revisions: () =>
      val(studio.atomP.historic.coreByProject[projectId]!.revisionHistory),
    publish(): OnDiskState {
      const file = clone(studio.createContentOfSaveFile(projectId))
      setWrittenProjectState(projectId, clone(file))
      return file
    },
    /** Loads `file` as a page reload would; returns how it went. */
    async reload(file: OnDiskState) {
      await initialiseProjectState(studio, project, file)
      return val(studio.atomP.ephemeral.coreByProject[projectId].loadingState)
        ?.type
    },
    async save(label: string): Promise<PlacedVersion> {
      const saved = await saveVersion({label, place})
      expect(saved).toHaveLength(1)
      return {...saved![0], place}
    },
    async list() {
      const {items} = await localVersionsProvider.list(projectId)
      return items.map((v) => v.label)
    },
  }
}

test('saves, previews and goes back to a version, in one undo step', async () => {
  const t = await setup()
  t.setX(1)
  t.publish()
  t.setX(2)
  const version = await t.save('two')
  t.setX(3)

  await togglePreview(version)
  expect(t.x()).toBe(2)
  await togglePreview(version)
  expect(t.x()).toBe(3)

  await applyVersion(version)
  expect(t.x()).toBe(2)
  t.studio.undo()
  expect(t.x()).toBe(3)
})

test('flags a previewed version that was deleted, until it is restored', async () => {
  const t = await setup()
  t.setX(2)
  const version = await t.save('two')
  await togglePreview(version)
  const listed = async () => {
    const {items} = await localVersionsProvider.list(t.projectId)
    notePreviewedVersionListed(
      'computer',
      t.projectId,
      items.map((v) => v.id),
    )
    return previewState.get()
  }
  await localVersionsProvider.remove(t.projectId, version.id)
  expect(await listed()).toMatchObject({deletedRemotely: true})
  await localVersionsProvider.restore(t.projectId, version.id)
  expect(await listed()).toMatchObject({deletedRemotely: false})
})

test('going back to a version older than the file raises no question on reload', async () => {
  const t = await setup()
  t.setX(1)
  t.publish()
  t.setX(2)
  const version = await t.save('before publishing')
  t.setX(3)
  const file = t.publish()

  await applyVersion(version)
  expect(await t.reload(file)).toBe('loaded')
  expect(t.x()).toBe(2)
})

test('saving often leaves the working state’s revisions alone', async () => {
  const t = await setup()
  t.setX(1)
  const file = t.publish()
  t.setX(2)
  const before = t.revisions()
  for (let i = 0; i < 60; i++) await t.save(`v${i}`)
  expect(t.revisions()).toEqual(before)
  expect(await t.reload(file)).toBe('loaded')
  expect(t.x()).toBe(2)
  expect(await t.list()).toHaveLength(60)
})

test('saves a project that has no state file yet', async () => {
  const t = await setup()
  t.setX(2)
  const version = await t.save('first')
  t.setX(3)
  await applyVersion(version)
  expect(t.x()).toBe(2)
})

test('saves nothing for a project missing from the config', async () => {
  const t = await setup({configured: false})
  t.setX(2)
  expect(await saveVersion({label: 'x', place: 'computer'})).toBeUndefined()
  expect(fs.existsSync(path.join(root, '.backstage'))).toBe(false)
})

describe('with a versions server too', () => {
  function remote(save: RemoteVersionsProvider['save']) {
    const provider = {site: 's', save} as unknown as RemoteVersionsProvider
    setRemoteVersionsOption({mode: 'dev', provider})
    return provider
  }

  test('sharing moves the version to the server', async () => {
    const t = await setup()
    t.setX(2)
    const version = await t.save('mine')
    const uploads: SaveVersionInput[] = []
    remote(async (_projectId, input) => {
      uploads.push(input)
      return {...version, id: 'remote-id'}
    })
    expect(await shareVersion(version, 'Ada')).toBe(true)
    expect(uploads).toHaveLength(1)
    expect(uploads[0]).toMatchObject({label: 'mine', author: {name: 'Ada'}})
    expect(uploads[0].state.revisionHistory[0]).toBe(version.revision)
    expect(await t.list()).toEqual([])
  })

  test('a failed upload keeps the local version', async () => {
    const t = await setup()
    t.setX(2)
    const version = await t.save('mine')
    remote(async () => {
      throw new Error('storage is full')
    })
    expect(await shareVersion(version, 'Ada')).toBe(false)
    expect(await t.list()).toEqual(['mine'])
  })

  test('starts on the server, and a deployed site only has the server', async () => {
    await setup()
    expect(versionPlaces()).toEqual(['computer'])
    expect(getSavePlace()).toBe('computer')
    const provider = remote(jest.fn())
    expect(versionPlaces()).toEqual(['computer', 'remote'])
    expect(getSavePlace()).toBe('remote')
    setRemoteVersionsOption({mode: 'remote', provider})
    expect(versionPlaces()).toEqual(['remote'])
  })
})
