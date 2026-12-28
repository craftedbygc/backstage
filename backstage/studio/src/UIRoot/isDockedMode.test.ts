/*
 * @jest-environment jsdom
 */
import '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {setPreviewDevice} from '@unseenco/backstage/studio/devicePreview/previewDevices'
import getStudio from '@unseenco/backstage/studio/getStudio'
import StudioStore from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {isDockedMode} from './isDockedMode'

const choose = (docked: boolean) =>
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setDockedMode(docked)
  })

beforeAll(() => studio.initialize({usePersistentStorage: false}))
beforeEach(() => localStorage.clear())

async function openWindow() {
  const store = new StudioStore()
  await store.initialize({
    persistenceKey: 'layout-test',
    usePersistentStorage: true,
    canSave: () => true,
  })
  return {
    store,
    docked: () => isDockedMode(store.getState().ahistoric.dockedMode),
    choose: (docked: boolean) => {
      store
        .tempTransaction(({stateEditors}) => {
          stateEditors.studio.ahistoric.setDockedMode(docked)
        })
        .commit()
      store.save()
    },
  }
}

it('is docked until a layout is chosen', () => {
  expect(studio.ui.isDocked).toBe(true)
  choose(false)
  expect(studio.ui.isDocked).toBe(false)
  choose(true)
  expect(studio.ui.isDocked).toBe(true)
})

it('keeps a saved choice over the default, until Studio state is reset', async () => {
  const first = await openWindow()
  expect(first.docked()).toBe(true)
  first.choose(false)

  const reloaded = await openWindow()
  expect(reloaded.docked()).toBe(false)

  reloaded.store.clearStudioPersistentStorage('layout-test')
  expect(reloaded.docked()).toBe(true)
})

it('docks a floating Studio for a device preview, and leaves the default alone', () => {
  const dockedMode = () => getStudio()['_store'].getState().ahistoric.dockedMode

  getStudio().transaction(({drafts}) => {
    delete drafts.ahistoric.dockedMode
  })
  setPreviewDevice('Phone')
  expect(dockedMode()).toBeUndefined()

  choose(false)
  setPreviewDevice('Phone')
  expect(studio.ui.isDocked).toBe(true)
})
