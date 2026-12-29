import type {KeyframeEase} from '@unseenco/backstage-shared/sequence/keyframeEaseType'
import type {PathToProp_Encoded} from '@unseenco/backstage-shared/utils/addresses'
import type {
  KeyframeId,
  ObjectAddressKey,
  SequenceTrackId,
  SheetId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  SerializableMap,
  SerializableValue,
  StrictRecord,
} from '@unseenco/backstage-shared/utils/types'

/** An object made in Studio. Its key is the object's key on the sheet. */
export type CreatedObjectState = {
  /** The name of the `sheet.factory()` that makes it. */
  factory: string
}

export interface SheetState_Historic {
  /**
   * @remarks
   * Notes for when we implement FSMs:
   *
   * Each FSM state will have overrides of its own. Since a state could be a descendant
   * of another state, it will be able to inherit the overrides from ancestor states.
   */
  staticOverrides: {
    byObject: StrictRecord<ObjectAddressKey, SerializableMap>
  }
  /**
   * Per-variant static overrides. The `default` variant uses `staticOverrides.byObject`
   * for backward compatibility. Non-default variants store only their own overrides here
   * and inherit from `staticOverrides.byObject` at read time.
   */
  staticOverridesByVariant?: StrictRecord<
    string,
    {
      byObject: StrictRecord<ObjectAddressKey, SerializableMap>
    }
  >
  /**
   * @deprecated Use `sequencesById` instead. Kept for backward compatibility with
   * project states saved before sequence variants were introduced.
   */
  sequence?: HistoricPositionalSequence
  /**
   * Each variant has its own sequence data (tracks, length, etc.), allowing the same
   * sheet properties to be animated differently per variant (e.g. mobile vs desktop).
   */
  sequencesById?: StrictRecord<string, HistoricPositionalSequence>
  /**
   * Sheet objects explicitly opted into a non-default sequence variant for editing
   * variant-specific overrides in the outline. All objects inherit default static
   * and sequence data on every variant unless overridden here.
   */
  variantObjectOverrides?: StrictRecord<string, ObjectAddressKey[]>
  /**
   * The objects made in Studio, by object key. Core makes the ones that don't
   * exist and removes the ones that are gone from the list. Their values and
   * keyframes are saved like any other object's.
   */
  createdObjects?: StrictRecord<ObjectAddressKey, CreatedObjectState>
}

// Question: What is this? The timeline position of a sequence?
export type HistoricPositionalSequence = {
  type: 'PositionalSequence'
  /**
   * This is the length of the sequence in unit position. If the sequence
   * is interpreted in seconds, then a length=2 means the sequence is two
   * seconds long.
   *
   * Note that if there are keyframes sitting after sequence.length, they don't
   * get truncated, but calling sequence.play() will play until it reaches the
   * length of the sequence.
   */
  length: number
  /**
   * Given the most common case of tracking a sequence against time (where 1 second = position 1),
   * If set to, say, 30, then the keyframe editor will try to snap all keyframes
   * to a 30fps grid
   */
  subUnitsPerUnit: number

  tracksByObject: StrictRecord<
    ObjectAddressKey,
    {
      // I think this prop path has to be to a basic keyframe track (simple prop)
      // at least until we have other kinds of "TrackData".
      // Explicitly, this does not include prop paths for compound props (those
      // are sequenced by sequenecing their simple descendant props)
      trackIdByPropPath: StrictRecord<PathToProp_Encoded, SequenceTrackId>

      /**
       * Props on this variant that should not inherit default-variant sequences.
       * Used when a prop is made static while inheriting from the default variant.
       */
      unsequencedPropPaths?: PathToProp_Encoded[]

      /**
       * A flat record of SequenceTrackId to TrackData. It's better
       * that only its sub-props are observed (say via val(pointer(...))),
       * rather than the object as a whole.
       */
      trackData: StrictRecord<SequenceTrackId, TrackData>
    }
  >
}

/**
 * Discriminated union of sequence track kinds.
 *
 * Future: Other types of tracks can be added in, such as `MixedTrack` which would
 * look like `[keyframes, expression, moreKeyframes, anotherExpression, …]`.
 */
export type TrackData = BasicKeyframedTrack | GsapClipTrack | SequenceClipTrack

export type KeyframeType = 'bezier' | 'hold'

export type {KeyframeEase}

export type Keyframe = {
  id: KeyframeId
  /** The `value` is the raw value type such as `Rgba` or `number`. See {@link SerializableValue} */
  // Future: is there another layer that we may need to be able to store older values on the
  // case of a prop config change? As keyframes can technically have their propConfig changed.
  value: SerializableValue
  position: number
  handles: [leftX: number, leftY: number, rightX: number, rightY: number]
  connectedRight: boolean
  // defaults to 'bezier' to support project states made with backstage0.5.1 or earlier
  type?: KeyframeType
  /**
   * Eases the tween to the right of this keyframe instead of the handles, which keep
   * their values. Ignored when `type` is 'hold'.
   */
  ease?: KeyframeEase
  /**
   * Optional label for the tween to the right of this keyframe.
   * Only meaningful when {@link connectedRight} is true.
   */
  tweenLabel?: string
}

type TrackDataCommon<TypeName extends string> = {
  type: TypeName
  /**
   * Initial name of the track for debugging purposes. In the future, let's
   * strip this value from `studio.createContentOfSaveFile()` Could also be
   * useful for users who manually edit the project state.
   */
  __debugName?: string
}

export type BasicKeyframedTrack = TrackDataCommon<'BasicKeyframedTrack'> & {
  /**
   * {@link Keyframe} is not provided an explicit generic value `T`, because
   * a single track can technically have multiple different types for each keyframe.
   */
  keyframes: Keyframe[]
}

/**
 * A GSAP tween segment on the Backstage sequence timeline, bridged at runtime
 * via `@unseenco/backstage/gsap`.
 */
export type GsapTimelineChildClip = {
  /** Stable id for this child tween within the parent timeline clip. */
  childId: string
  /** Display label in the sequence editor. */
  label: string
  /** Start time in seconds on the parent GSAP timeline (at progress 0). */
  localStart: number
  /** Duration in seconds on the parent GSAP timeline. */
  localDuration: number
}

/** Timing snapshot captured when a GSAP clip is first added to the sequence. */
export type GsapClipBaselineTiming = {
  duration: number
  timelineSpan?: number
  timelineChildren?: GsapTimelineChildClip[]
  cycleDuration?: number
}

export type GsapClipTrack = TrackDataCommon<'GsapClipTrack'> & {
  /**
   * Registry animation id for this clip. Defaults to the sanitised GSAP sheet
   * object key (e.g. `GSAP / Panel show`) when set via Studio; may differ if
   * {@link registerGsapAnimation} was called with an explicit `id` override.
   */
  gsapAnimationId: string
  /**
   * Which animation library drives the clip. Absent means GSAP, so projects
   * saved before other libraries existed need no migration.
   */
  library?: 'animejs'
  /** Sequence position where the clip starts (same units as the sequence). */
  start: number
  /** Clip length on the sequence timeline. Must be &gt; 0. */
  duration: number
  /**
   * One-level child tweens when the registered animation is a GSAP timeline.
   * Omitted for single tweens.
   */
  timelineChildren?: GsapTimelineChildClip[]
  /**
   * Parent timeline total duration in seconds when {@link timelineChildren} was
   * last synced (used to map child local times into sequence space).
   */
  timelineSpan?: number
  /**
   * Length of one cycle on the sequence, for an animation that loops forever: the
   * clip repeats it for as long as the clip is. Absent means the animation is
   * stretched over the clip once.
   */
  cycleDuration?: number
  /**
   * Bends the clip's time: a CSS cubic bezier with every value between 0 and 1,
   * so it never leaves the clip and always has an inverse. Absent means linear.
   */
  ease?: [x1: number, y1: number, x2: number, y2: number]
  /**
   * Default clip timing before Studio edits; used by "Reset to original state".
   */
  baselineTiming?: GsapClipBaselineTiming
}

/** The object whose animation a {@link SequenceClipTrack} plays. */
export type SequenceClipSource = {
  sheetId: SheetId
  /**
   * `WHOLE_SHEET_KEY` in a clip that plays the whole sheet. That clip is saved
   * under the same key, and has no `variant`, `pathProp` or `mode`.
   */
  objectKey: ObjectAddressKey
  /** Sequence variant of the source sheet. Absent means the default one. */
  variant?: string
  /**
   * The encoded prop path of a path (`types.path()`) on the object. The clip then
   * moves its own object along that path instead of playing keyframes.
   */
  pathProp?: string
}

/**
 * Plays the keyframes of one object (the source) on another object, for a part
 * of the timeline. It's in `trackData` only: it drives every prop the two
 * objects have in common, not one prop.
 *
 * With `WHOLE_SHEET_KEY`, it moves the playhead of another sheet instead: see
 * `sheetClipPlayback.ts`.
 *
 * Read by `createSequenceClipsReader`, straight from the state, so the source
 * doesn't have to be on the page. Except for a path, which is read from the live
 * object when there is one, as its default is in the code.
 */
export type SequenceClipTrack = TrackDataCommon<'SequenceClipTrack'> & {
  source: SequenceClipSource
  /** Sequence position where the clip starts (same units as the sequence). */
  start: number
  /** Clip length on the sequence. Must be &gt; 0. */
  duration: number
  /** Where the clip starts in the source's sequence, or how far along a path (0 to 1). Absent means 0. */
  sourceStart?: number
  /** Where it ends, in the same units. Absent means the source's last keyframe, or the end of a path. */
  sourceEnd?: number
  /**
   * Length of one cycle on the sequence: the clip repeats the source for as long
   * as it is. Absent means the source is stretched over the clip once.
   */
  cycleDuration?: number
  /**
   * `replace` (the default) sets the source's values. `add` adds how far they
   * have moved since the start of the clip, for number props only.
   */
  mode?: 'replace' | 'add'
}
