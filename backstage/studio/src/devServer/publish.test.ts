/*
 * @jest-environment jsdom
 */
import {
  setupTestProject,
  setupTestSheet,
} from '@unseenco/backstage-shared/testUtils'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {setWrittenProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {
  publishConflicts,
  publishToProject,
  resolvePublishConflicts,
} from './publish'
import {devServerStatus} from './devServerClient'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

describe('publishing over a file that was edited by hand', () => {
  const realFetch = globalThis.fetch
  const write = jest.fn()
  beforeEach(() => write.mockReset())
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  async function setup() {
    const {studio, obj, objPublicAPI} = await setupTestSheet({
      staticOverrides: {byObject: {}},
    })
    const projectId = obj.template.project.address.projectId as ProjectId
    let file: OnDiskState = clone(studio.createContentOfSaveFile(projectId))
    setWrittenProjectState(projectId, clone(file))

    devServerStatus.set({
      state: 'connected',
      url: 'http://test',
      projects: [projectId],
      revisions: {},
    } as unknown as ReturnType<typeof devServerStatus.get>)
    // A dev server with one file, which only checks the revision.
    globalThis.fetch = (async (_url: string, init: RequestInit = {}) => {
      if (init.method === 'PUT') {
        file = JSON.parse(init.body as string)
        write()
        return {ok: true, json: async () => ({ok: true, path: 'home.json'})}
      }
      return {ok: true, json: async () => clone(file)}
    }) as unknown as typeof fetch

    studio.transaction(({set}) => set(objPublicAPI.props.position.x, 5))
    return {
      projectId,
      editFile: () => {
        ;(file.sheetsById as any).Other = {staticOverrides: {byObject: {}}}
      },
    }
  }

  test('asks before overwriting it, then overwrites on request', async () => {
    const {projectId, editFile} = await setup()
    editFile()
    expect(await publishToProject([projectId])).toBe('incomplete')
    expect(write).not.toHaveBeenCalled()
    expect(publishConflicts.get().map((c) => c.projectId)).toEqual([projectId])

    await resolvePublishConflicts(true)
    expect(write).toHaveBeenCalledTimes(1)
  })

  test('saves straight away when the file is unchanged', async () => {
    const {projectId} = await setup()
    expect(await publishToProject([projectId])).toBe('saved')
    expect(write).toHaveBeenCalledTimes(1)
  })
})

describe('publishing a project that has no saved state', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
    publishConflicts.set([])
  })

  async function setup(existingFile?: OnDiskState) {
    const {studio, project, projectPublic} = await setupTestProject()
    const object = projectPublic.sheet('Scene').object('Box', {x: 0})
    const projectId = project.address.projectId as ProjectId
    let file = existingFile
    const write = jest.fn()

    devServerStatus.set({
      state: 'connected',
      url: 'http://test',
      projects: [projectId],
      revisions: {},
    } as unknown as ReturnType<typeof devServerStatus.get>)
    // The dev server's rule: an expected revision only guards an existing file.
    globalThis.fetch = (async (_url: string, init: RequestInit = {}) => {
      if (init.method !== 'PUT') {
        return {ok: !!file, json: async () => clone(file)}
      }
      const expected = new Headers(init.headers).get(
        'x-backstage-expect-revision',
      )
      if (expected !== null && file && file.revisionHistory[0] !== expected) {
        return {
          ok: false,
          json: async () => ({ok: false, error: 'changed-on-disk'}),
        }
      }
      file = JSON.parse(init.body as string)
      write(projectId)
      return {ok: true, json: async () => ({ok: true, path: 'box.json'})}
    }) as unknown as typeof fetch

    return {
      projectId,
      write,
      getFile: () => file,
      edit: (x: number) =>
        studio.transaction(({set}) => set(object.props.x, x)),
    }
  }

  const otherState: OnDiskState = {
    sheetsById: {},
    definitionVersion: '0.4.0',
    revisionHistory: ['from-git'],
  }

  test('writes nothing when there are no edits', async () => {
    const {write} = await setup()
    await publishToProject()
    expect(write).not.toHaveBeenCalled()
  })

  test('writes the first state file from the toolbar', async () => {
    const {write, edit, getFile} = await setup()
    edit(5)
    await publishToProject()
    expect(write).toHaveBeenCalledTimes(1)
    expect(getFile()!.sheetsById).toHaveProperty('Scene')
    expect(publishConflicts.get()).toEqual([])

    // The written file is now the saved state, so later edits publish over it.
    edit(6)
    await publishToProject()
    expect(write).toHaveBeenCalledTimes(2)
    expect(publishConflicts.get()).toEqual([])
  })

  test("asks before replacing a file the page didn't load", async () => {
    const {projectId, write, edit} = await setup(clone(otherState))
    edit(5)
    expect(await publishToProject([projectId])).toBe('incomplete')
    expect(write).not.toHaveBeenCalled()
    expect(publishConflicts.get()).toMatchObject([
      {projectId, neverLoaded: true},
    ])

    await resolvePublishConflicts(true)
    expect(write).toHaveBeenCalledTimes(1)
  })
})
