import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'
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
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {pointerToPrism, val} from '@unseenco/backstage/dataverse'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'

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

export type SequenceSyncEvent =
  | 'updateTimeline'
  | 'pageScrollMetrics'
  | 'highlightDomTarget'
  | 'clearDomHighlight'

/** What {@link RemoteSequenceSync} needs of the `RemoteSync` it belongs to. */
type Host = {
  readonly isEditor: boolean
  isConnected(): boolean
  isDriving(): boolean
  isRemoteEditorActive(): boolean
  /** Tab id of this window's preview, if it has one. */
  getPreviewId(): string | undefined
  getSheet(sheetId: string): Sheet | undefined
  post(event: SequenceSyncEvent, data: unknown, targetId?: string): void
}

/**
 * The part of `RemoteSync` that only sequences need: the playhead, the page
 * scroll that drives it, and the highlight of a GSAP clip's page elements.
 * Not in Lite.
 */
export default class RemoteSequenceSync {
  private activeSheet: Sheet | undefined
  private suppressTimelineBroadcast = false
  private listenerUnsubs: Array<() => void> = []
  private positionUnsub: (() => void) | undefined
  private broadcastPageScrollMetrics: (() => void) | undefined

  constructor(private readonly host: Host) {}

  /** Called once the channel is open. */
  connect(): void {
    if (this.host.isEditor) return
    this.listenerUnsubs.push(
      onPageScrollDrivenSequencePosition((sheet, position) => {
        this._broadcastTimelineFromListener(sheet, position)
      }),
    )
  }

  dispose(): void {
    for (const unsub of this.listenerUnsubs) {
      unsub()
    }
    this.listenerUnsubs = []
  }

  /** The editor shows this sheet's sequence now. */
  showSheet(sheet: Sheet, sendToPreview: boolean): void {
    if (sheet === this.activeSheet) return
    this.activeSheet = sheet
    this.startDriving()
    const previewId = this.host.getPreviewId()
    if (previewId && sendToPreview) this.postActiveTimeline(previewId)
  }

  setActiveSheet(sheet: Sheet): void {
    this.activeSheet = sheet
  }

  forgetSheet(sheet: Sheet): void {
    if (this.activeSheet === sheet) this.activeSheet = undefined
  }

  /** Sends the playhead of the active sheet whenever it moves. */
  startDriving(): void {
    this.stopDriving()

    const sheet = this.activeSheet
    if (!sheet || !this.host.isDriving()) return

    const sequence = getEffectiveSequence(sheet)
    let lastPosition: number | undefined
    this.positionUnsub = pointerToPrism(sequence.pointer.position).onChange(
      getCoreTicker(),
      (position) => {
        if (this.suppressTimelineBroadcast) return
        if (position === lastPosition) return
        lastPosition = position
        this.host.post('updateTimeline', {
          sheet: sheet.address.sheetId,
          position,
        })
      },
      false,
    )
  }

  stopDriving(): void {
    this.positionUnsub?.()
    this.positionUnsub = undefined
  }

  onVariantsSent(variants: Record<string, SequenceVariantId>): void {
    const sheet = this.activeSheet
    if (!sheet || !(sheet.address.sheetId in variants)) return
    // Each variant has its own sequence, with its own playhead. In page mode
    // the page's scroll position is the playhead, and stays where it is.
    this.startDriving()
    if (sheet.getSequenceMode() !== 'page') this.postActiveTimeline()
  }

  postActiveTimeline(targetId?: string): void {
    const sheet = this.activeSheet
    if (!sheet) return
    this.host.post(
      'updateTimeline',
      {
        sheet: sheet.address.sheetId,
        position: getEffectiveSequence(sheet).position,
      },
      targetId,
    )
  }

  private _broadcastTimelineFromListener(sheet: ISheet, position: number) {
    if (
      this.host.isEditor ||
      !this.host.isConnected() ||
      !this.host.isRemoteEditorActive() ||
      this.suppressTimelineBroadcast
    ) {
      return
    }
    const registered = this.host.getSheet(sheet.address.sheetId)
    if (!registered || registered.getSequenceMode() !== 'page') return

    this.host.post('updateTimeline', {sheet: sheet.address.sheetId, position})
  }

  /** Tells the remote editor how far the page scrolls, if there is one. */
  postPageScrollMetrics(): void {
    this.broadcastPageScrollMetrics?.()
  }

  private _postPageScrollMetrics() {
    if (!this.host.isRemoteEditorActive() || !this.host.isConnected()) return
    const ctx = getActivePageScrollContext()
    const axis = resolvePageScrollAxis(ctx)
    const maxScroll = getMaxScrollForPageScrollContext(ctx.scroller, axis)
    this.host.post('pageScrollMetrics', {maxScroll, axis})
  }

  attachPageScrollMetricsBroadcast(): void {
    if (this.host.isEditor || !this.host.isConnected()) return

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

    this.listenerUnsubs.push(() => {
      document.removeEventListener('scroll', onScroll, {capture: true})
      window.removeEventListener('resize', onResize)
      ScrollTrigger?.removeEventListener?.('refresh', broadcast)
    })
  }

  forgetPageScrollMetrics(): void {
    setRemotePageScrollMetrics(undefined)
  }

  clearDomHighlight(): void {
    setRemoteDomElementHighlight(null)
  }

  handleIncoming(event: SequenceSyncEvent, data: any, senderId: string): void {
    switch (event) {
      case 'updateTimeline': {
        const sheet = this.host.getSheet(data.sheet)
        if (sheet) {
          this.activeSheet = sheet
          this.suppressTimelineBroadcast = true
          getEffectiveSequence(sheet).position = data.position
          // Main window scroll drives the remote playhead; only the listener
          // window should move page scroll when applying a remote scrub.
          if (
            shouldSyncPageScrollWhenApplyingTimelineUpdate(
              this.host.isEditor,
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
        if (!this.host.isDriving()) break
        const previewId = this.host.getPreviewId()
        if (previewId && senderId !== previewId) break
        const {maxScroll, axis} = data as {
          maxScroll: number
          axis: 'vertical' | 'horizontal'
        }
        setRemotePageScrollMetrics({maxScroll, axis})
        break
      }
      case 'highlightDomTarget': {
        if (this.host.isEditor || !this.host.isRemoteEditorActive()) break
        const target = data.target as RemoteDomHighlightTarget
        const element = resolveDomElementHighlightTarget(target)
        setRemoteDomElementHighlight(element)
        break
      }
      case 'clearDomHighlight': {
        if (this.host.isEditor || !this.host.isRemoteEditorActive()) break
        this.clearDomHighlight()
        break
      }
    }
  }
}

function getEffectiveSequence(sheet: Sheet) {
  const variant = val(sheet.effectiveActiveSequenceVariantD)
  return sheet.getSequence(variant).publicApi
}
