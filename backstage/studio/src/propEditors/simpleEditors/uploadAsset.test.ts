/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {getAllPossibleAssetIDs} from '@unseenco/backstage-shared/utils/assets'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {types as t} from '@unseenco/backstage/coreExports'
import {val} from '@unseenco/backstage/dataverse'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {createCommonProps} from '@unseenco/backstage/studio/propEditors/commonProps/createCommonProps'
import {uploadAsset} from './uploadAsset'

const isLite = process.env.BACKSTAGE_LITE_TEST === '1'
const testFull = isLite ? test.skip : test

const old = {type: 'file', id: 'old.glb'} as const
const empty = {type: 'file', id: ''} as const

/** Objects with a file prop that has `old.glb`, and uploads that the test ends. */
async function setup(count = 1, isSequenced = false) {
  const {sheet, studio, ticker} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const objects = Array.from({length: count}, (_, i) =>
    sheet.publicApi.object(`Box ${i}`, {p: t.file('')}),
  )
  const pointers = objects.map((obj) => obj.props.p as $IntentionalAny)
  studio.transaction(({set, stateEditors}) => {
    for (const pointer of pointers) set(pointer, old)
    if (!isSequenced) return
    stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
      {...privateAPI(objects[0]).address, pathToProp: ['p']},
      t.file('') as $IntentionalAny,
    )
  })
  // Now a keyframe at the playhead
  if (isSequenced) studio.transaction(({set}) => set(pointers[0], old))
  ticker.tick()

  const {project} = sheet
  let finish = {
    resolve: (_id: string | null) => {},
    reject: (_error: Error) => {},
  }
  project.assetStorage = {
    getAssetUrl: () => '',
    createAsset: () =>
      new Promise<string | null>((resolve, reject) => {
        finish = {resolve, reject}
      }),
  }
  const privateObjects = objects.map((obj) => privateAPI(obj))
  const tools = createCommonProps(privateObjects)
    .getSimpleTools(
      (privateObjects[0].propsP as $IntentionalAny).p,
      t.file('') as $IntentionalAny,
    )
    .getValue()

  return {
    studio,
    values: () => {
      ticker.tick()
      return objects.map((obj) => obj.value.p)
    },
    usedIds: () => getAllPossibleAssetIDs(project),
    upload: (mixed = false) =>
      uploadAsset(tools, 'file', new File(['x'], 'new.glb'), mixed),
    finish: () => finish,
  }
}

test('replacing a file is one undo step', async () => {
  const {studio, values, usedIds, upload, finish} = await setup()
  const done = upload()
  // Its name is free, for a newer version of the same file
  expect(values()).toEqual([empty])
  expect(usedIds()).toEqual([])
  finish().resolve('new.glb')
  await done
  expect(values()).toEqual([{type: 'file', id: 'new.glb'}])

  studio.undo()
  expect(values()).toEqual([old])
  studio.redo()
  expect(values()).toEqual([{type: 'file', id: 'new.glb'}])
})

test('a cancelled or failed upload changes nothing, and is no undo step', async () => {
  const {studio, values, upload, finish} = await setup()
  const cancelled = upload()
  finish().resolve(null)
  await cancelled
  expect(values()).toEqual([old])

  const failed = upload()
  finish().reject(new Error('Disk full'))
  await expect(failed).rejects.toThrow('Disk full')
  expect(values()).toEqual([old])

  studio.undo() // the one that set it to old.glb
  expect(values()[0]?.id ?? '').toBe('')
})

test('several objects are one step too', async () => {
  const {studio, values, upload, finish} = await setup(2)
  const done = upload()
  finish().resolve('new.glb')
  await done
  expect(values().map((value) => value?.id)).toEqual(['new.glb', 'new.glb'])
  studio.undo()
  expect(values()).toEqual([old, old])

  const mixed = upload(true)
  expect(values()).toEqual([old, old]) // nothing is taken away
  finish().resolve(null)
  await mixed
  expect(values()).toEqual([old, old])
})

testFull('a cancelled upload leaves no keyframe behind', async () => {
  const {studio, values, upload, finish} = await setup(1, true)
  const state = () => JSON.stringify(val(studio.atomP.historic.coreByProject))
  expect(values()).toEqual([old])
  const before = state()
  expect(before).toContain('keyframes')
  const done = upload()
  finish().resolve(null)
  await done
  expect(values()).toEqual([old])
  expect(state()).toBe(before)
})
