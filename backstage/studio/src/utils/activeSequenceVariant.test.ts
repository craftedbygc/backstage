/*
 * @jest-environment jsdom
 */
import {getProject} from '@unseenco/backstage'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {prism, val} from '@unseenco/backstage/dataverse'
import {
  getStudioActiveSequenceVariant,
  setStudioActiveSequenceVariant,
  syncAllStudioPreviewVariants,
} from './activeSequenceVariant'

/** A sheet Studio remembers showing as `mobile`, which it doesn't declare. */
async function setup() {
  const s = await setupTestSheet({staticOverrides: {byObject: {}}})
  const {sheet, studio} = s
  studio.transaction(({stateEditors}) => {
    stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.setActiveSequenceVariant(
      {...sheet.address, variant: 'mobile'},
    )
  })
  return {
    ...s,
    remembered: () =>
      val(
        studio.atomP.historic.projects.stateByProjectId[sheet.address.projectId]
          .stateBySheetId[sheet.address.sheetId].activeSequenceVariant,
      ),
    /** What the page renders, and what Studio's panels edit. */
    shown: () => [
      val(sheet.effectiveActiveSequenceVariantD),
      getStudioActiveSequenceVariant(sheet.address),
    ],
  }
}

let n = 0
const attachAnotherProject = () => getProject(`Attached later ${n++}`)

test('a remembered variant the sheet no longer declares shows default', async () => {
  const {studio, shown, remembered} = await setup()

  expect(() => syncAllStudioPreviewVariants(studio)).not.toThrow()
  expect(shown()).toEqual(['default', 'default'])
  expect(remembered()).toBe('mobile')
})

test('a project attaching before the variants are declared keeps the remembered one', async () => {
  const {sheet, shown} = await setup()

  expect(attachAnotherProject).not.toThrow()
  expect(shown()).toEqual(['default', 'default'])

  sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
  expect(shown()).toEqual(['mobile', 'mobile'])
})

test("prisms follow a sheet's variants as they are declared", async () => {
  const {sheet, studio, ticker} = await setup()
  syncAllStudioPreviewVariants(studio)

  const seen: string[] = []
  const stop = prism(() =>
    [
      val(sheet.effectiveActiveSequenceVariantD),
      getStudioActiveSequenceVariant(sheet.address),
      sheet.template.getSequenceVariants().length,
    ].join(' '),
  ).onChange(ticker, (v) => seen.push(v), true)

  sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
  ticker.tick()
  sheet.publicApi.declareSequenceVariants(['default', 'tablet'])
  ticker.tick()
  stop()

  expect(seen).toEqual([
    'default default 1',
    'mobile mobile 2',
    'default default 2',
  ])
})

test('choosing a variant while the remembered one is missing replaces it', async () => {
  const {sheet, studio, shown, remembered} = await setup()
  syncAllStudioPreviewVariants(studio)

  setStudioActiveSequenceVariant(sheet.address, 'default')
  sheet.publicApi.declareSequenceVariants(['default', 'mobile'])

  expect(remembered()).toBe('default')
  expect(shown()).toEqual(['default', 'default'])
})
