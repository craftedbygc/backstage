import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {
  attachGsapSequenceBridge,
  rebindGsapSequenceBridge,
} from '@unseenco/backstage/gsap/attachGsapSequenceBridge'
import type {ScrollDriver} from '@unseenco/backstage/sheets/attachSheetScrollDriver'
import {
  attachSheetScrollDriver,
  createNativeDocumentScrollDriver,
} from '@unseenco/backstage/sheets/attachSheetScrollDriver'
import type Sheet from './Sheet'

function subscribeEffectiveVariantRuntimeSync(host: Sheet): void {
  if (host._effectiveVariantRuntimeSyncDisposer) return
  host._effectiveVariantRuntimeSyncDisposer =
    host.effectiveActiveSequenceVariantD.onChange(
      getCoreTicker(),
      () => {
        syncPageScrollDriverForSheet(host)
        reattachGsapBridgeForSheet(host)
      },
      false,
    )
}

function unsubscribeEffectiveVariantRuntimeSync(host: Sheet): void {
  host._effectiveVariantRuntimeSyncDisposer?.()
  host._effectiveVariantRuntimeSyncDisposer = undefined
}

export function syncPageScrollDriverForSheet(host: Sheet): void {
  host._pageScrollDisposer?.()
  host._pageScrollDisposer = undefined
  if (host.getSequenceMode() === 'page') {
    const driver =
      host._customPageScrollDriver ?? createNativeDocumentScrollDriver()
    host._pageScrollDisposer = attachSheetScrollDriver(host.publicApi, driver)
    subscribeEffectiveVariantRuntimeSync(host)
  }
}

export function reattachGsapBridgeForSheet(host: Sheet): void {
  rebindGsapSequenceBridge(host.publicApi)
}

export function enableGsapSequenceBridgeForSheet(host: Sheet): void {
  if (host._gsapBridgeDisposer) return
  host._gsapBridgeDisposer = attachGsapSequenceBridge(host.publicApi)
  syncPageScrollDriverForSheet(host)
  subscribeEffectiveVariantRuntimeSync(host)
}

/** Same bridge as GSAP's: it drives every library's registered animations. */
export function enableAnimeSequenceBridgeForSheet(host: Sheet): void {
  if (host._animeBridgeDisposer) return
  host._animeBridgeDisposer = attachGsapSequenceBridge(host.publicApi)
  syncPageScrollDriverForSheet(host)
  subscribeEffectiveVariantRuntimeSync(host)
}

export function disposeRuntimeIntegrationsForSheet(host: Sheet): void {
  unsubscribeEffectiveVariantRuntimeSync(host)
  host._pageScrollDisposer?.()
  host._pageScrollDisposer = undefined
  host._gsapBridgeDisposer?.()
  host._gsapBridgeDisposer = undefined
  host._animeBridgeDisposer?.()
  host._animeBridgeDisposer = undefined
}

export function setPageScrollDriverForSheet(
  host: Sheet,
  driver: ScrollDriver | undefined,
): void {
  host._customPageScrollDriver = driver
  syncPageScrollDriverForSheet(host)
}
