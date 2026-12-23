/*
 * @jest-environment jsdom
 */
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {val} from '@unseenco/backstage/dataverse'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {formatPreviewWindowName} from '@unseenco/backstage-shared/remoteEditorWindow'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {getRemotePageScrollMetrics} from '@unseenco/backstage-shared/sheets/remotePageScrollMetrics'
import RemoteSync, {REMOTE_SYNC_PROTOCOL_VERSION} from './RemoteSync'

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

const isLite = process.env.BACKSTAGE_LITE_TEST === '1'
/** Studio Lite has no playhead. */
const testFull = isLite ? test.skip : test

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Sets up a sheet in a window of the given role, with the other side mocked. */
async function setup(role: 'preview' | 'editor' | 'page') {
  window.name =
    role === 'preview' ? formatPreviewWindowName('other-window') : ''
  window.location.hash = role === 'editor' ? '#backstage-editor' : ''

  const s = await setupTestSheet({staticOverrides: {byObject: {}}})
  s.sheet.publicApi.declareSequenceVariants(['default', 'mobile', 'tablet'])
  // The tests share one Studio.
  s.studio.preview.close()
  s.studio.publicApi.setSelection([s.objPublicAPI])
  await wait(0)
  const channel = MockBroadcastChannel.last
  const take = (event: string) => {
    const found = channel.sent.filter((m) => m.event === event)
    channel.sent = channel.sent.filter((m) => m.event !== event)
    return found
  }
  return {
    ...s,
    take,
    receive: (event: string, data: unknown = {}, senderId = 'other-window') => {
      channel.onmessage?.({
        data: {
          protocolVersion: REMOTE_SYNC_PROTOCOL_VERSION,
          senderId,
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

  test('an editor that opens with nothing selected leaves the page alone', async () => {
    const opened = await setup('editor')
    opened.studio.publicApi.setSelection([])
    await opened.settle()
    opened.take('setSelection')

    // Studio is shared by the tests, so this editor finds nothing selected
    const sync = new RemoteSync(privateAPI(opened.project))
    sync.attachStudio(opened.studio)
    const sent = MockBroadcastChannel.last
    const selections = () =>
      sent.sent.flatMap(({event, data}) =>
        event === 'setSelection' ? [data.items] : [],
      )
    await opened.settle()
    expect(selections()).toEqual([])

    opened.studio.publicApi.setSelection([opened.objPublicAPI])
    await opened.settle()
    opened.studio.publicApi.setSelection([])
    await opened.settle()
    expect(selections()).toEqual([[{sheet: 'Sheet', key: 'obj'}], []])
    sync.dispose()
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

  testFull('the playhead applies to the variant being shown', async () => {
    const {receive, sheet} = await setup('page')
    receive('showVariants', {variants: {Sheet: 'mobile'}})
    receive('updateTimeline', {sheet: 'Sheet', position: 3})
    expect(sheet.getSequence('mobile').position).toBe(3)
    expect(sheet.getSequence('default').position).toBe(0)
  })

  test('the editor gives a preview its state', async () => {
    const {receive, take, show, studio} = await setup('editor')
    show('mobile')
    studio.preview.open()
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

  test('a preview only listens to the window it belongs to', async () => {
    const {receive, shown} = await setup('preview')
    receive('showVariants', {variants: {Sheet: 'mobile'}}, 'another-tab')
    expect(shown()).toBe('default')
    receive('showVariants', {variants: {Sheet: 'mobile'}})
    expect(shown()).toBe('mobile')
  })

  test('an ordinary window sends nothing until its preview connects', async () => {
    const {receive, take, show, settle, studio} = await setup('page')
    // Another tab's preview, as this window has none.
    receive('previewHello')
    show('mobile')
    await settle()
    expect(take('updateHistoric')).toEqual([])
    expect(take('showVariants')).toEqual([])

    studio.preview.open()
    receive('previewHello')
    expect(studio.preview.tabId).toBe('other-window')
    expect(take('updateHistoric')).toMatchObject([{targetId: 'other-window'}])
    expect(take('updateTimeline')).toMatchObject(
      isLite ? [] : [{targetId: 'other-window'}],
    )
    expect(take('showVariants')).toMatchObject([
      {targetId: 'other-window', data: {variants: {Sheet: 'mobile'}}},
    ])
  })

  test('an ordinary window sends its preview, and no other tab, what changes', async () => {
    const {receive, take, show, settle, studio, sheet, obj} =
      await setup('page')
    studio.preview.open()
    receive('previewHello')
    await settle()
    take('updateHistoric')
    take('showVariants')
    take('updateTimeline')

    sheet.getSequence('default').position = 2
    await settle()
    expect(take('updateTimeline')).toMatchObject(
      isLite
        ? []
        : [{targetId: 'other-window', data: {sheet: 'Sheet', position: 2}}],
    )

    studio.transaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.setValueOfPrimitiveProp(
        {...obj.address, pathToProp: ['position', 'x'], value: 7},
      )
    })
    await settle()
    expect(take('editPreviewObject')[0]).toMatchObject({
      targetId: 'other-window',
      // Only what changed: the preview has its own idea of the rest.
      data: {values: {position: {x: 7}}},
    })
    expect(take('updateHistoric')).toMatchObject([{targetId: 'other-window'}])
    expect(take('updateSheetObject')).toEqual([])

    show('tablet')
    await settle()
    expect(take('showVariants')).toMatchObject([{targetId: 'other-window'}])
  })

  test('a cancelled edit is taken back in the preview', async () => {
    const {receive, take, settle, studio, objPublicAPI} = await setup('page')
    studio.preview.open()
    receive('previewHello')
    await settle()
    take('editPreviewObject')

    const edit = studio.tempTransaction(({set}) =>
      set(objPublicAPI.props.position.x, 9),
    )
    getCoreTicker().tick()
    expect(take('editPreviewObject')).toMatchObject([
      {data: {values: {position: {x: 9}}}},
    ])
    edit.discard()
    getCoreTicker().tick()
    expect(take('editPreviewObject').map((m) => m.data.values)).toEqual([{}])
  })

  test("once its preview closes, a window sends nothing and shows its page's own pick", async () => {
    const {receive, take, show, settle, studio, sheet, shown} =
      await setup('page')
    sheet.publicApi.setActiveSequenceVariant('tablet')
    studio.preview.open()
    receive('previewHello')
    receive('pageVariants', {variants: {Sheet: 'mobile'}})
    receive('pageScrollMetrics', {maxScroll: 500, axis: 'vertical'})
    expect(shown()).toBe('mobile')
    // In Lite, no sequence follows the page's scroll.
    if (!isLite) expect(getRemotePageScrollMetrics()).toBeDefined()

    studio.preview.close()
    expect(shown()).toBe('tablet')
    expect(getRemotePageScrollMetrics()).toBeUndefined()

    await settle()
    for (const event of ['updateHistoric', 'showVariants', 'updateTimeline']) {
      take(event)
    }
    show('default')
    sheet.getSequence('default').position = 1
    await settle()
    expect(take('updateHistoric')).toEqual([])
    expect(take('showVariants')).toEqual([])
    expect(take('updateTimeline')).toEqual([])
  })

  test('a reloaded preview connects again', async () => {
    const {receive, take, studio} = await setup('page')
    studio.preview.open()
    receive('previewHello')
    take('updateHistoric')
    receive('previewHello', {}, 'reloaded')
    expect(studio.preview.tabId).toBe('reloaded')
    expect(take('updateHistoric')).toMatchObject([{targetId: 'reloaded'}])
  })

  test('an edit shows in a preview until the state with it arrives', async () => {
    const {receive, obj, objPublicAPI, settle, historic} =
      await setup('preview')
    const sheetObject = `${obj.address.sheetId}_${obj.address.objectKey}`
    const before = objPublicAPI.value.position
    // Whole values are for page windows: a preview's own can differ.
    receive('updateSheetObject', {sheetObject, values: {position: {x: 5}}})
    expect(objPublicAPI.value.position).toEqual(before)

    receive('editPreviewObject', {sheetObject, values: {position: {x: 5}}})
    await settle()
    expect(objPublicAPI.value.position).toEqual({...before, x: 5})

    receive('updateHistoric', {historic: historic()})
    await settle()
    expect(objPublicAPI.value.position).toEqual(before)
  })

  test('following the page picks a variant without an undo step', async () => {
    const {receive, shown, studio, objPublicAPI, settle} = await setup('page')
    studio.transaction(({set}) => set(objPublicAPI.props.position.x, 4))
    studio.preview.open()
    receive('previewHello')
    receive('pageVariants', {variants: {Sheet: 'mobile'}})
    expect(shown()).toBe('mobile')

    studio.undo()
    await settle()
    expect(shown()).toBe('mobile')
    expect(objPublicAPI.value.position.x).toBe(0)
  })

  test('a preview sends the edits and selection made in it', async () => {
    const {receive, take, studio, objPublicAPI, historic} =
      await setup('preview')
    const {publicApi} = studio
    const {position} = objPublicAPI.props
    const target = {sheet: 'Sheet', key: 'obj'}
    publicApi.transaction(({set}) => set(position.x, 1))
    // Not connected yet: the other window's state is about to replace this.
    expect(take('previewEdit')).toEqual([])
    receive('updateHistoric', {historic: historic()})

    publicApi.transaction(({set}) => set(position.x, 2), {undoable: false})
    publicApi.transaction(({unset}) => unset(position.x))
    const op = {...target, path: ['position', 'x']}
    expect(take('previewEdit').map((m) => m.data)).toEqual([
      {type: 'transaction', ops: [{...op, value: 2}], undoable: false},
      {type: 'transaction', ops: [op]},
    ])

    const scrub = publicApi.scrub()
    scrub.capture(({set}) => set(position.x, 3))
    scrub.commit()
    const id = expect.any(String)
    expect(take('previewEdit').map((m) => m.data)).toEqual([
      {type: 'scrub', id, ops: [{...op, value: 3}]},
      {type: 'endScrub', id, commit: true},
    ])

    publicApi.setSelection([])
    publicApi.setSelection([objPublicAPI])
    expect(take('previewSelection').map((m) => m.data)).toEqual([
      {items: []},
      {items: [target]},
    ])
    // What the other window selected isn't sent back to it.
    receive('setSelection', {items: []})
    receive('setSelection', {items: [target]})
    expect(publicApi.selection).toEqual([objPublicAPI])
    expect(take('previewSelection')).toEqual([])
  })

  test('a drag in a preview is ahead of what the other window sends', async () => {
    const {receive, studio, objPublicAPI, settle, historic} =
      await setup('preview')
    receive('updateHistoric', {historic: historic()})
    const scrub = studio.publicApi.scrub()
    scrub.capture(({set}) => set(objPublicAPI.props.position.x, 3))
    const late = {sheetObject: 'Sheet_obj', values: {position: {x: 2}}}
    receive('editPreviewObject', late)
    await settle()
    expect(objPublicAPI.value.position.x).toBe(3)
    scrub.commit()
    receive('editPreviewObject', late)
    await settle()
    expect(objPublicAPI.value.position.x).toBe(3)
  })

  test('a window makes the edits and selection of its own preview', async () => {
    const {receive, take, studio, objPublicAPI} = await setup('page')
    const x = () => objPublicAPI.value.position.x
    const op = {sheet: 'Sheet', key: 'obj', path: ['position', 'x']}
    const edit = (value: number) => ({
      type: 'transaction',
      ops: [{...op, value}],
    })
    receive('previewEdit', edit(1))
    expect(x()).toBe(0)

    studio.preview.open()
    receive('previewHello')
    receive('previewEdit', edit(1), 'another-tab')
    expect(x()).toBe(0)
    receive('previewEdit', edit(1))
    expect(x()).toBe(1)

    const scrub = (id: string, value: number) =>
      receive('previewEdit', {type: 'scrub', id, ops: [{...op, value}]})
    scrub('a', 2)
    scrub('a', 3)
    expect(x()).toBe(3)
    receive('previewEdit', {type: 'endScrub', id: 'a', commit: true})
    studio.undo()
    expect(x()).toBe(1)

    scrub('b', 5)
    receive('previewEdit', {type: 'endScrub', id: 'b', commit: false})
    expect(x()).toBe(1)

    // Only on the page at the preview's size.
    receive('previewEdit', {
      type: 'transaction',
      ops: [
        {...op, key: 'gone', value: 7},
        {...op, path: ['gone'], value: 7},
      ],
    })

    receive('previewSelection', {items: []})
    expect(studio.publicApi.selection).toEqual([])
    getCoreTicker().tick()
    expect(take('setSelection').at(-1)).toMatchObject({
      targetId: 'other-window',
      data: {items: []},
    })
    receive('previewSelection', {items: [{sheet: 'Sheet', key: 'obj'}]})
    expect(studio.publicApi.selection).toEqual([objPublicAPI])

    scrub('c', 9)
    studio.preview.close()
    expect(x()).toBe(1)
  })
})
