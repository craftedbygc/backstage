/*
 * @jest-environment jsdom
 */
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {
  attachGsapSequenceBridge,
  rebindGsapSequenceBridge,
} from '@unseenco/backstage/gsap/attachGsapSequenceBridge'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

describeFull('effective sequence variant runtime integrations', () => {
  test('moves the GSAP bridge onto the new sequence when studio preview variant changes', async () => {
    const {sheet} = await setupTestSheet({
      staticOverrides: {byObject: {}},
      sequence: {
        type: 'PositionalSequence',
        length: 100,
        subUnitsPerUnit: 30,
        tracksByObject: {},
      },
    })

    const sheetPublic = sheet.publicApi
    sheetPublic.declareSequenceVariants(['default', 'mobile'])
    sheet.enableGsapSequenceBridge()

    expect(sheet._gsapBridgeDisposer).toBeDefined()

    // The bridge follows the effective variant's sequence.
    const mobileClips = jest.spyOn(
      sheet.getSequence('mobile' as never).publicApi,
      'getGsapClips',
    )
    sheet.setStudioPreviewVariantOverride('mobile')
    getCoreTicker().tick()
    expect(mobileClips).toHaveBeenCalled()

    const defaultClips = jest.spyOn(
      sheet.getSequence('default' as never).publicApi,
      'getGsapClips',
    )
    sheet.setStudioPreviewVariantOverride(undefined)
    getCoreTicker().tick()
    expect(defaultClips).toHaveBeenCalled()
  })

  test('attaching the bridge twice shares one bridge, kept until both dispose', async () => {
    const {sheet} = await setupTestSheet({
      staticOverrides: {byObject: {}},
      sequence: {
        type: 'PositionalSequence',
        length: 100,
        subUnitsPerUnit: 30,
        tracksByObject: {},
      },
    })
    sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
    const clips = jest.spyOn(
      sheet.getSequence('default' as never).publicApi,
      'getGsapClips',
    )

    const disposeA = attachGsapSequenceBridge(sheet.publicApi)
    const callsAfterFirst = clips.mock.calls.length
    const disposeB = attachGsapSequenceBridge(sheet.publicApi)
    expect(clips.mock.calls.length).toBe(callsAfterFirst)

    disposeA()
    disposeA() // disposing twice must not release B's hold
    // still alive: a rebind subscribes again
    rebindGsapSequenceBridge(sheet.publicApi)
    expect(clips.mock.calls.length).toBeGreaterThan(callsAfterFirst)

    disposeB()
    const callsAfterDispose = clips.mock.calls.length
    rebindGsapSequenceBridge(sheet.publicApi)
    expect(clips.mock.calls.length).toBe(callsAfterDispose)
  })
})
