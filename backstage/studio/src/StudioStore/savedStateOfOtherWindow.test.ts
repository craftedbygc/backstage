/*
 * @jest-environment jsdom
 */
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import StudioStore from './StudioStore'

const projectId = 'p' as ProjectId

async function openWindow(canSave = () => true) {
  const store = new StudioStore()
  await store.initialize({
    persistenceKey: 'test',
    usePersistentStorage: true,
    canSave,
  })
  const edit = (fn: Parameters<StudioStore['tempTransaction']>[0]) =>
    store.tempTransaction(fn).commit()
  const project = (revision: string) =>
    edit(({drafts}) => {
      drafts.historic.coreByProject[projectId] = {
        sheetsById: {},
        definitionVersion: '0.4.0',
        revisionHistory: [revision],
      }
    })
  return {store, edit, project, state: () => store.getState()}
}

beforeEach(() => localStorage.clear())

test('a window takes over what another one saved about Studio, not its projects', async () => {
  let editorIsOpen = false
  const page = await openWindow(() => !editorIsOpen)
  page.project('page')
  page.edit(({drafts}) => {
    drafts.historic.autoKey = false
    drafts.ahistoric.dockedMode = true
    drafts.ahistoric.outlineSearchQuery = 'box'
  })
  page.store.save()
  editorIsOpen = true

  const editor = await openWindow()
  expect(editor.state().ahistoric.dockedMode).toBe(true)
  expect(editor.state().historic.autoKey).toBe(false)
  editor.project('editor')
  editor.edit(({drafts}) => {
    drafts.historic.autoKey = true
    drafts.ahistoric.dockedMode = false
    drafts.ahistoric.userSettings = {theme: 'light'}
    delete drafts.ahistoric.outlineSearchQuery
  })
  page.store.save()
  editor.store.save()
  editorIsOpen = false

  page.store.loadSavedStudioState()
  const {historic, ahistoric} = page.state()
  expect(historic.autoKey).toBe(true)
  expect(ahistoric.dockedMode).toBe(false)
  expect(ahistoric.userSettings).toEqual({theme: 'light'})
  expect(ahistoric).not.toHaveProperty('outlineSearchQuery')
  expect(historic.coreByProject[projectId].revisionHistory).toEqual(['page'])
})

test('a window with nothing saved keeps its state', async () => {
  const page = await openWindow()
  page.edit(({drafts}) => {
    drafts.ahistoric.dockedMode = true
  })
  page.store.loadSavedStudioState()
  expect(page.state().ahistoric.dockedMode).toBe(true)
})
