import type Project from '@unseenco/backstage/projects/Project'
import type {
  ProjectAhistoricState,
  ProjectState_Historic,
} from '@unseenco/backstage/projects/store/storeTypes'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {isBackstageLiteMode} from '@unseenco/backstage/utils/isBackstageLiteMode'
import {
  onPageScrollDrivenSequencePosition,
  syncPageScrollToSequencePosition,
} from '@unseenco/backstage/sheets/attachSheetScrollDriver'
import {getMaxScrollForPageScrollContext} from '@unseenco/backstage-shared/gsap/scrollTriggerLayout'
import {
  getActivePageScrollContext,
  resolvePageScrollAxis,
} from '@unseenco/backstage-shared/sheets/pageScrollContext'
import {resolveDomElementHighlightTarget} from '@unseenco/backstage-shared/gsap/domElementHighlightTarget'
import type {RemoteDomHighlightTarget} from '@unseenco/backstage-shared/gsap/domElementHighlightTarget'
import {setRemoteDomElementHighlight} from '@unseenco/backstage-shared/sheets/remoteDomElementHighlight'
import {setRemotePageScrollMetrics} from '@unseenco/backstage-shared/sheets/remotePageScrollMetrics'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import type {IScrub} from '@unseenco/backstage/studio/Scrub'
import type {ITransactionPrivateApi} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {pointerToPrism, val} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import type {
  PathToProp,
  SheetAddress,
  SheetObjectAddress,
} from '@unseenco/backstage-shared/utils/addresses'
import type {
  $IntentionalAny,
  SerializableMap,
} from '@unseenco/backstage-shared/utils/types'
import {isPlainObject} from 'lodash-es'
import {createDebouncedCallback} from './createDebouncedCallback'
import type {DebouncedCallback} from './createDebouncedCallback'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SheetId} from '@unseenco/backstage-shared/utils/ids'
import {
  isRemoteEditorWindow,
  parsePreviewEditorTabId,
  parseRemoteEditorOpenerTabId,
} from '@unseenco/backstage-shared/remoteEditorWindow'
import {getBackstageWindowTabId} from '@unseenco/backstage-shared/utils/backstageWindowTabId'

/** Delay before pushing historic state from the remote editor to listener windows. */
export const REMOTE_HISTORIC_SYNC_DEBOUNCE_MS = 100

/**
 * Delay before a preview reports the variant its page picked, so a resize and
 * the page's reaction to it make one report.
 */
export const PAGE_VARIANTS_REPORT_DEBOUNCE_MS = 100

/** Bump when changing remote sync message shape or routing rules. */
export const REMOTE_SYNC_PROTOCOL_VERSION = 2

/**
 * When applying an incoming `updateTimeline` message, a remote editor only
 * updates its playhead. Every other window also moves its page's scroll: the
 * page behind a remote editor, a preview, and the page behind a preview (so
 * it's in the same place once the preview closes).
 */
export function shouldSyncPageScrollWhenApplyingTimelineUpdate(
  isEditor: boolean,
  sequenceMode: string,
): boolean {
  return !isEditor && sequenceMode === 'page'
}

type BroadcastDataEvent =
  | 'editorHello'
  | 'previewHello'
  | 'setSelection'
  | 'updateSheetObject'
  | 'editPreviewObject'
  | 'updateTimeline'
  | 'pageScrollMetrics'
  | 'highlightDomTarget'
  | 'clearDomHighlight'
  | 'updateHistoric'
  | 'showVariants'
  | 'pageVariants'
  | 'previewEdit'
  | 'previewSelection'
  | 'disconnect'

interface BroadcastData {
  protocolVersion: number
  senderId: string
  targetId?: string
  event: BroadcastDataEvent
  data: any
}

type HistoricSnapshotPayload = {
  historic?: ProjectState_Historic
  ahistoric?: ProjectAhistoricState
}

/** A prop an extension set in a preview, or unset if there's no value. */
export type PreviewOp = {
  sheet: string
  key: string
  path: PathToProp
  value?: unknown
}

/** An edit made in a preview, for the window that owns the state. */
export type PreviewEdit =
  | {type: 'transaction'; ops: PreviewOp[]; undoable?: boolean}
  /** All that a scrub changes so far. */
  | {type: 'scrub'; id: string; ops: PreviewOp[]}
  | {type: 'endScrub'; id: string; commit: boolean}

/** Everything that's selected in the project, in the order it was. */
type SelectionPayload = {items: Array<{sheet: string; key?: string}>}

const selectionPayload = (
  selection: ReadonlyArray<{address: SheetAddress | SheetObjectAddress}>,
): SelectionPayload => ({
  items: selection.map(({address}) => ({
    sheet: address.sheetId,
    ...('objectKey' in address && {key: address.objectKey}),
  })),
})

/** Variant by sheet id. */
type VariantsPayload = {variants: Record<string, SequenceVariantId>}

/**
 * Mirrors this project's sheet objects, selection, and sequence position
 * across browser windows/tabs over a per-project `BroadcastChannel`, so that
 * a "remote editor" window (see `isRemoteEditorWindow()`) can drive every
 * other window's `sheet.object(...)` values with no app code changes.
 *
 * A preview window (see `isPreviewWindow()`) is a listener that only talks to
 * the window it's a frame of. It takes all its state from there and never sends
 * its own, except the variants its page picked, which the editor then shows,
 * and what extensions do in it (edits, selection), which the editor then does.
 * An ordinary window drives its preview the way a remote editor drives the
 * page, but only while the preview is there (see `Studio.preview`).
 *
 * Every `Project` owns exactly one of these. The `BroadcastChannel` is created
 * lazily when the project attaches to Studio (not in Node or before Studio loads).
 */
export default class RemoteSync {
  private readonly isEditor = isRemoteEditorWindow()
  /** Tab id of the window this preview belongs to, if it is one. */
  private readonly previewOf = parsePreviewEditorTabId()
  /** This window sends its state to others: a remote editor, or to a preview. */
  private driving = false
  private channel: BroadcastChannel | undefined
  private channelReady = false
  private readonly sheets = new Map<string, Sheet>()
  private readonly objects = new Map<string, SheetObject>()
  private readonly objectUnsubs = new Map<string, () => void>()
  private studio: Studio | undefined
  private activeSheet: Sheet | undefined
  private historicSyncDebounce: DebouncedCallback | undefined
  private lastBroadcastHistoricFingerprint: string | undefined
  /** The project's state as last sent, to tell whether it has changed since. */
  private lastSentHistoric: ProjectState_Historic | undefined
  private historicSyncUnsubs: Array<() => void> = []
  private selectionUnsub: (() => void) | undefined
  private remoteEditorActive = false
  private suppressTimelineBroadcast = false
  private listenerTimelineUnsub: (() => void) | undefined
  private listenerMetricsUnsubs: Array<() => void> = []
  private broadcastPageScrollMetrics: (() => void) | undefined
  private editorTimelinePositionUnsub: (() => void) | undefined
  private pagehideDisposer: (() => void) | undefined
  private variantUnsubs: Array<() => void> = []
  private lastSentVariants: Record<string, SequenceVariantId> = {}
  private readonly pageVariantUnsubs = new Map<string, () => void>()
  private pageVariantsReport: DebouncedCallback | undefined
  /** Sheets whose variant followed what the preview's page picked. */
  private readonly followedSheets = new Set<string>()
  /** In the window that has the preview: scrubs under way in it, by id. */
  private readonly previewScrubs = new Map<string, IScrub>()
  /** In a preview: ids of its scrubs under way. */
  private readonly ownScrubs = new Set<string>()
  /** Until then, values from the other window may predate this one's scrub. */
  private ignoreEditsUntil = 0
  private disposed = false

  constructor(private readonly project: Project) {}

  private _ensureChannel(): BroadcastChannel | undefined {
    if (this.channelReady) return this.channel
    this.channelReady = true
    if (typeof BroadcastChannel === 'undefined') return undefined

    this.channel = new BroadcastChannel(
      `backstage-remote:${this.project.address.projectId}`,
    )

    this.channel.onmessage = (event: MessageEvent<BroadcastData>) => {
      this._handleIncoming(event.data)
    }

    if (!this.isEditor) {
      this.listenerTimelineUnsub = onPageScrollDrivenSequencePosition(
        (sheet, position) => {
          this._broadcastTimelineFromListener(sheet, position)
        },
      )
    }

    this.pagehideDisposer = () => {
      window.removeEventListener('pagehide', this._onPageHide)
    }
    window.addEventListener('pagehide', this._onPageHide)

    return this.channel
  }

  private readonly _onPageHide = () => {
    if (this.isEditor) {
      this.historicSyncDebounce?.flush()

      const data = this._readHistoricSnapshotFromStudio()
      if (
        data &&
        this.lastBroadcastHistoricFingerprint ===
          fingerprintHistoricSnapshot(data)
      ) {
        this._post('disconnect', {})
        return
      }

      this._post('disconnect', data ?? {})
    }
    this.dispose()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true

    this.pagehideDisposer?.()
    this.pagehideDisposer = undefined

    this.listenerTimelineUnsub?.()
    this.listenerTimelineUnsub = undefined

    for (const unsub of this.listenerMetricsUnsubs) {
      unsub()
    }
    this.listenerMetricsUnsubs = []

    this._stopDriving()

    for (const unsub of this.variantUnsubs) {
      unsub()
    }
    this.variantUnsubs = []

    for (const unsub of this.pageVariantUnsubs.values()) {
      unsub()
    }
    this.pageVariantUnsubs.clear()
    this.pageVariantsReport?.cancel()

    this.channel?.close()
    this.channel = undefined
  }

  /** Stops what `_startDriving` started. */
  private _stopDriving(): void {
    this.driving = false

    for (const scrub of this.previewScrubs.values()) {
      scrub.discard()
    }
    this.previewScrubs.clear()

    for (const unsub of this.historicSyncUnsubs) {
      unsub()
    }
    this.historicSyncUnsubs = []

    this.selectionUnsub?.()
    this.selectionUnsub = undefined

    this.historicSyncDebounce?.cancel()
    this.historicSyncDebounce = undefined

    this.editorTimelinePositionUnsub?.()
    this.editorTimelinePositionUnsub = undefined

    for (const unsub of this.objectUnsubs.values()) {
      unsub()
    }
    this.objectUnsubs.clear()
  }

  /** Called when this window's preview has gone. */
  endPreview(): void {
    // The page here is what's shown again, so its own pick counts again.
    if (!this.isEditor && this.driving) {
      const variants: VariantsPayload['variants'] = {}
      for (const sheetId of this.followedSheets) {
        const sheet = this.sheets.get(sheetId)
        const variant = sheet && val(sheet.pageSequenceVariantP)
        if (variant !== undefined) variants[sheetId] = variant
      }
      this._stopDriving()
      this._followPageVariants(variants)
      setRemotePageScrollMetrics(undefined)
    }
    this.followedSheets.clear()
  }

  private _shouldHandleMessage(msg: BroadcastData): boolean {
    if (msg.protocolVersion !== REMOTE_SYNC_PROTOCOL_VERSION) {
      return false
    }
    const tabId = getBackstageWindowTabId()
    if (msg.targetId && msg.targetId !== tabId) {
      return false
    }
    return !this.previewOf || msg.senderId === this.previewOf
  }

  private _post(
    event: BroadcastDataEvent,
    data: unknown,
    targetId: string | undefined = this._defaultTargetId(),
  ): void {
    if (!this.channel) return
    const message: BroadcastData = {
      protocolVersion: REMOTE_SYNC_PROTOCOL_VERSION,
      senderId: getBackstageWindowTabId(),
      targetId,
      event,
      data,
    }
    this.channel.postMessage(message)
  }

  /** Other tabs may have the project open: a preview is only this one's. */
  private _defaultTargetId(): string | undefined {
    if (this.previewOf) return this.previewOf
    return this.driving && !this.isEditor
      ? this.studio?.preview.tabId
      : undefined
  }

  registerSheet(sheet: Sheet) {
    this.sheets.set(sheet.address.sheetId, sheet)
    this._watchPageVariant(sheet)
  }

  /**
   * Removes `sheet` from the sync map if it is the currently registered
   * instance for its `sheetId`. Returns whether it was removed.
   */
  unregisterSheet(sheet: Sheet): boolean {
    if (this.sheets.get(sheet.address.sheetId) !== sheet) {
      return false
    }
    this.sheets.delete(sheet.address.sheetId)
    this.pageVariantUnsubs.get(sheet.address.sheetId)?.()
    this.pageVariantUnsubs.delete(sheet.address.sheetId)
    if (this.activeSheet === sheet) {
      this.activeSheet = undefined
    }
    return true
  }

  registerObject(obj: SheetObject) {
    const id = `${obj.address.sheetId}_${obj.address.objectKey}`
    this.objects.set(id, obj)

    if (this.driving) this._attachEditorObjectBroadcast(obj)
  }

  private _attachEditorObjectBroadcast(obj: SheetObject) {
    const channel = this.channel
    if (!channel) return
    const id = `${obj.address.sheetId}_${obj.address.objectKey}`
    if (this.objectUnsubs.has(id)) return

    let valuesAtLastSync: SerializableMap | undefined
    let previewHasEdit = false
    const unsubscribe = obj.onFinalValueChange((finalValues) => {
      const values = JSON.parse(JSON.stringify(finalValues)) as SerializableMap
      if (this.isEditor) {
        this._post('updateSheetObject', {sheetObject: id, values})
      }

      // A preview works out its own values: its page can have other defaults at
      // its size. It only needs what an edit changed, until the state with
      // that edit arrives.
      const previewId = this.studio?.preview.tabId
      const edited =
        previewId && valuesAtLastSync && this._hasUnsentEdit()
          ? changedValues(valuesAtLastSync, values)
          : undefined
      // An edit can also go back to where it started, which sends no state.
      if (previewId && (edited || previewHasEdit)) {
        this._post(
          'editPreviewObject',
          {sheetObject: id, values: edited ?? {}},
          previewId,
        )
      }
      previewHasEdit = edited !== undefined
      if (!valuesAtLastSync || !this._hasUnsentEdit()) valuesAtLastSync = values
    })
    this.objectUnsubs.set(id, unsubscribe)
  }

  unregisterObject(obj: SheetObject) {
    const id = `${obj.address.sheetId}_${obj.address.objectKey}`
    this.objects.delete(id)
    const unsubscribe = this.objectUnsubs.get(id)
    if (unsubscribe) {
      unsubscribe()
      this.objectUnsubs.delete(id)
    }
  }

  private _readHistoric(): ProjectState_Historic | undefined {
    return (
      this.studio &&
      val(
        this.studio.atomP.historic.coreByProject[
          this.project.address.projectId
        ],
      )
    )
  }

  private _hasUnsentEdit(): boolean {
    return this._readHistoric() !== this.lastSentHistoric
  }

  attachStudio(studio: Studio) {
    this.studio = studio
    const channel = this._ensureChannel()
    if (!channel) return

    if (!this.isEditor) {
      this._attachListenerPageScrollMetricsBroadcast()
      if (this.previewOf) this._attachPreview()
    } else {
      this._post('editorHello', {}, parseRemoteEditorOpenerTabId())
      this._startDriving(studio)
    }

    // The preview's copy of this project may have said hello already.
    if (studio.preview.tabId) {
      this._post('editorHello', {}, studio.preview.tabId)
    }
  }

  /** Starts sending this window's state to the windows that follow it. */
  private _startDriving(studio: Studio) {
    if (this.driving) return
    this.driving = true
    const projectId = this.project.address.projectId

    for (const obj of this.objects.values()) {
      this._attachEditorObjectBroadcast(obj)
    }

    const unwatchSheet = studio.onSequencerSheetChange((shown) => {
      if (shown?.project !== this.project) return
      const sheet = this.sheets.get(shown.address.sheetId)
      if (!sheet || sheet === this.activeSheet) return
      this.activeSheet = sheet
      this._attachEditorTimelinePositionSync()
      // On connecting, the preview gets this after its state.
      const previewId = studio.preview.tabId
      if (previewId && this.selectionUnsub) this._postTimeline(sheet, previewId)
    })
    let hasSelected = false
    const unwatchSelection = studio.publicApi.onSelectionChange((selection) => {
      const inProject = selection.filter(
        (item) => item.address.projectId === projectId,
      )
      if (selection.length > 0 && inProject.length === 0) return
      if (inProject.length > 0) hasSelected = true
      // Nothing was selected here yet, so nothing was cleared: a remote editor
      // starts out empty, and must not clear the page. A preview shows ours.
      const targetId = hasSelected ? undefined : studio.preview.tabId
      if (!hasSelected && !targetId) return
      this._post('setSelection', selectionPayload(inProject), targetId)
    })
    this.selectionUnsub = () => {
      unwatchSheet()
      unwatchSelection()
    }

    this._attachEditorTimelinePositionSync()
    this._attachEditorVariantSync(studio)

    const historicSync = createDebouncedCallback(() => {
      this._broadcastHistoricSnapshot()
    }, REMOTE_HISTORIC_SYNC_DEBOUNCE_MS)
    this.historicSyncDebounce = historicSync

    const scheduleHistoricSync = () => historicSync.schedule()

    void studio.initialized.then(() => {
      // Stopped since, and maybe started again.
      if (this.historicSyncDebounce !== historicSync) return
      this.historicSyncUnsubs.push(
        pointerToPrism(studio.atomP.historic.coreByProject[projectId]).onChange(
          studio.ticker,
          scheduleHistoricSync,
          true,
        ),
        pointerToPrism(
          studio.atomP.ahistoric.coreByProject[projectId],
        ).onChange(studio.ticker, scheduleHistoricSync, true),
      )
    })
  }

  /** The variant Studio remembers for each sheet it has state for. */
  private _readVariants(): Record<string, SequenceVariantId> {
    const sheets = this.studio
      ? val(
          this.studio.atomP.historic.projects.stateByProjectId[
            this.project.address.projectId
          ].stateBySheetId,
        )
      : undefined
    const variants: Record<string, SequenceVariantId> = {}
    for (const [sheetId, state] of Object.entries(sheets ?? {})) {
      variants[sheetId] =
        state?.activeSequenceVariant ?? DEFAULT_SEQUENCE_VARIANT
    }
    return variants
  }

  private _attachEditorVariantSync(studio: Studio) {
    this.lastSentVariants = this._readVariants()
    this.historicSyncUnsubs.push(
      pointerToPrism(
        studio.atomP.historic.projects.stateByProjectId[
          this.project.address.projectId
        ].stateBySheetId,
      ).onChange(studio.ticker, () => this._sendChangedVariants()),
    )
  }

  private _sendChangedVariants() {
    const previous = this.lastSentVariants
    const current = this._readVariants()
    this.lastSentVariants = current

    const variants: Record<string, SequenceVariantId> = {}
    for (const sheetId of Object.keys({...previous, ...current})) {
      // Undo can remove the sheet's state, which means `default`.
      const variant = current[sheetId] ?? DEFAULT_SEQUENCE_VARIANT
      if (variant !== (previous[sheetId] ?? DEFAULT_SEQUENCE_VARIANT)) {
        variants[sheetId] = variant
      }
    }
    if (Object.keys(variants).length === 0) return

    this._post('showVariants', {variants})

    const sheet = this.activeSheet
    if (sheet && sheet.address.sheetId in variants) {
      // Each variant has its own sequence, with its own playhead. In page mode
      // the page's scroll position is the playhead, and stays where it is.
      this._attachEditorTimelinePositionSync()
      if (sheet.getSequenceMode() !== 'page') this._postTimeline(sheet)
    }
  }

  private _applyVariants(variants: VariantsPayload['variants']) {
    const current = this._readVariants()
    for (const [sheetId, variant] of Object.entries(variants)) {
      if ((current[sheetId] ?? DEFAULT_SEQUENCE_VARIANT) === variant) continue
      this.studio?.showVariant(
        {
          projectId: this.project.address.projectId,
          sheetId: sheetId as SheetId,
        },
        variant,
      )
    }
  }

  private _postTimeline(sheet: Sheet, targetId?: string) {
    this._post(
      'updateTimeline',
      {
        sheet: sheet.address.sheetId,
        position: getEffectiveSequence(sheet).position,
      },
      targetId,
    )
  }

  private _attachPreview() {
    this.pageVariantsReport = createDebouncedCallback(
      () => this._reportPageVariants(),
      PAGE_VARIANTS_REPORT_DEBOUNCE_MS,
    )
    for (const sheet of this.sheets.values()) {
      this._watchPageVariant(sheet)
    }
    // Studio follows the page again at each new size, even if the page's pick
    // is the same: a variant chosen by hand holds until then.
    const onResize = () => this.pageVariantsReport?.schedule()
    window.addEventListener('resize', onResize)
    this.variantUnsubs.push(() =>
      window.removeEventListener('resize', onResize),
    )

    this._post('previewHello', {})
  }

  private _watchPageVariant(sheet: Sheet) {
    if (!this.pageVariantsReport) return
    const {sheetId} = sheet.address
    this.pageVariantUnsubs.get(sheetId)?.()
    this.pageVariantUnsubs.set(
      sheetId,
      pointerToPrism(sheet.pageSequenceVariantP).onChange(getCoreTicker(), () =>
        this.pageVariantsReport?.schedule(),
      ),
    )
  }

  /** Only for sheets whose page has called `setActiveSequenceVariant()`. */
  private _reportPageVariants() {
    if (!this.remoteEditorActive) return
    const variants: Record<string, SequenceVariantId> = {}
    for (const [sheetId, sheet] of this.sheets) {
      const variant = val(sheet.pageSequenceVariantP)
      if (variant !== undefined) variants[sheetId] = variant
    }
    if (Object.keys(variants).length > 0) {
      this._post('pageVariants', {variants})
    }
  }

  private _followPageVariants(variants: VariantsPayload['variants']) {
    if (!this.studio) return
    for (const [sheetId, variant] of Object.entries(variants)) {
      const sheet = this.sheets.get(sheetId)
      if (!sheet?.template.getSequenceVariants().includes(variant)) continue
      this.followedSheets.add(sheetId)
      if (this.studio.getShownVariant(sheet.address) === variant) continue
      this.studio.showVariant(sheet.address, variant, {withoutUndoStep: true})
    }
  }

  /** Makes an edit of this preview in the window that owns the state too. */
  sendPreviewEdit(edit: PreviewEdit): void {
    if (!this.previewOf || !this.remoteEditorActive) return
    if (edit.type === 'scrub') {
      this.ownScrubs.add(edit.id)
    } else if (edit.type === 'endScrub') {
      this.ownScrubs.delete(edit.id)
      this.ignoreEditsUntil =
        performance.now() + 2 * REMOTE_HISTORIC_SYNC_DEBOUNCE_MS
    }
    this._post('previewEdit', edit)
  }

  /** Selects the same in the window that owns the state. */
  sendPreviewSelection(selection: Array<Sheet | SheetObject>): void {
    if (!this.previewOf || !this.remoteEditorActive) return
    this._post('previewSelection', selectionPayload(selection))
  }

  private _applyPreviewEdit(studio: Studio, edit: PreviewEdit) {
    if (edit.type === 'transaction') {
      studio.transaction((api) => this._applyPreviewOps(edit.ops, api), {
        undoable: edit.undoable,
      })
      return
    }
    const scrub = this.previewScrubs.get(edit.id) ?? studio.scrub()
    if (edit.type === 'scrub') {
      this.previewScrubs.set(edit.id, scrub)
      scrub.capture((api) => this._applyPreviewOps(edit.ops, api))
      return
    }
    if (!this.previewScrubs.delete(edit.id)) return
    if (edit.commit) scrub.commit()
    else scrub.discard()
  }

  private _applyPreviewOps(
    ops: PreviewOp[],
    api: Pick<ITransactionPrivateApi, 'set'> &
      Partial<Pick<ITransactionPrivateApi, 'unset'>>,
  ) {
    for (const {sheet, key, path, value} of ops) {
      const obj = this.objects.get(`${sheet}_${key}`)
      // The page can have other objects and props at the preview's size.
      if (!obj || !getPropConfigByPath(obj.template.staticConfig, path)) {
        continue
      }
      const pointer = path.reduce(
        (p, k) => p[k],
        obj.propsP as $IntentionalAny,
      ) as Pointer<unknown>
      if (value === undefined) api.unset?.(pointer)
      else api.set(pointer, value)
    }
  }

  private _select(items: SelectionPayload['items']) {
    const selection = items.flatMap(({sheet, key}) => {
      const item =
        key === undefined
          ? this.sheets.get(sheet)
          : this.objects.get(`${sheet}_${key}`)
      return item ? [item] : []
    })
    if (items.length > 0 && selection.length === 0) return
    // Not through the public API: a preview would send it back.
    this.studio?.transaction(({stateEditors}) => {
      stateEditors.studio.historic.panels.outline.selection.set(selection)
    })
  }

  private _readHistoricSnapshotFromStudio():
    HistoricSnapshotPayload | undefined {
    if (!this.studio) return undefined

    const projectId = this.project.address.projectId
    const historic = this._readHistoric()
    if (!historic) return undefined

    const data: HistoricSnapshotPayload = {
      historic: JSON.parse(JSON.stringify(historic)),
    }
    const ahistoric = val(this.studio.atomP.ahistoric.coreByProject[projectId])
    if (ahistoric) {
      data.ahistoric = JSON.parse(JSON.stringify(ahistoric))
    }
    return data
  }

  private _broadcastHistoricSnapshot(options?: {
    force?: boolean
    targetId?: string
  }) {
    if (!this.channel) return

    const data = this._readHistoricSnapshotFromStudio()
    if (!data) return
    this.lastSentHistoric = this._readHistoric()

    const fingerprint = fingerprintHistoricSnapshot(data)
    if (
      !options?.force &&
      fingerprint === this.lastBroadcastHistoricFingerprint
    ) {
      return
    }

    // The other windows still need what was sent to only one of them.
    if (!options?.targetId) this.lastBroadcastHistoricFingerprint = fingerprint
    this._post('updateHistoric', data, options?.targetId)
  }

  private _attachEditorTimelinePositionSync(): void {
    this.editorTimelinePositionUnsub?.()
    this.editorTimelinePositionUnsub = undefined

    const sheet = this.activeSheet
    if (!sheet || !this.driving) return
    // Lite has no playhead.
    if (isBackstageLiteMode()) return

    const sequence = getEffectiveSequence(sheet)
    let lastPosition: number | undefined
    this.editorTimelinePositionUnsub = pointerToPrism(
      sequence.pointer.position,
    ).onChange(
      getCoreTicker(),
      (position) => {
        if (this.suppressTimelineBroadcast) return
        if (position === lastPosition) return
        lastPosition = position
        this._post('updateTimeline', {
          sheet: sheet.address.sheetId,
          position,
        })
      },
      false,
    )
  }

  private _applyHistoricSnapshot(
    historic: ProjectState_Historic,
    ahistoric?: ProjectAhistoricState,
  ) {
    if (!this.studio) return

    const projectId = this.project.address.projectId
    this.studio.transaction(({drafts}) => {
      drafts.historic.coreByProject[projectId] = historic
      if (ahistoric) {
        drafts.ahistoric.coreByProject[projectId] = ahistoric
      }
      drafts.ephemeral.coreByProject[projectId]!.loadingState = {
        type: 'loaded',
      }
    })
  }

  private _broadcastTimelineFromListener(sheet: ISheet, position: number) {
    if (
      this.isEditor ||
      !this.channel ||
      !this.remoteEditorActive ||
      this.suppressTimelineBroadcast
    ) {
      return
    }
    const registered = this.sheets.get(sheet.address.sheetId)
    if (!registered || registered.getSequenceMode() !== 'page') return

    this._post('updateTimeline', {sheet: sheet.address.sheetId, position})
  }

  private _postPageScrollMetrics() {
    if (!this.remoteEditorActive || !this.channel) return
    const ctx = getActivePageScrollContext()
    const axis = resolvePageScrollAxis(ctx)
    const maxScroll = getMaxScrollForPageScrollContext(ctx.scroller, axis)
    this._post('pageScrollMetrics', {maxScroll, axis})
  }

  private _attachListenerPageScrollMetricsBroadcast() {
    if (this.isEditor || !this.channel) return

    const broadcast = () => this._postPageScrollMetrics()
    this.broadcastPageScrollMetrics = broadcast

    const onScroll = () => broadcast()
    document.addEventListener('scroll', onScroll, {
      passive: true,
      capture: true,
    })
    const onResize = () => broadcast()
    window.addEventListener('resize', onResize)

    const ScrollTrigger = (
      globalThis as typeof globalThis & {
        ScrollTrigger?: {
          addEventListener?: (type: string, cb: () => void) => void
          removeEventListener?: (type: string, cb: () => void) => void
        }
      }
    ).ScrollTrigger
    ScrollTrigger?.addEventListener?.('refresh', broadcast)

    broadcast()

    this.listenerMetricsUnsubs.push(() => {
      document.removeEventListener('scroll', onScroll, {capture: true})
      window.removeEventListener('resize', onResize)
      ScrollTrigger?.removeEventListener?.('refresh', broadcast)
    })
  }

  private _handleIncoming(msg: BroadcastData) {
    if (!this._shouldHandleMessage(msg)) {
      return
    }

    switch (msg.event) {
      case 'editorHello': {
        if (this.isEditor) break
        if (this.previewOf) {
          this._post('previewHello', {})
          break
        }
        this.remoteEditorActive = true
        this.broadcastPageScrollMetrics?.()
        // Bootstrap remote Studio from main's project state (no duplicate DOM/GSAP).
        this._broadcastHistoricSnapshot({
          force: true,
          targetId: msg.senderId,
        })
        this._post(
          'showVariants',
          {variants: this._readVariants()},
          msg.senderId,
        )
        break
      }
      case 'previewHello': {
        if (!this.studio?.preview.connect(msg.senderId)) break
        this._broadcastHistoricSnapshot({force: true, targetId: msg.senderId})
        this._startDriving(this.studio)
        this._post(
          'showVariants',
          {variants: this._readVariants()},
          msg.senderId,
        )
        if (this.activeSheet) this._postTimeline(this.activeSheet, msg.senderId)
        break
      }
      case 'showVariants': {
        this._applyVariants((msg.data as VariantsPayload).variants)
        break
      }
      case 'pageVariants': {
        if (!this.driving) break
        this._followPageVariants((msg.data as VariantsPayload).variants)
        break
      }
      case 'previewEdit': {
        if (!this.studio || msg.senderId !== this.studio.preview.tabId) break
        this._applyPreviewEdit(this.studio, msg.data as PreviewEdit)
        break
      }
      case 'previewSelection': {
        if (msg.senderId !== this.studio?.preview.tabId) break
        this._select((msg.data as SelectionPayload).items)
        break
      }
      case 'setSelection': {
        const {items} = msg.data as SelectionPayload
        const selectedSheet = items.find(({key}) => key === undefined)?.sheet
        const sheet = selectedSheet && this.sheets.get(selectedSheet)
        if (sheet) this.activeSheet = sheet
        this._select(items)
        break
      }
      case 'updateSheetObject': {
        if (this.previewOf) break
        const obj = this.objects.get(msg.data.sheetObject)
        if (obj) obj.setRemoteOverride(msg.data.values as SerializableMap)
        break
      }
      case 'editPreviewObject': {
        // While something is dragged here, this window is the one ahead.
        if (this.ownScrubs.size > 0) break
        if (performance.now() < this.ignoreEditsUntil) break
        const obj = this.objects.get(msg.data.sheetObject)
        if (obj) obj.setRemoteOverride(msg.data.values as SerializableMap)
        break
      }
      case 'updateTimeline': {
        const sheet = this.sheets.get(msg.data.sheet)
        if (sheet) {
          this.activeSheet = sheet
          this.suppressTimelineBroadcast = true
          getEffectiveSequence(sheet).position = msg.data.position
          // Main window scroll drives the remote playhead; only the listener
          // window should move page scroll when applying a remote scrub.
          if (
            shouldSyncPageScrollWhenApplyingTimelineUpdate(
              this.isEditor,
              sheet.getSequenceMode(),
            )
          ) {
            syncPageScrollToSequencePosition(sheet.publicApi)
          }
          requestAnimationFrame(() => {
            this.suppressTimelineBroadcast = false
          })
        }
        break
      }
      case 'pageScrollMetrics': {
        if (!this.driving) break
        const previewId = this.studio?.preview.tabId
        if (previewId && msg.senderId !== previewId) break
        const {maxScroll, axis} = msg.data as {
          maxScroll: number
          axis: 'vertical' | 'horizontal'
        }
        setRemotePageScrollMetrics({maxScroll, axis})
        break
      }
      case 'highlightDomTarget': {
        if (this.isEditor || !this.remoteEditorActive) break
        const target = msg.data.target as RemoteDomHighlightTarget
        const element = resolveDomElementHighlightTarget(target)
        setRemoteDomElementHighlight(element)
        break
      }
      case 'clearDomHighlight': {
        if (this.isEditor || !this.remoteEditorActive) break
        setRemoteDomElementHighlight(null)
        break
      }
      case 'updateHistoric': {
        const {historic, ahistoric} = msg.data as HistoricSnapshotPayload
        if (historic) {
          this._applyHistoricSnapshot(historic, ahistoric)
        }
        if (this.previewOf) {
          for (const obj of this.objects.values()) {
            obj.setRemoteOverride({})
          }
          if (!this.remoteEditorActive) {
            this.remoteEditorActive = true
            this.broadcastPageScrollMetrics?.()
            this.pageVariantsReport?.schedule()
          }
        }
        break
      }
      case 'disconnect': {
        const {historic, ahistoric} = msg.data as HistoricSnapshotPayload
        if (historic) {
          this._applyHistoricSnapshot(historic, ahistoric)
        }
        for (const obj of this.objects.values()) {
          obj.setRemoteOverride({})
        }
        if (!this.isEditor) {
          this.remoteEditorActive = false
          setRemoteDomElementHighlight(null)
        } else {
          setRemotePageScrollMetrics(undefined)
        }
        break
      }
    }
  }
}

function fingerprintHistoricSnapshot(data: HistoricSnapshotPayload): string {
  return JSON.stringify(data)
}

/** The parts of `next` that differ from `prev`, or undefined if none do. */
function changedValues(
  prev: SerializableMap,
  next: SerializableMap,
): SerializableMap | undefined {
  let changed: SerializableMap | undefined
  for (const [key, value] of Object.entries(next)) {
    const before = prev[key]
    const change =
      isPlainObject(before) && isPlainObject(value)
        ? changedValues(before as SerializableMap, value as SerializableMap)
        : before === value
          ? undefined
          : value
    if (change !== undefined) (changed ??= {})[key] = change
  }
  return changed
}

function getEffectiveSequence(sheet: Sheet) {
  const variant = val(sheet.effectiveActiveSequenceVariantD)
  return sheet.getSequence(variant).publicApi
}
