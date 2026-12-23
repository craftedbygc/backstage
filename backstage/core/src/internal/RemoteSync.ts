import type Project from '@unseenco/backstage/projects/Project'
import type {
  ProjectAhistoricState,
  ProjectState_Historic,
} from '@unseenco/backstage/projects/store/storeTypes'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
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
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {pointerToPrism, val} from '@unseenco/backstage/dataverse'
import type {SerializableMap} from '@unseenco/backstage-shared/utils/types'
import {createDebouncedCallback} from './createDebouncedCallback'
import type {DebouncedCallback} from './createDebouncedCallback'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SheetId} from '@unseenco/backstage-shared/utils/ids'
import {
  isPreviewWindow,
  isRemoteEditorWindow,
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
export const REMOTE_SYNC_PROTOCOL_VERSION = 1

/**
 * When applying an incoming `updateTimeline` message, only the main (listener)
 * window should move page scroll; the remote editor only updates playhead position.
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
  | 'setSheet'
  | 'setSheetObject'
  | 'updateSheetObject'
  | 'updateTimeline'
  | 'pageScrollMetrics'
  | 'highlightDomTarget'
  | 'clearDomHighlight'
  | 'updateHistoric'
  | 'showVariants'
  | 'pageVariants'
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

/** Variant by sheet id. */
type VariantsPayload = {variants: Record<string, SequenceVariantId>}

/**
 * Mirrors this project's sheet objects, selection, and sequence position
 * across browser windows/tabs over a per-project `BroadcastChannel`, so that
 * a "remote editor" window (see `isRemoteEditorWindow()`) can drive every
 * other window's `sheet.object(...)` values with no app code changes.
 *
 * A preview window (see `isPreviewWindow()`) is a listener that takes all its
 * state from the editor and never sends its own, except the variants its page
 * picked, which the editor then shows.
 *
 * Every `Project` owns exactly one of these. The `BroadcastChannel` is created
 * lazily when the project attaches to Studio (not in Node or before Studio loads).
 */
export default class RemoteSync {
  private readonly isEditor = isRemoteEditorWindow()
  private readonly isPreview = isPreviewWindow()
  private channel: BroadcastChannel | undefined
  private channelReady = false
  private readonly sheets = new Map<string, Sheet>()
  private readonly objects = new Map<string, SheetObject>()
  private readonly objectUnsubs = new Map<string, () => void>()
  private studio: Studio | undefined
  private activeSheet: Sheet | undefined
  private historicSyncDebounce: DebouncedCallback | undefined
  private lastBroadcastHistoricFingerprint: string | undefined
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

    for (const unsub of this.historicSyncUnsubs) {
      unsub()
    }
    this.historicSyncUnsubs = []

    this.selectionUnsub?.()
    this.selectionUnsub = undefined

    for (const unsub of this.variantUnsubs) {
      unsub()
    }
    this.variantUnsubs = []

    for (const unsub of this.pageVariantUnsubs.values()) {
      unsub()
    }
    this.pageVariantUnsubs.clear()
    this.pageVariantsReport?.cancel()

    this.historicSyncDebounce?.cancel?.()
    this.historicSyncDebounce = undefined

    this.editorTimelinePositionUnsub?.()
    this.editorTimelinePositionUnsub = undefined

    for (const unsub of this.objectUnsubs.values()) {
      unsub()
    }
    this.objectUnsubs.clear()

    this.channel?.close()
    this.channel = undefined
  }

  private _shouldHandleMessage(msg: BroadcastData): boolean {
    if (msg.protocolVersion !== REMOTE_SYNC_PROTOCOL_VERSION) {
      return false
    }
    const tabId = getBackstageWindowTabId()
    if (msg.targetId && msg.targetId !== tabId) {
      return false
    }
    return true
  }

  private _post(
    event: BroadcastDataEvent,
    data: unknown,
    targetId?: string,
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

    if (this.isEditor && this.channel) {
      this._attachEditorObjectBroadcast(obj)
    }
  }

  private _attachEditorObjectBroadcast(obj: SheetObject) {
    const channel = this.channel
    if (!channel) return
    const id = `${obj.address.sheetId}_${obj.address.objectKey}`
    if (this.objectUnsubs.has(id)) return

    const unsubscribe = obj.onFinalValueChange((values) => {
      this._post('updateSheetObject', {
        sheetObject: id,
        values: JSON.parse(JSON.stringify(values)),
      })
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

  attachStudio(studio: Studio) {
    this.studio = studio
    const channel = this._ensureChannel()
    if (!channel) return

    if (this.isEditor) {
      for (const obj of this.objects.values()) {
        this._attachEditorObjectBroadcast(obj)
      }
    }

    if (!this.isEditor) {
      this._attachListenerPageScrollMetricsBroadcast()
      if (this.isPreview) this._attachPreview()
      return
    }

    const openerTabId = parseRemoteEditorOpenerTabId()
    this._post('editorHello', {}, openerTabId)
    const projectId = this.project.address.projectId

    this.selectionUnsub = studio.publicApi.onSelectionChange((selection) => {
      for (const item of selection) {
        if (item.address.projectId !== projectId) continue

        if (item.type === 'Backstage_Sheet_PublicAPI') {
          const sheet = this.sheets.get(item.address.sheetId)
          this.activeSheet = sheet
          this._attachEditorTimelinePositionSync()
          this._post('setSheet', {sheet: item.address.sheetId})
        } else if (item.type === 'Backstage_SheetObject_PublicAPI') {
          const sheet = this.sheets.get(item.address.sheetId)
          this.activeSheet = sheet
          this._attachEditorTimelinePositionSync()
          this._post('setSheetObject', {
            sheet: item.address.sheetId,
            key: item.address.objectKey,
          })
        }
      }
    })

    this._attachEditorTimelinePositionSync()
    this._attachEditorVariantSync(studio)

    this.historicSyncDebounce = createDebouncedCallback(() => {
      this._broadcastHistoricSnapshot()
    }, REMOTE_HISTORIC_SYNC_DEBOUNCE_MS)

    const scheduleHistoricSync = () => {
      this.historicSyncDebounce?.schedule()
    }

    void studio.initialized.then(() => {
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
    this.variantUnsubs.push(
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
      if (this.studio.getShownVariant(sheet.address) === variant) continue
      this.studio.showVariant(sheet.address, variant)
    }
  }

  private _readHistoricSnapshotFromStudio():
    HistoricSnapshotPayload | undefined {
    if (!this.studio) return undefined

    const projectId = this.project.address.projectId
    const historic = val(this.studio.atomP.historic.coreByProject[projectId])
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
    if (!sheet || !this.isEditor) return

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
        if (this.isPreview) {
          this._post('previewHello', {}, msg.senderId)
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
        if (!this.isEditor) break
        this._broadcastHistoricSnapshot({force: true, targetId: msg.senderId})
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
        if (!this.isEditor) break
        this._followPageVariants((msg.data as VariantsPayload).variants)
        break
      }
      case 'setSheet': {
        const sheet = this.sheets.get(msg.data.sheet)
        if (sheet && this.studio) {
          this.activeSheet = sheet
          this.studio.publicApi.setSelection([sheet.publicApi])
        }
        break
      }
      case 'setSheetObject': {
        const obj = this.objects.get(`${msg.data.sheet}_${msg.data.key}`)
        if (obj && this.studio) {
          this.studio.publicApi.setSelection([obj.publicApi])
        }
        break
      }
      case 'updateSheetObject': {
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
        if (!this.isEditor) break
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
        if (this.isPreview && !this.remoteEditorActive) {
          this.remoteEditorActive = true
          this.broadcastPageScrollMetrics?.()
          this.pageVariantsReport?.schedule()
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

function getEffectiveSequence(sheet: Sheet) {
  const variant = val(sheet.effectiveActiveSequenceVariantD)
  return sheet.getSequence(variant).publicApi
}
