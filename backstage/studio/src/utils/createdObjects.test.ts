/*
 * @jest-environment jsdom
 *
 * Objects made in Studio, with Studio running. What core does without it is in
 * backstage/core/src/sheets/sheetFactory.test.ts.
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {getProject} from '@unseenco/backstage'
import type {ISheet} from '@unseenco/backstage'
import type {SharedObjectOption} from '@unseenco/backstage-shared/utils/sharedObjects'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {val} from '@unseenco/backstage/dataverse'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getAiPreviewSession} from '@unseenco/backstage/studio/ai'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {projectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {
  objectHasDivergedFromSavedState,
  sheetHasDivergedFromSavedState,
} from '@unseenco/backstage/studio/propEditors/objectHasDivergedFromSavedState'
import {
  getClipProblem,
  getClipsOfObject,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {addClipsAtPlayhead} from '@unseenco/backstage/studio/sequenceClips/editClips'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {
  createObject,
  deleteObjects,
  duplicateObjects,
  getFactoryNames,
  getMissingObjects,
  isCreatedObject,
  objectNameError,
  suggestObjectName,
} from './createdObjects'

type R = Record<string, $IntentionalAny>

// Lite has no keyframes.
const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

const tick = () => getCoreTicker().tick()

/** A factory whose elements are the entries of `page`. */
function registerStickers(
  sheet: ISheet,
  shared?: SharedObjectOption,
  name = 'Sticker',
) {
  const page = new Map<string, number>()
  const factory = sheet.factory<{x: number; y: number}>(name, ({key}) => {
    sheet
      .object(key, {x: 0, y: 0}, {shared})
      .onValuesChange(({x}) => page.set(key, x))
    return () => page.delete(key)
  })
  return {factory, page}
}

/** Handles for a sheet with the factory registered. */
function handlesFor(
  sheetApi: ISheet,
  {factory, page}: ReturnType<typeof registerStickers>,
) {
  const studio = getStudio()
  const sheet = privateAPI(sheetApi)
  const {projectId} = sheet.address
  const stateP = studio.atomP.historic.coreByProject[projectId]
  const own = (name: string) => `Sticker / ${name}`
  const find = (name: string) => {
    const found = factory.objects.find((o) => o.address.objectKey === own(name))
    if (!found) throw new Error(`${name} isn't on the page`)
    return found
  }
  return {
    studio,
    sheetApi,
    sheet,
    factory,
    page,
    projectId,
    find,
    stateOf: (sheetId = 'Sheet') =>
      val(stateP.sheetsById[sheetId as never]) as R,
    list: () => val(stateP.sheetsById['Sheet' as never].createdObjects),
    onPage: () => [...page.keys()],
    selected: () => getOutlineSelection().map((s: R) => s.address.objectKey),
    create: (name: string) => {
      createObject(sheet, 'Sticker', name)
      tick()
      return find(name)
    },
    duplicate: (name: string) => {
      const [key] = duplicateObjects([privateAPI(find(name))])
      tick()
      return key
    },
    delete: (name: string) => {
      deleteObjects([
        {...sheet.address, objectKey: own(name) as $IntentionalAny},
      ])
      tick()
    },
    undo: () => {
      studio.undo()
      tick()
    },
    redo: () => {
      studio.redo()
      tick()
    },
    setX: (name: string, x: number) =>
      studio.transaction(({set}) => set(find(name).props.x, x)),
    animateX: (name: string) =>
      studio.transaction(({stateEditors}) =>
        stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
          {
            ...find(name).address,
            pathToProp: ['x'],
          } as $IntentionalAny,
          {type: 'number', default: 0} as $IntentionalAny,
        ),
      ),
  }
}

async function setup(sheetState: R = {}, shared?: SharedObjectOption) {
  const {sheet} = await setupTestSheet({
    staticOverrides: {byObject: {}},
    ...sheetState,
  } as $IntentionalAny)
  const stickers = registerStickers(sheet.publicApi, shared)
  return handlesFor(sheet.publicApi, stickers)
}

let warn: jest.SpyInstance
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  getAiPreviewSession(getStudio()).discard()
  warn.mockRestore()
})

describe('New', () => {
  test('makes the object, selects it, and is one undo step', async () => {
    const t = await setup()
    expect(getFactoryNames(t.sheet)).toEqual(['Sticker'])
    const star = t.create('Star')

    expect(t.list()).toEqual({'Sticker / Star': {factory: 'Sticker'}})
    expect(t.onPage()).toEqual(['Sticker / Star'])
    expect(t.selected()).toEqual(['Sticker / Star'])
    expect(isCreatedObject(privateAPI(star))).toBe(true)

    t.undo()
    expect(t.list()).toBeUndefined()
    expect(t.onPage()).toEqual([])
    expect(t.selected()).toEqual([])

    t.redo()
    expect(t.onPage()).toEqual(['Sticker / Star'])
    expect(t.selected()).toEqual(['Sticker / Star'])
  })

  test('suggests the next free name and refuses a taken one', async () => {
    const t = await setup()
    expect(suggestObjectName(t.sheet, 'Sticker')).toBe('Sticker 1')
    t.create('Sticker 1')
    expect(suggestObjectName(t.sheet, 'Sticker')).toBe('Sticker 2')
    // An object in the code counts too.
    t.sheetApi.object('Sticker / Sticker 2', {x: 0})
    expect(suggestObjectName(t.sheet, 'Sticker')).toBe('Sticker 3')

    const error = (name: string) => objectNameError(t.sheet, 'Sticker', name)
    expect(error('Sticker 3')).toBeUndefined()
    expect(error('Sky/Star')).toBeUndefined()
    expect(error(' Sticker 1 ')).toBe('That name is taken')
    expect(error('Sticker 2')).toBe('That name is taken')
    expect(error('  ')).toBe('Give it a name')
    expect(error('Sky/ ')).toBe('Each part between slashes needs a name')
    expect(error('a'.repeat(65))).toBe('Use 64 characters or fewer')
  })

  test("doesn't pick up values an earlier object with its name left", async () => {
    const t = await setup({
      staticOverrides: {byObject: {'Sticker / Star': {x: 9}}},
    })
    expect(t.create('Star').value.x).toBe(0)
    t.undo()
    expect(t.stateOf().staticOverrides.byObject).toEqual({
      'Sticker / Star': {x: 9},
    })
  })

  test('objects made in code are not created objects', async () => {
    const t = await setup()
    const obj = val(t.sheet.objectsP)['obj' as never]!
    expect(isCreatedObject(obj)).toBe(false)
  })
})

describe('Duplicate', () => {
  testFull(
    'copies values and keyframes with ids of their own, in one undo step',
    async () => {
      const t = await setup()
      t.create('Star')
      t.setX('Star', 5)
      t.studio.transaction(({set}) => set(t.find('Star').props.y, 3))
      t.animateX('Star')
      t.setX('Star', 5) // adds a keyframe

      expect(t.duplicate('Star')).toBe('Sticker / Star 2')
      expect(t.selected()).toEqual(['Sticker / Star 2'])
      expect(t.find('Star 2').value).toEqual({x: 5, y: 3})

      const tracks = t.stateOf().sequencesById.default.tracksByObject
      const [original, copy] = ['Sticker / Star', 'Sticker / Star 2'].map(
        (key) => {
          const [[path, id]] = Object.entries<string>(
            tracks[key].trackIdByPropPath,
          )
          return {path, id, track: tracks[key].trackData[id]}
        },
      )
      expect(copy.path).toBe(original.path)
      expect(copy.id).not.toBe(original.id)
      expect(copy.track.keyframes).toHaveLength(original.track.keyframes.length)
      expect(copy.track.keyframes[0]).toEqual({
        ...original.track.keyframes[0],
        id: expect.any(String),
      })
      expect(copy.track.keyframes[0].id).not.toBe(
        original.track.keyframes[0].id,
      )

      t.undo()
      expect(t.onPage()).toEqual(['Sticker / Star'])
      expect(t.stateOf().staticOverrides.byObject).not.toHaveProperty([
        'Sticker / Star 2',
      ])
    },
  )

  test('a duplicate of a duplicate counts on', async () => {
    const t = await setup()
    t.create('Star')
    t.duplicate('Star')
    expect(t.duplicate('Star 2')).toBe('Sticker / Star 3')
    expect(t.duplicate('Star')).toBe('Sticker / Star 4')
  })

  test('with a fixed shared key, the copy is linked to the same values', async () => {
    const t = await setup({}, 'All stickers')
    t.create('Star')
    t.setX('Star', 5)
    t.duplicate('Star')
    expect(t.find('Star 2').value.x).toBe(5)
    t.setX('Star 2', 6)
    expect(t.find('Star').value.x).toBe(6)
  })

  test('with `shared: true`, the copy starts with the same values and is then its own', async () => {
    const t = await setup({}, true)
    t.create('Star')
    t.setX('Star', 5)
    t.duplicate('Star')
    expect(t.find('Star 2').value.x).toBe(5)
    t.setX('Star 2', 6)
    expect(t.find('Star').value.x).toBe(5)
    expect(t.stateOf('$shared').staticOverrides.byObject).toEqual({
      'Sticker / Star': {x: 5},
      'Sticker / Star 2': {x: 6},
    })

    // Its shared values outlive it, so the next copy takes another name.
    t.delete('Star 2')
    expect(t.duplicate('Star')).toBe('Sticker / Star 3')
  })
})

describe('Delete', () => {
  testFull(
    'removes the object, its values and keyframes, in one undo step',
    async () => {
      const t = await setup()
      t.create('Star')
      t.setX('Star', 5)
      t.studio.transaction(({set}) => set(t.find('Star').props.y, 3))
      t.animateX('Star')
      const before = t.stateOf()

      t.delete('Star')
      expect(t.onPage()).toEqual([])
      expect(t.selected()).toEqual([])
      expect(JSON.stringify(t.stateOf())).not.toContain('Star')

      t.undo()
      expect(t.stateOf()).toEqual(before)
      expect(t.find('Star').value).toEqual({x: 5, y: 3})
      expect(t.selected()).toEqual(['Sticker / Star'])
    },
  )

  test('an object made again with the same name starts afresh', async () => {
    const t = await setup()
    t.create('Star')
    t.setX('Star', 5)
    t.delete('Star')
    expect(t.create('Star').value.x).toBe(0)
  })
})

describe('animation clips', () => {
  const setupWithClip = async (sourceName: string) => {
    const t = await setup()
    t.create('Star')
    t.setX('Star', 5)
    t.animateX('Star')
    t.setX('Star', 5) // adds a keyframe
    if (sourceName !== 'Star') t.create(sourceName)
    const clipsOf = (name: string) =>
      getClipsOfObject(privateAPI(t.find(name)), DEFAULT_SEQUENCE_VARIANT)
    const addClip = (name: string) =>
      addClipsAtPlayhead([privateAPI(t.find(name))], {
        sheetId: 'Sheet',
        objectKey: 'Sticker / Star',
      } as $IntentionalAny)
    return {...t, clipsOf, addClip}
  }

  testFull(
    'a duplicate plays the same source, from a clip of its own',
    async () => {
      const t = await setupWithClip('Moon')
      t.addClip('Moon')
      t.duplicate('Moon')
      const [[original], [copy]] = [t.clipsOf('Moon'), t.clipsOf('Moon 2')]
      expect(copy.clip).toEqual(original.clip)
      expect(copy.trackId).not.toBe(original.trackId)
    },
  )

  testFull(
    'a duplicate that repeats its own keyframes follows its own',
    async () => {
      const t = await setupWithClip('Star')
      t.addClip('Star')
      t.duplicate('Star')
      expect(t.clipsOf('Star')[0].clip.source.objectKey).toBe('Sticker / Star')
      expect(t.clipsOf('Star 2')[0].clip.source.objectKey).toBe(
        'Sticker / Star 2',
      )
    },
  )

  testFull(
    'deleting the object a clip plays breaks the clip until undo',
    async () => {
      const t = await setupWithClip('Moon')
      t.addClip('Moon')
      const problem = () =>
        getClipProblem(privateAPI(t.find('Moon')), t.clipsOf('Moon')[0])
      expect(problem()).toBeUndefined()
      t.delete('Star')
      expect(t.clipsOf('Moon')).toHaveLength(1)
      expect(problem()).toBeDefined()
      t.undo()
      expect(problem()).toBeUndefined()
    },
  )
})

describe('objects that a factory could not make', () => {
  const list = {'Sticker / Star': {factory: 'Sticker'}}

  test('are listed with the reason, keep their values, and can be deleted', async () => {
    const {sheet} = await setupTestSheet({
      createdObjects: list,
      staticOverrides: {byObject: {'Sticker / Star': {x: 5}}},
    } as $IntentionalAny)
    expect(getMissingObjects(sheet)).toEqual([
      {objectKey: 'Sticker / Star', reason: 'No factory called Sticker'},
    ])

    // Registered late, it's no longer missing.
    const t = handlesFor(sheet.publicApi, registerStickers(sheet.publicApi))
    expect(getMissingObjects(sheet)).toEqual([])
    expect(t.find('Star').value.x).toBe(5)

    t.factory.dispose()
    expect(getMissingObjects(sheet)).toHaveLength(1)
    t.delete('Star')
    expect(getMissingObjects(sheet)).toEqual([])
    expect(t.list()).toBeUndefined()
    t.undo()
    expect(getMissingObjects(sheet)).toHaveLength(1)
  })

  test('say so when the factory threw', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const {sheet} = await setupTestSheet({
      createdObjects: list,
      staticOverrides: {byObject: {}},
    } as $IntentionalAny)
    sheet.publicApi.factory('Sticker', () => {
      throw new Error('No image')
    })
    expect(getMissingObjects(sheet)).toEqual([
      {
        objectKey: 'Sticker / Star',
        reason: 'The Sticker factory failed. See the console',
      },
    ])
    error.mockRestore()
  })

  test("aren't missing when the code has an object with that key", async () => {
    const notify = jest.spyOn(console, 'error').mockImplementation(() => {})
    const {sheet} = await setupTestSheet({
      createdObjects: list,
      staticOverrides: {byObject: {}},
    } as $IntentionalAny)
    const own = sheet.publicApi.object('Sticker / Star', {z: 1})
    registerStickers(sheet.publicApi)
    expect(getMissingObjects(sheet)).toEqual([])
    expect(isCreatedObject(privateAPI(own))).toBe(false)
    notify.mockRestore()
  })
})

describe('changes to the list from elsewhere', () => {
  test('an agent preview shows its objects, and discarding removes them', async () => {
    const t = await setup()
    t.create('Star')
    const preview = t.studio.tempTransaction(({stateEditors}) =>
      stateEditors.coreByProject.historic.sheetsById.replaceObject({
        ...t.sheet.address,
        objectKey: 'Sticker / Moon' as $IntentionalAny,
        object: {created: {factory: 'Sticker'}, values: {x: 7}},
      }),
    )
    tick()
    expect(t.onPage()).toEqual(['Sticker / Star', 'Sticker / Moon'])
    expect(t.find('Moon').value.x).toBe(7)
    preview.discard()
    tick()
    expect(t.onPage()).toEqual(['Sticker / Star'])
  })

  test('replacing the state, as a remote version does, follows its list', async () => {
    const t = await setup()
    t.create('Star')
    const star = t.find('Star')
    const replaceList = (createdObjects: R, byObject: R) => {
      t.studio.transaction(({drafts}) => {
        const sheets = drafts.historic.coreByProject[t.projectId].sheetsById
        sheets['Sheet' as never] = {
          createdObjects,
          staticOverrides: {byObject},
        } as never
      })
      tick()
    }
    replaceList(
      {
        'Sticker / Star': {factory: 'Sticker'},
        'Sticker / Moon': {factory: 'Sticker'},
        'Badge / New': {factory: 'Badge'},
      },
      {'Sticker / Star': {x: 1}, 'Badge / New': {size: 3}},
    )
    expect(t.onPage()).toEqual(['Sticker / Star', 'Sticker / Moon'])
    // The one that was there stays, and shows the new value.
    expect(t.find('Star')).toBe(star)
    expect(star.value.x).toBe(1)
    // A factory this page doesn't have: nothing throws, nothing is lost.
    expect(getMissingObjects(t.sheet).map((m) => m.reason)).toEqual([
      'No factory called Badge',
    ])
    expect(
      t.studio.createContentOfSaveFile(t.projectId).sheetsById[
        'Sheet' as never
      ],
    ).toMatchObject({
      createdObjects: {'Badge / New': {factory: 'Badge'}},
      staticOverrides: {byObject: {'Badge / New': {size: 3}}},
    })

    replaceList({}, {})
    expect(t.onPage()).toEqual([])
  })
})

describe('a reload', () => {
  test('a published object is made once, before and after project.ready', async () => {
    const project = getProject('Created objects: published', {
      state: {
        definitionVersion: globals.currentProjectStateDefinitionVersion,
        revisionHistory: ['r'],
        sheetsById: {
          Sheet: {
            createdObjects: {'Sticker / Star': {factory: 'Sticker'}},
            staticOverrides: {byObject: {'Sticker / Star': {x: 4}}},
          },
        },
      } as $IntentionalAny,
    })
    const sheetApi = project.sheet('Sheet')
    let made = 0
    const factory = sheetApi.factory('Sticker', ({key}) => {
      made++
      sheetApi.object(key, {x: 0})
      return () => {}
    })
    const [star] = factory.objects
    expect(star.value).toEqual({x: 4})

    await project.ready
    tick()
    expect(factory.objects).toEqual([star])
    expect(made).toBe(1)
  })

  test("one that isn't published yet comes from browser storage at project.ready", async () => {
    const id = 'Created objects: unpublished'
    // What an earlier visit left in the browser.
    getStudio().transaction(({drafts}) => {
      drafts.historic.coreByProject[id as never] = {
        definitionVersion: globals.currentProjectStateDefinitionVersion,
        revisionHistory: ['r'],
        sheetsById: {
          Sheet: {
            createdObjects: {'Sticker / Star': {factory: 'Sticker'}},
            staticOverrides: {byObject: {'Sticker / Star': {x: 4}}},
          },
        },
      } as never
    })
    const project = getProject(id)
    const {factory} = registerStickers(project.sheet('Sheet'))
    expect(factory.objects).toEqual([])
    await project.ready
    tick()
    expect(factory.objects.map((o) => o.value.x)).toEqual([4])
  })
})

describe('unsaved marks', () => {
  test('a new object is marked on its row, a deleted one on its sheet', async () => {
    const t = await setup({
      createdObjects: {'Sticker / Star': {factory: 'Sticker'}},
    })
    const {project} = t.sheet
    expect(projectHasDivergedFromSavedState(project)).toBe(false)

    const moon = privateAPI(t.create('Moon'))
    expect(objectHasDivergedFromSavedState(moon)).toBe(true)
    expect(sheetHasDivergedFromSavedState(t.sheet)).toBe(false)
    expect(projectHasDivergedFromSavedState(project)).toBe(true)

    t.delete('Moon')
    expect(projectHasDivergedFromSavedState(project)).toBe(false)

    t.delete('Star')
    expect(sheetHasDivergedFromSavedState(t.sheet)).toBe(true)
    expect(projectHasDivergedFromSavedState(project)).toBe(true)
  })
})
