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

type Attachment = {refs: number; detach: () => void}

const attachments = new WeakMap<object, Attachment>()

function subscribeToEffectiveSequence(sheet: ISheet): () => void {
  const sequence = getEffectiveSequence(sheet)
  const sheetAddress = privateAPI(sheet).address
  return subscribeGsapClipSyncAtPlayhead({
    pointer: sequence.pointer,
    getGsapClipTimings: () =>
      buildGsapClipTimingsFromSequence(sheetAddress, sequence.getGsapClips()),
  })
}

/**
 * Moves the sheet's bridge, if any, onto its current effective sequence (after
 * the sequence mode or active variant changed). Every holder keeps its claim.
 */
export function rebindGsapSequenceBridge(sheet: ISheet): void {
  const attachment = attachments.get(privateAPI(sheet))
  if (!attachment) return
  attachment.detach()
  attachment.detach = subscribeToEffectiveSequence(sheet)
}

/**
 * Drives the animations registered on a sheet (GSAP via `registerGsapAnimation` from
 * `@unseenco/backstage/gsap`, Anime.js via `registerAnimeAnimation`) from that
 * sheet's sequence playhead. Safe to call more than once per sheet, for example
 * once from each library package: the sheet gets one bridge, kept until every
 * caller has disposed. `getProject(...).sheet(id, {gsap: true})` and
 * `{animejs: true}` do this for you.
 *
 * @param sheet - The sheet whose sequence should drive its registered animations.
 * @returns Disposer: call it to detach this caller. The bridge stays while another caller still holds it.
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
 * See https://backstage.unseen.co/docs/guide/integrations/gsap
 */
export function attachGsapSequenceBridge(sheet: ISheet): () => void {
  const host = privateAPI(sheet)
  let attachment = attachments.get(host)
  if (!attachment) {
    attachment = {refs: 0, detach: subscribeToEffectiveSequence(sheet)}
    attachments.set(host, attachment)
  }
  attachment.refs++

  const held = attachment
  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    if (--held.refs > 0) return
    held.detach()
    attachments.delete(host)
  }
}
