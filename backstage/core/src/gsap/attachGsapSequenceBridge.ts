import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type {ISheet} from '@unseenco/backstage/sheets/BackstageSheet'
import type {ISequence} from '@unseenco/backstage/sequences/BackstageSequence'
import {val} from '@unseenco/backstage/dataverse'
import {buildGsapClipTimingsFromSequence} from '@unseenco/backstage-shared/gsap/buildGsapClipTimingsFromSequence'
import {subscribeGsapClipSyncAtPlayhead} from '@unseenco/backstage-shared/gsap/subscribeGsapClipSyncAtPlayhead'

function getEffectiveSequence(sheet: ISheet): ISequence {
  const host = privateAPI(sheet)
  const variant = val(host.effectiveActiveSequenceVariantD)
  return host.getSequence(variant).publicApi
}

/**
 * Drives the GSAP animations registered on a sheet (via `registerGsapAnimation` from
 * `@unseenco/backstage/gsap`) from that sheet's sequence playhead. Call once per sheet.
 * `getProject(...).sheet(id, {gsap: true})` does this for you.
 *
 * @param sheet - The sheet whose sequence should drive its registered GSAP animations.
 * @returns Disposer: call it to detach the bridge.
 *
 * @example
 * ```ts
 * import {getProject} from '@unseenco/backstage'
 * import {attachGsapSequenceBridge, registerGsapAnimation} from '@unseenco/backstage/gsap'
 *
 * const sheet = getProject('My project').sheet('Main')
 * attachGsapSequenceBridge(sheet)
 * registerGsapAnimation(gsap.to('.box', {x: 100, duration: 1, paused: true}), sheet, {
 *   label: 'Box move',
 * })
 * ```
 *
 * See https://backstage.unseen.co/docs/guide/extensions/gsap
 */
export function attachGsapSequenceBridge(sheet: ISheet): () => void {
  const sequence = getEffectiveSequence(sheet)
  const sheetAddress = privateAPI(sheet).address

  return subscribeGsapClipSyncAtPlayhead({
    pointer: sequence.pointer,
    getGsapClipTimings: () =>
      buildGsapClipTimingsFromSequence(sheetAddress, sequence.getGsapClips()),
  })
}
