/*
 * @jest-environment jsdom
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {getProject, types as t} from '@unseenco/backstage/coreExports'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {val} from '@unseenco/backstage/dataverse'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {useVal} from '@unseenco/backstage/react'
import {createCommonProps} from '@unseenco/backstage/studio/propEditors/commonProps/createCommonProps'
import {findCommonProps} from '@unseenco/backstage/studio/propEditors/commonProps/findCommonProps'
import {definePropEditor} from '@unseenco/backstage/studio/propEditors/custom/propEditorDefinition'
import {useSimplePropEditor} from '@unseenco/backstage/studio/propEditors/simpleEditors/useSimplePropEditor'
import {ProvideStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'

const settle = (change?: () => void) =>
  act(async () => {
    change?.()
    getCoreTicker().tick()
    await new Promise((resolve) => setTimeout(resolve, 5))
    getCoreTicker().tick()
  })

const image = (id: string) => ({type: 'image', id})

const stateWith = (values: Record<string, unknown>): $IntentionalAny => ({
  definitionVersion: globals.currentProjectStateDefinitionVersion,
  revisionHistory: [],
  sheetsById: {Sheet: {staticOverrides: {byObject: {obj: values}}}},
})

/** A browser store holding `files`, by name. */
function browserStore(files: Record<string, Blob> = {}) {
  const entries = new Map(Object.entries(files))
  // Not an `import`, whose properties can't be spied on
  const idb = require('idb-keyval')
  // The other one is Theatre.js's, which has nothing to copy
  const filesIn = (store: string) =>
    store.startsWith('backstagejs-') ? entries : new Map<string, Blob>()
  const fake = (
    name: string,
    answer: (...args: $IntentionalAny[]) => unknown,
  ) => jest.spyOn(idb, name).mockImplementation(answer as $IntentionalAny)
  fake('createStore', (name) => name)
  fake('set', async (key, value, store) => void filesIn(store).set(key, value))
  fake('get', async (key, store) => filesIn(store).get(key))
  fake('del', async (key, store) => void filesIn(store).delete(key))
  fake('keys', async (store) => [...filesIn(store).keys()])
  fake('entries', async (store) => [...filesIn(store)])
  return entries
}

/** What the server answers, by URL. Anything else is a 404. */
function serve(files: Record<string, string>) {
  const fetch = jest.fn(async (url: string) => {
    const type = files[url]
    return {
      ok: type !== undefined,
      headers: {get: () => type ?? null},
      blob: async () => new Blob(['served'], {type}),
    }
  })
  ;(globalThis as $IntentionalAny).fetch = fetch
  return fetch
}

beforeAll(() => {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
  ;(window as $IntentionalAny).indexedDB = {}
  URL.createObjectURL = () => 'blob:in-browser'
})

beforeEach(() => {
  browserStore()
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe("Studio's asset storage", () => {
  const storageFor = async (baseUrl: string | undefined) => {
    const {project, studio} = await setupTestProject(
      stateWith({photo: image('photo.png')}),
    )
    return studio.createAssetStorage(project, baseUrl)
  }

  it.each([
    [undefined, '/photo.png'],
    ['', '/photo.png'],
    ['/', '/photo.png'],
    ['/art/', '/art/photo.png'],
  ])('with baseUrl %p, looks at %p', async (baseUrl, url) => {
    serve({})
    const storage = await storageFor(baseUrl)
    expect(storage.getAssetUrl('photo.png')).toBe(url)
    expect(storage.getAssetUrl('/other/a.png')).toBe('/other/a.png')
  })

  it('drops the browser copy once the file is served', async () => {
    const entries = browserStore({'photo.png': new Blob(['mine'])})
    const {project, studio} = await setupTestProject(
      stateWith({photo: image('photo.png')}),
    )
    // Made while the project loaded, before the store was filled again
    entries.set('photo.png', new Blob(['mine']))
    serve({'/art/photo.png': 'image/png'})
    const storage = await studio.createAssetStorage(project, '/art')
    expect([...entries.keys()]).toEqual([])
    expect(storage.getAssetUrl('photo.png')).toBe('/art/photo.png')
  })

  it("keeps it when the server answers with the app's page", async () => {
    const entries = browserStore()
    const {project, studio} = await setupTestProject(
      stateWith({photo: image('photo.png')}),
    )
    entries.set('photo.png', new Blob(['mine']))
    serve({'/art/photo.png': 'text/html; charset=utf-8'})
    const storage = await studio.createAssetStorage(project, '/art')
    expect([...entries.keys()]).toEqual(['photo.png'])
    expect(storage.getAssetUrl('photo.png')).toBe('blob:in-browser')
  })

  it('keeps it when no baseUrl says where the files are', async () => {
    const entries = browserStore()
    const {project, studio} = await setupTestProject(
      stateWith({photo: image('photo.png')}),
    )
    entries.set('photo.png', new Blob(['mine']))
    serve({'/photo.png': 'image/png'})
    const storage = await studio.createAssetStorage(project)
    expect([...entries.keys()]).toEqual(['photo.png'])
    expect(storage.getAssetUrl('photo.png')).toBe('blob:in-browser')
  })
})

/**
 * A row of Details for the only prop of an object, shown before the project's
 * asset storage is there, as right after a reload.
 */
async function showRowBeforeStorage(
  config: $IntentionalAny,
  value: unknown,
): Promise<{el: HTMLElement; arrive: () => Promise<void>}> {
  const {studio} = await setupTestProject(stateWith({}))
  let finish = () => {}
  const createAssetStorage = jest
    .spyOn(studio, 'createAssetStorage')
    .mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () =>
            resolve({
              getAssetUrl: (id: string) => `blob:${id}`,
              createAsset: async () => null,
            })
        }),
    )
  const project = getProject('Loading ' + Math.random(), {
    state: stateWith({p: value}),
  })
  const object = privateAPI(project.sheet('Sheet').object('obj', {p: config}))
  await settle()
  expect(createAssetStorage).toHaveBeenCalled()
  expect(project.isReady).toBe(false)

  const {p: conf} = findCommonProps([val(object.template.configPointer)])
    .props as $IntentionalAny
  const toolsD = createCommonProps([object]).getSimpleTools(
    (object.propsP as $IntentionalAny).p,
    conf,
  )
  const Row = () => {
    const editingTools: $IntentionalAny = useVal(toolsD)
    const {value, mixed} = editingTools
    const editor = useSimplePropEditor(conf, 'P')
    return editor.render({propConfig: conf, editingTools, value, mixed})
  }
  const el = document.createElement('div')
  document.body.append(el)
  const root = createRoot(el)
  await settle(() =>
    root.render(
      React.createElement(ProvideStudioPortalContainer, {
        container: el,
        children: React.createElement(Row),
      }),
    ),
  )

  return {el, arrive: () => settle(() => finish())}
}

describe('an asset prop shown while the project loads', () => {
  it('has no thumbnail until there is a URL for it', async () => {
    const {el, arrive} = await showRowBeforeStorage(
      t.image(''),
      image('photo.png'),
    )
    expect(el.querySelector('img')).toBe(null)
    await arrive()
    expect(el.querySelector('img')?.getAttribute('src')).toBe('blob:photo.png')
  })

  it("tells a custom type's editor when there is one", async () => {
    const {studio} = await setupTestProject(stateWith({}))
    const urls: (string | undefined)[] = []
    const remove = studio.publicApi.extend({
      id: 'asset-urls',
      propEditors: [
        definePropEditor<$IntentionalAny>({
          type: 'asset-urls/model',
          mount({prop, signal}) {
            prop.onChange(({value}) => urls.push(prop.getAssetUrl(value)), {
              signal,
            })
          },
        }),
      ],
    }) as unknown as () => void
    const {arrive} = await showRowBeforeStorage(
      t.custom('asset-urls/model', {extends: t.file('')}),
      {type: 'file', id: 'model.glb'},
    )
    expect(urls).toEqual([undefined])
    await arrive()
    expect(urls).toEqual([undefined, 'blob:model.glb'])
    remove?.()
  })
})
