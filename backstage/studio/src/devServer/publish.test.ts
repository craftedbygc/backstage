/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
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
