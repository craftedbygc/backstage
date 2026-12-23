/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {prism} from '@unseenco/backstage/dataverse'

describe('typeLabel', () => {
  test('sheet.object seeds the label on create', async () => {
    const {sheetPublicAPI} = await setupFromSheet()

    const crowd = sheetPublicAPI.object(
      'Crowd',
      {count: 1},
      {typeLabel: 'InstancedMesh'},
    )
    const plain = sheetPublicAPI.object('Plain', {x: 0})

    expect(privateAPI(crowd).template.getTypeLabel()).toBe('InstancedMesh')
    expect(privateAPI(plain).template.getTypeLabel()).toBeUndefined()
  })

  test('a repeat call updates the label and a prism sees it', async () => {
    const {sheetPublicAPI} = await setupFromSheet()

    const obj = sheetPublicAPI.object('Box', {x: 0}, {typeLabel: 'Mesh'})
    const {template} = privateAPI(obj)
    const read = prism(() => template.getTypeLabel())
    expect(read.getValue()).toBe('Mesh')

    sheetPublicAPI.object('Box', {x: 0}, {typeLabel: 'Group'})
    expect(read.getValue()).toBe('Group')

    // omitting it leaves it alone
    sheetPublicAPI.object('Box', {x: 0})
    expect(template.getTypeLabel()).toBe('Group')
  })

  test('reconfigure applies typeLabel, visible and outlineOrder', async () => {
    const {sheetPublicAPI} = await setupFromSheet()

    const obj = sheetPublicAPI.object('Box', {x: 0})
    sheetPublicAPI.object(
      'Box',
      {x: 0, y: 0},
      {
        reconfigure: true,
        typeLabel: 'Mesh',
        visible: false,
        outlineOrder: 3,
      },
    )

    const {template} = privateAPI(obj)
    expect(template.getTypeLabel()).toBe('Mesh')
    expect(template.isVisibleInOutline()).toBe(false)
    expect(template.getOutlineOrder()).toBe(3)
  })

  test('visible and outlineOrder are reactive', async () => {
    const {sheetPublicAPI} = await setupFromSheet()

    const obj = sheetPublicAPI.object('Box', {x: 0})
    const {template} = privateAPI(obj)
    const read = prism(() => [
      template.isVisibleInOutline(),
      template.getOutlineOrder(),
    ])
    expect(read.getValue()).toEqual([true, undefined])

    sheetPublicAPI.object('Box', {x: 0}, {visible: false, outlineOrder: 2})
    expect(read.getValue()).toEqual([false, 2])
  })
})

async function setupFromSheet() {
  const {sheet} = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequence: {
      type: 'PositionalSequence',
      subUnitsPerUnit: 30,
      length: 10,
      tracksByObject: {},
    },
  })
  return {sheetPublicAPI: sheet.publicApi}
}
