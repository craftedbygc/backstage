// Reading Studio state for the AI tools: tracks, sampled values, sequences.
// Reads see the live state, which includes the pending preview.

import {val} from '@unseenco/backstage/dataverse'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {
  GsapClipTrack,
  Keyframe,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {listGsapClipTrackIdsOnSequence} from '@unseenco/backstage-shared/gsap/gsapClipOnSequence'
import createKeyframedTrackReader from '@unseenco/backstage-shared/sequence/readKeyframedTrack'
import {
  isObjectAssignedToSequenceVariant,
  pointerToSequenceTrackData,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {
  readValueWithClips,
  withoutAddedByClips,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {AiToolError} from './errors'
import {dotted} from './props'

type TrackInfo = {
  trackId: SequenceTrackId
  trackVariant: SequenceVariantId
  /** Undefined for track types other than keyframes (GSAP and Anime.js clips). */
  keyframes: Keyframe[] | undefined
  /** Which library drives the track, when it is a clip rather than keyframes. */
  clipLibrary?: 'gsap' | 'animejs'
}

function clipLibraryOf(data: {type: string; library?: 'animejs'} | undefined) {
  return data?.type === 'GsapClipTrack' ? (data.library ?? 'gsap') : undefined
}

function trackPointer(
  obj: SheetObject,
  trackId: SequenceTrackId,
  trackVariant: SequenceVariantId,
) {
  return pointerToSequenceTrackData(
    obj.template.project.pointers.historic.sheetsById[obj.address.sheetId],
    trackVariant,
    obj.address.objectKey,
    trackId,
  )
}

/**
 * The sequence variant Studio shows, which all the tools read and edit. It is
 * `default` if the page no longer declares the one Studio remembers.
 */
export const shownVariant = (sheet: Sheet): SequenceVariantId =>
  getStudioActiveSequenceVariant(sheet.address)

/** The variants the page declares; one, `default`, if it declares none. */
export const variantsOf = (sheet: Sheet): SequenceVariantId[] =>
  sheet.template.getSequenceVariants()

/** Whether the variant has its own version of the object. */
export const isInVariant = (
  obj: SheetObject,
  variant: SequenceVariantId,
): boolean =>
  isObjectAssignedToSequenceVariant(
    val(obj.template.project.pointers.historic.sheetsById[obj.address.sheetId]),
    variant,
    obj.address.objectKey,
  )

/**
 * Every sequenced prop of an object, keyed by dotted path. None in Studio
 * Lite, which ignores the tracks a state made in full Studio can still have.
 */
export function getTracksOfObject(obj: SheetObject): Map<string, TrackInfo> {
  const out = new Map<string, TrackInfo>()
  if (!isBackstageLiteStudio()) {
    const tracks = val(
      obj.template.getArrayOfValidSequenceTracks(shownVariant(obj.sheet)),
    )
    for (const {pathToProp, trackId, trackVariant} of tracks) {
      const data = val(trackPointer(obj, trackId, trackVariant))
      out.set(dotted(pathToProp), {
        trackId,
        trackVariant,
        keyframes:
          data?.type === 'BasicKeyframedTrack'
            ? [...data.keyframes]
            : undefined,
        clipLibrary: clipLibraryOf(data),
      })
    }
  }
  return out
}

export function getTrackOfProp(
  obj: SheetObject,
  path: ReadonlyArray<string>,
): TrackInfo | undefined {
  const encoded = encodePathToProp([...path])
  const tracks = val(
    obj.template.getArrayOfValidSequenceTracks(shownVariant(obj.sheet)),
  )
  const t = tracks.find((t) => encodePathToProp(t.pathToProp) === encoded)
  if (!t) return undefined
  const data = val(trackPointer(obj, t.trackId, t.trackVariant))
  return {
    trackId: t.trackId,
    trackVariant: t.trackVariant,
    keyframes:
      data?.type === 'BasicKeyframedTrack' ? [...data.keyframes] : undefined,
    clipLibrary: clipLibraryOf(data),
  }
}

/**
 * The clips playing an object's animation, when the object stands for a GSAP or
 * Anime.js animation, in the variant Studio shows. They are not tied to a prop.
 */
export function getClipsOfObject(
  obj: SheetObject,
): Array<{trackId: SequenceTrackId; clip: GsapClipTrack}> {
  if (isBackstageLiteStudio()) return []
  const sheetP =
    obj.template.project.pointers.historic.sheetsById[obj.address.sheetId]
  const variant = shownVariant(obj.sheet)
  return listGsapClipTrackIdsOnSequence(
    val(sheetP),
    obj.address.objectKey,
    variant,
  ).flatMap((trackId) => {
    const clip = val(trackPointer(obj, trackId, variant))
    return clip?.type === 'GsapClipTrack' ? [{trackId, clip}] : []
  })
}

/** The keyframes of a prop, or a NOT_ANIMATED error. */
export function requireKeyframes(
  obj: SheetObject,
  path: ReadonlyArray<string>,
  argPath = 'propPath',
): Keyframe[] {
  const track = getTrackOfProp(obj, path)
  if (!track) {
    throw new AiToolError('NOT_ANIMATED', `"${dotted(path)}" is not animated`, {
      path: argPath,
      hint: 'Use animateProp to animate it, or setStatic.',
    })
  }
  if (!track.keyframes) {
    throw new AiToolError(
      'UNSUPPORTED',
      `"${dotted(path)}" is driven by ${
        track.clipLibrary === 'animejs' ? 'an Anime.js' : 'a GSAP'
      } clip, which these tools don't edit`,
      {path: argPath},
    )
  }
  return track.keyframes
}

/** The current value of a prop (at the playhead), including the preview. */
export function currentValue(
  obj: SheetObject,
  path: ReadonlyArray<string>,
): unknown {
  return val(pointerDeep(obj.propsP as $IntentionalAny, [...path]))
}

/**
 * The value of a prop at a time, computed with core's interpolation, without
 * moving the playhead.
 */
export function sampleValue(
  obj: SheetObject,
  path: ReadonlyArray<string>,
  conf: PropTypeConfig,
  time: number,
): unknown {
  if (conf.type === 'enum') return currentValue(obj, path)
  if (conf.type === 'compound') {
    return Object.fromEntries(
      Object.entries(conf.props as Record<string, PropTypeConfig>).map(
        ([key, child]) => [key, sampleValue(obj, [...path, key], child, time)],
      ),
    )
  }
  const variant = shownVariant(obj.sheet)
  const pathToProp = [...path]
  return readValueWithClips(obj, pathToProp, variant, time, () => {
    const track = getTrackOfProp(obj, path)
    return track?.keyframes?.length
      ? createKeyframedTrackReader(conf)(track.keyframes, time)
      : withoutAddedByClips(
          obj,
          pathToProp,
          variant,
          getStudioSequence(obj.sheet).position,
          currentValue(obj, path),
        )
  })
}

/**
 * What the read tools say about a sheet's sequence; Studio Lite has none. With
 * more than one variant, `variants` lists them.
 */
export function sequenceField(sheet: Sheet): (
  {sequence: ReturnType<typeof sequenceInfo>} | {variant: string}
) & {
  variants?: string[]
} {
  const variants = variantsOf(sheet)
  return {
    ...(isBackstageLiteStudio()
      ? {variant: shownVariant(sheet)}
      : {sequence: sequenceInfo(sheet)}),
    ...(variants.length > 1 && {variants: [...variants]}),
  }
}

export function sequenceInfo(sheet: Sheet): {
  length: number
  position: number
  mode: string
  variant: string
} {
  const seq = getStudioSequence(sheet)
  return {
    length: seq.length,
    position: Math.round(seq.position * 1000) / 1000,
    mode: val(sheet.sequenceModeP),
    variant: shownVariant(sheet),
  }
}
