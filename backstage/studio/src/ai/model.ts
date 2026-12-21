// Reading Studio state for the AI tools: tracks, sampled values, sequences.
// Reads see the live state, which includes the pending preview.

import {prism, val} from '@unseenco/backstage/dataverse'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import interpolationTripleAtPosition from '@unseenco/backstage/sequences/interpolationTripleAtPosition'
import {
  DEFAULT_SEQUENCE_VARIANT,
  pointerToSequenceTrackData,
} from '@unseenco/backstage/sequences/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage/sequences/sequenceVariants'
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
import {AiToolError} from './errors'
import {dotted} from './props'

const DEFAULT_VARIANT = DEFAULT_SEQUENCE_VARIANT as SequenceVariantId

export type TrackInfo = {
  trackId: SequenceTrackId
  trackVariant: SequenceVariantId
  /** Undefined for track types other than keyframes (GSAP clips). */
  keyframes: Keyframe[] | undefined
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

/** Every sequenced prop of an object, keyed by dotted path. */
export function getTracksOfObject(obj: SheetObject): Map<string, TrackInfo> {
  const out = new Map<string, TrackInfo>()
  const tracks = val(
    obj.template.getArrayOfValidSequenceTracks(DEFAULT_VARIANT),
  )
  for (const {pathToProp, trackId, trackVariant} of tracks) {
    const data = val(trackPointer(obj, trackId, trackVariant))
    out.set(dotted(pathToProp), {
      trackId,
      trackVariant,
      keyframes:
        data?.type === 'BasicKeyframedTrack' ? [...data.keyframes] : undefined,
    })
  }
  return out
}

export function getTrackOfProp(
  obj: SheetObject,
  path: ReadonlyArray<string>,
): TrackInfo | undefined {
  const encoded = encodePathToProp([...path])
  const tracks = val(
    obj.template.getArrayOfValidSequenceTracks(DEFAULT_VARIANT),
  )
  const t = tracks.find((t) => encodePathToProp(t.pathToProp) === encoded)
  if (!t) return undefined
  const data = val(trackPointer(obj, t.trackId, t.trackVariant))
  return {
    trackId: t.trackId,
    trackVariant: t.trackVariant,
    keyframes:
      data?.type === 'BasicKeyframedTrack' ? [...data.keyframes] : undefined,
  }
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
      `"${dotted(
        path,
      )}" is driven by a GSAP clip, which these tools don't edit`,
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
  const track = getTrackOfProp(obj, path)
  if (!track || !track.keyframes || track.keyframes.length === 0) {
    return currentValue(obj, path)
  }
  if (conf.type === 'compound' || conf.type === 'enum') {
    return currentValue(obj, path)
  }
  const timeD = prism(() => time)
  const triple = val(
    interpolationTripleAtPosition(
      obj._internalUtilCtx,
      trackPointer(obj, track.trackId, track.trackVariant),
      timeD,
    ),
  )
  if (!triple) return currentValue(obj, path)
  const deserialize = conf.deserializeAndSanitize as (v: unknown) => unknown
  const left = deserialize(triple.left) ?? conf.default
  if (triple.right === undefined) return left
  const right = deserialize(triple.right) ?? conf.default
  const interpolate = conf.interpolate as (
    l: unknown,
    r: unknown,
    p: number,
  ) => unknown
  return interpolate(left, right, triple.progression)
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
    variant: getStudioActiveSequenceVariant(sheet.address),
  }
}

/**
 * The tools edit the default sequence variant only. Refuse when Studio shows
 * another variant, so the person sees every edit.
 */
export function assertEditableSheet(sheet: Sheet): void {
  const variant = getStudioActiveSequenceVariant(sheet.address)
  if (variant !== DEFAULT_VARIANT) {
    throw new AiToolError(
      'UNSUPPORTED',
      `Studio is showing sequence variant "${variant}" of sheet "${sheet.address.sheetId}"; these tools edit the default variant only`,
      {hint: 'Ask the person to switch the sheet back to its default variant.'},
    )
  }
}
