/**
 * Animation clips (`SequenceClipTrack`): where they are, what they play and how
 * their time runs. Pure functions of the saved state, used by core to play them
 * and by Studio to edit them.
 */
import type {
  BasicKeyframedTrack,
  HistoricPositionalSequence,
  SequenceClipSource,
  SequenceClipTrack,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  PathToProp,
  PathToProp_Encoded,
} from '@unseenco/backstage-shared/utils/addresses'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import {isBasicKeyframedTrack, isSequenceClipTrack} from './trackData'
import {
  DEFAULT_SEQUENCE_VARIANT,
  getSequenceStateFromSheet,
  isObjectAssignedToSequenceVariant,
  mergeSequenceTrackMaps,
} from './sequenceVariants'
import type {SequenceVariantId} from './sequenceVariants'

type ObjectTracks = NonNullable<
  HistoricPositionalSequence['tracksByObject'][ObjectAddressKey]
>

export type SequenceClip = {
  trackId: SequenceTrackId
  /** The variant whose sequence the clip is saved in. */
  trackVariant: SequenceVariantId
  clip: SequenceClipTrack
}

function tracksOf(
  sheetState: SheetState_Historic | undefined,
  variant: SequenceVariantId,
  objectKey: ObjectAddressKey,
): ObjectTracks | undefined {
  return getSequenceStateFromSheet(sheetState, variant)?.tracksByObject[
    objectKey
  ]
}

function clipsIn(
  tracks: ObjectTracks | undefined,
  trackVariant: SequenceVariantId,
): SequenceClip[] {
  const clips: SequenceClip[] = []
  for (const [trackId, track] of Object.entries(tracks?.trackData ?? {})) {
    if (track && isSequenceClipTrack(track)) {
      clips.push({
        trackId: trackId as SequenceTrackId,
        trackVariant,
        clip: track,
      })
    }
  }
  return clips
}

/**
 * The clips that play on an object in a variant, by start. A variant uses the
 * default one's clips until the object is overridden in it.
 */
export function listSequenceClips(
  sheetState: SheetState_Historic | undefined,
  variant: SequenceVariantId,
  objectKey: ObjectAddressKey,
): SequenceClip[] {
  const clipsOf = (v: SequenceVariantId) =>
    clipsIn(tracksOf(sheetState, v, objectKey), v)

  let clips: SequenceClip[] = []
  if (
    variant !== DEFAULT_SEQUENCE_VARIANT &&
    !isSheetPropsObjectKey(objectKey)
  ) {
    clips = clipsOf(variant)
    if (
      clips.length === 0 &&
      isObjectAssignedToSequenceVariant(sheetState, variant, objectKey)
    ) {
      return clips
    }
  }
  if (clips.length === 0) clips = clipsOf(DEFAULT_SEQUENCE_VARIANT)

  // The id settles which of two clips with the same start is on top.
  return clips.length < 2
    ? clips
    : clips.sort(
        (a, b) =>
          a.clip.start - b.clip.start || (a.trackId < b.trackId ? -1 : 1),
      )
}

export type SequenceClipSourceTrack = {
  encodedPath: PathToProp_Encoded
  path: PathToProp
  track: BasicKeyframedTrack
}

/**
 * The keyframed tracks a clip plays: the ones its source has in the clip's
 * variant, with those it inherits from the default one. Clips on the source are
 * left out, so clips never nest. Empty when the source is missing.
 */
export function listSequenceClipSourceTracks(
  sheetState: SheetState_Historic | undefined,
  source: Pick<SequenceClipSource, 'objectKey' | 'variant'>,
): SequenceClipSourceTrack[] {
  const variant = source.variant ?? DEFAULT_SEQUENCE_VARIANT
  const own = tracksOf(sheetState, variant, source.objectKey)
  const inherited =
    variant === DEFAULT_SEQUENCE_VARIANT
      ? own
      : tracksOf(sheetState, DEFAULT_SEQUENCE_VARIANT, source.objectKey)

  const result: SequenceClipSourceTrack[] = []
  for (const [encoded, effective] of Object.entries(
    mergeSequenceTrackMaps(
      inherited?.trackIdByPropPath,
      own?.trackIdByPropPath,
      variant,
    ),
  )) {
    const encodedPath = encoded as PathToProp_Encoded
    if (!effective) continue
    if (
      variant !== DEFAULT_SEQUENCE_VARIANT &&
      own?.unsequencedPropPaths?.includes(encodedPath)
    ) {
      continue
    }
    const tracks =
      effective.trackVariant === DEFAULT_SEQUENCE_VARIANT ? inherited : own
    const track = tracks?.trackData[effective.trackId]
    if (!track || !isBasicKeyframedTrack(track) || !track.keyframes.length) {
      continue
    }
    try {
      result.push({encodedPath, path: JSON.parse(encoded), track})
    } catch {
      // Not a prop path.
    }
  }
  return result
}

/** The part of the source's sequence a clip plays, in the source's units. */
export type SequenceClipRange = {from: number; to: number}

/** Where the first and last keyframes of a source are. */
export function sequenceClipSourceExtent(
  tracks: ReadonlyArray<Pick<SequenceClipSourceTrack, 'track'>>,
): SequenceClipRange {
  let from = Infinity
  let to = -Infinity
  for (const {track} of tracks) {
    const {keyframes} = track
    from = Math.min(from, keyframes[0].position)
    to = Math.max(to, keyframes[keyframes.length - 1].position)
  }
  return from <= to ? {from, to} : {from: 0, to: 0}
}

export function sequenceClipRange(
  clip: Pick<SequenceClipTrack, 'sourceStart' | 'sourceEnd'>,
  tracks: ReadonlyArray<Pick<SequenceClipSourceTrack, 'track'>>,
): SequenceClipRange {
  return {
    from: clip.sourceStart ?? 0,
    to: clip.sourceEnd ?? sequenceClipSourceExtent(tracks).to,
  }
}

/** Cycle counts this close to a whole number are one (float noise). */
const WHOLE_CYCLE_TOLERANCE = 1e-6

/**
 * Which position of the source a clip shows when the playhead is at `position`.
 * Before the clip that is its start, after it where it ended. A whole number of
 * cycles is the start of the next one, but the end at the end of the clip.
 */
export function sequenceClipSourcePosition(
  clip: Pick<SequenceClipTrack, 'start' | 'duration' | 'cycleDuration'>,
  {from, to}: SequenceClipRange,
  position: number,
): number {
  const cycle =
    clip.cycleDuration && clip.cycleDuration > 0
      ? clip.cycleDuration
      : clip.duration
  const local = position - clip.start
  if (local <= 0) return from
  if (local >= clip.duration) {
    const played = cycle > 0 ? clip.duration / cycle : 1
    const partial = played - Math.floor(played + WHOLE_CYCLE_TOLERANCE)
    return partial > WHOLE_CYCLE_TOLERANCE ? from + partial * (to - from) : to
  }
  const played = local / cycle
  const whole = Math.floor(played + WHOLE_CYCLE_TOLERANCE)
  return from + Math.max(played - whole, 0) * (to - from)
}
