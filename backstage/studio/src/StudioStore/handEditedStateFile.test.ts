/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {val} from '@unseenco/backstage/dataverse'
import initialiseProjectState from '@unseenco/backstage/projects/initialiseProjectState'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

/** A project saved once by Studio, and what a page reload does with a file. */
async function setup() {
  const {studio, obj, objPublicAPI} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const project = obj.template.project
  const projectId = project.address.projectId as ProjectId
  const setX = (x: number) =>
    studio.transaction(({set}) => set(objPublicAPI.props.position.x, x))
  const live = () => studio.atomP.historic.coreByProject[projectId]

  setX(1)
  const saved = clone(studio.createContentOfSaveFile(projectId))

  return {
    saved,
    setX,
    x: () => (objPublicAPI.value.position as {x: number}).x,
    revisions: () => val(live().revisionHistory),
    save: () => clone(studio.createContentOfSaveFile(projectId)),
    /** Loads `file` as a page reload would; returns how it went. */
    reload: async (file: OnDiskState) => {
      await initialiseProjectState(studio, project, file)
      return val(studio.atomP.ephemeral.coreByProject[projectId].loadingState)
        ?.type
    },
  }
}

/** `file` with `y` set by hand, so its revisions stay as they are. */
function editByHand(file: OnDiskState, y: number): OnDiskState {
  const edited: any = clone(file)
  edited.sheetsById.Sheet.staticOverrides.byObject.obj.position.y = y
  return edited
}

const yOf = (file: any) =>
  file.sheetsById.Sheet.staticOverrides.byObject.obj.position.y

test('undo never takes a project back to before it loaded', async () => {
  const {studio, obj} = await setupTestSheet({staticOverrides: {byObject: {}}})
  const {projectId} = obj.template.project.address
  for (let i = 0; i < 10; i++) studio.undo()
  expect(val(studio.atomP.historic.coreByProject[projectId])).toBeDefined()
})

describe('a state file edited or merged by hand, without a new revision', () => {
  test("asks which state to keep when the browser has changes that aren't in the file", async () => {
    const t = await setup()
    t.setX(2)
    expect(await t.reload(editByHand(t.saved, 7))).toBe(
      'browserStateIsNotBasedOnDiskState',
    )
  })

  test('asks after a merge that kept our revision on top', async () => {
    const t = await setup()
    const merged = editByHand(t.saved, 7)
    merged.revisionHistory.splice(1, 0, 'theirs')
    t.setX(2)
    expect(await t.reload(merged)).toBe('browserStateIsNotBasedOnDiskState')
  })

  test('uses the file when the browser has nothing unsaved', async () => {
    const t = await setup()
    expect(await t.reload(editByHand(t.saved, 7))).toBe('loaded')
    expect(yOf(t.save())).toBe(7)
  })

  test("doesn't ask when the file is what Studio saved", async () => {
    const t = await setup()
    t.setX(2)
    expect(await t.reload(t.saved)).toBe('loaded')
    expect(t.x()).toBe(2)

    // Key order and an older file Studio also saved don't matter either.
    const {sheetsById, ...rest} = t.saved
    t.save()
    expect(await t.reload({...rest, sheetsById})).toBe('loaded')
    expect(t.x()).toBe(2)
  })

  test('trusts a revision it has no record of, as before, then notices the next edit', async () => {
    const t = await setup()
    const {default: getStudio} =
      await import('@unseenco/backstage/studio/getStudio')
    getStudio()!.transaction(({drafts}) => {
      for (const p of Object.values(drafts.ahistoric.coreByProject)) {
        delete p!.contentHashByRevision
      }
    })
    t.setX(2)
    expect(await t.reload(editByHand(t.saved, 7))).toBe('loaded')
    expect(t.x()).toBe(2)
    expect(await t.reload(editByHand(t.saved, 8))).toBe(
      'browserStateIsNotBasedOnDiskState',
    )
  })
})
