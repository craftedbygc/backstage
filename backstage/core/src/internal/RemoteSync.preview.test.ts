/*
 * @jest-environment jsdom
 */
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {val} from '@unseenco/backstage/dataverse'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {PREVIEW_WINDOW_NAME} from '@unseenco/backstage-shared/remoteEditorWindow'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {REMOTE_SYNC_PROTOCOL_VERSION} from './RemoteSync'

type Message = {event: string; data: any; targetId?: string}

class MockBroadcastChannel {
  sent: Message[] = []
  static last: MockBroadcastChannel
  onmessage: ((event: {data: unknown}) => void) | null = null
  constructor(public readonly name: string) {
    MockBroadcastChannel.last = this
  }
  postMessage(message: Message) {
    this.sent.push(JSON.parse(JSON.stringify(message)))
  }
  close() {}
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Sets up a sheet in a window of the given role, with the other side mocked. */
async function setup(role: 'preview' | 'editor' | 'page') {
  window.name = role === 'preview' ? PREVIEW_WINDOW_NAME : ''
  window.location.hash = role === 'editor' ? '#backstage-editor' : ''

  const s = await setupTestSheet({staticOverrides: {byObject: {}}})
  s.sheet.publicApi.declareSequenceVariants(['default', 'mobile', 'tablet'])
  const channel = MockBroadcastChannel.last
  const take = (event: string) => {
    const found = channel.sent.filter((m) => m.event === event)
    channel.sent = channel.sent.filter((m) => m.event !== event)
    return found
  }
  return {
    ...s,
    take,
    receive: (event: string, data: unknown = {}) => {
      channel.onmessage?.({
        data: {
          protocolVersion: REMOTE_SYNC_PROTOCOL_VERSION,
          senderId: 'other-window',
          event,
          data,
        },
      })
    },
    /** What this window renders. */
    shown: () => val(s.sheet.effectiveActiveSequenceVariantD),
    show: (variant: string) =>
      setStudioActiveSequenceVariant(s.sheet.address, variant),
    settle: async () => {
      getCoreTicker().tick()
      await wait(150)
      getCoreTicker().tick()
    },
    historic: () =>
      JSON.parse(
        JSON.stringify(
          val(
            s.studio.atomP.historic.coreByProject[
              privateAPI(s.project).address.projectId
            ],
          ),
        ),
      ),
  }
}

describe('RemoteSync variants and previews', () => {
  const originalBroadcastChannel = globalThis.BroadcastChannel

  beforeAll(() => {
    // @ts-expect-error test mock
    globalThis.BroadcastChannel = MockBroadcastChannel
  })
  afterAll(() => {
    globalThis.BroadcastChannel = originalBroadcastChannel
    window.name = ''
    window.location.hash = ''
  })

  test('the editor sends the variant when it changes, and only then', async () => {
    const {show, take, settle, studio, shown} = await setup('editor')
    show('mobile')
    await settle()
    expect(take('showVariants')).toMatchObject([
      {data: {variants: {Sheet: 'mobile'}}},
    ])

    studio.undo()
    await settle()
    expect(take('showVariants')).toMatchObject([
      {data: {variants: {Sheet: 'default'}}},
    ])
    expect(shown()).toBe('default')

    await settle()
    expect(take('showVariants')).toEqual([])
  })

  test('the page window shows the variant the editor sends', async () => {
    const {receive, shown} = await setup('page')
    receive('showVariants', {variants: {Sheet: 'mobile'}})
    expect(shown()).toBe('mobile')
    receive('showVariants', {variants: {Sheet: 'default'}})
    expect(shown()).toBe('default')
  })

  test('the page window gives a new editor its state and variants', async () => {
    const {receive, take, show} = await setup('page')
    show('mobile')
    receive('editorHello')
    expect(take('updateHistoric')).toHaveLength(1)
    expect(take('showVariants')).toMatchObject([
      {targetId: 'other-window', data: {variants: {Sheet: 'mobile'}}},
    ])
  })

  test('the playhead applies to the variant being shown', async () => {
    const {receive, sheet} = await setup('page')
    receive('showVariants', {variants: {Sheet: 'mobile'}})
    receive('updateTimeline', {sheet: 'Sheet', position: 3})
    expect(sheet.getSequence('mobile').position).toBe(3)
    expect(sheet.getSequence('default').position).toBe(0)
  })

  test('the editor gives a preview its state', async () => {
    const {receive, take, show} = await setup('editor')
    show('mobile')
    receive('previewHello')
    expect(take('updateHistoric')).toMatchObject([{targetId: 'other-window'}])
    expect(take('showVariants')).toMatchObject([
      {targetId: 'other-window', data: {variants: {Sheet: 'mobile'}}},
    ])
  })

  test('a preview asks for state, and never sends its own', async () => {
    const {receive, take} = await setup('preview')
    expect(take('previewHello')).toHaveLength(1)

    receive('editorHello')
    expect(take('previewHello')).toMatchObject([{targetId: 'other-window'}])
    expect(take('updateHistoric')).toEqual([])
    expect(take('showVariants')).toEqual([])
  })

  test("a preview reports the page's pick on connecting, changing and resizing", async () => {
    const {receive, take, sheet, settle, historic} = await setup('preview')
    sheet.publicApi.setActiveSequenceVariant('mobile')
    await settle()
    // No editor yet.
    expect(take('pageVariants')).toEqual([])

    const picked = (variant: string) => [{data: {variants: {Sheet: variant}}}]
    receive('updateHistoric', {historic: historic()})
    await settle()
    expect(take('pageVariants')).toMatchObject(picked('mobile'))

    sheet.publicApi.setActiveSequenceVariant('tablet')
    await settle()
    expect(take('pageVariants')).toMatchObject(picked('tablet'))

    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('resize'))
    await settle()
    expect(take('pageVariants')).toMatchObject(picked('tablet'))
  })

  test('a preview whose page never picks a variant reports nothing', async () => {
    const {receive, take, settle, historic} = await setup('preview')
    receive('updateHistoric', {historic: historic()})
    window.dispatchEvent(new Event('resize'))
    await settle()
    expect(take('pageVariants')).toEqual([])
  })

  test("the editor follows the page's pick, if the sheet declares it", async () => {
    const {receive, take, shown, settle} = await setup('editor')
    receive('pageVariants', {variants: {Sheet: 'mobile', Gone: 'mobile'}})
    expect(shown()).toBe('mobile')
    await settle()
    expect(take('showVariants')).toMatchObject([
      {data: {variants: {Sheet: 'mobile'}}},
    ])

    receive('pageVariants', {variants: {Sheet: 'watch'}})
    expect(shown()).toBe('mobile')
  })

  test('the page window ignores reports meant for the editor', async () => {
    const {receive, shown} = await setup('page')
    receive('pageVariants', {variants: {Sheet: 'mobile'}})
    expect(shown()).toBe('default')
  })
})
