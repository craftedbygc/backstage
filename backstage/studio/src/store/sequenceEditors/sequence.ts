/**
 * Edits what is saved for a sheet's sequences: `sheetsById.sequence` of the
 * state editors. Studio Lite is built without this module.
 */
import type {
  BasicKeyframedTrack,
  GsapClipTrack,
  SequenceClipTrack,
  GsapTimelineChildClip,
  HistoricPositionalSequence,
  Keyframe,
  KeyframeEase,
  KeyframeType,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  applyGsapClipBaselineToTrack,
  applyGsapTimelineChildBaselineToTrack,
  buildGsapClipBaselineTiming,
  resolveGsapClipBaselineTiming,
} from '@unseenco/backstage-shared/gsap/gsapClipBaseline'
import {normalizeGsapClipEase} from '@unseenco/backstage-shared/gsap/gsapClipTime'
import {getAnimationEntryForAddress} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {
  gsapClipEndTime,
  isBasicKeyframedTrack,
} from '@unseenco/backstage-shared/sequence/trackData'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {
  DEFAULT_SEQUENCE_VARIANT,
  blockInheritedSequencePropOnVariantInSheet,
  copyPrimitivePropSequenceFromDefaultToVariantInSheet,
  ensureSequenceStateInSheet,
  getEditedSequenceVariantForObject,
  getSequenceStateFromSheet,
  getSequenceVariantOwningTrackInSheetState,
  unblockInheritedSequencePropOnVariantInSheet,
} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {
  PropAddress,
  SheetAddress,
  SheetObjectAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {
  KeyframeId,
  SequenceTrackId,
  SheetInstanceId,
} from '@unseenco/backstage-shared/utils/ids'
import {
  generateKeyframeId,
  generateSequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import {transformNumber} from '@unseenco/backstage-shared/utils/transformNumber'
import type {
  SerializableMap,
  SerializablePrimitive,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import {current, isDraft} from 'immer'
import findLastIndex from 'lodash-es/findLastIndex'
import keyBy from 'lodash-es/keyBy'
import pullFromArray from 'lodash-es/pull'
import sortBy from 'lodash-es/sortBy'
import {val} from '@unseenco/backstage/dataverse'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {
  clampSequenceEditorPosition,
  getSequenceEditorLengthCap,
  limitGsapClipEndWithoutResizingPastDrag,
  limitGsapClipMoveStart,
  limitGsapClipResizeEndDuration,
  limitGsapClipResizeStart,
  limitKeyframeGroupTranslate,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequenceEditLimits'
import {clamp} from 'lodash-es'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import {
  effectiveSequenceVariantForObjectKey,
  stateEditors,
} from '@unseenco/backstage/studio/store/stateEditors'

/** Upper bound for the sequencer grid; past this the stamps can't be drawn. */
const MAX_SUB_UNITS_PER_UNIT = 1000

export function _ensure(
  p: WithoutSheetInstance<SheetAddress> & {
    sequenceVariant?: SequenceVariantId
  },
): HistoricPositionalSequence {
  const s = stateEditors.coreByProject.historic.sheetsById._ensure(p)
  const variantId = p.sequenceVariant ?? DEFAULT_SEQUENCE_VARIANT
  return ensureSequenceStateInSheet(s, variantId)
}

export function setLength(
  p: WithoutSheetInstance<SheetAddress> & {
    length: number
    sequenceVariant?: SequenceVariantId
  },
) {
  _ensure(p).length = clamp(parseFloat(p.length.toFixed(2)), 0.01, Infinity)
}

/**
 * Sub-units per unit is the sequencer's grid (frames per second in
 * time mode). It only changes where the playhead and keyframes snap
 * and how positions are labelled; stored positions are in units and
 * don't move.
 */
export function setSubUnitsPerUnit(
  p: WithoutSheetInstance<SheetAddress> & {
    subUnitsPerUnit: number
    sequenceVariant?: SequenceVariantId
  },
) {
  _ensure(p).subUnitsPerUnit = clamp(
    Math.round(p.subUnitsPerUnit),
    1,
    MAX_SUB_UNITS_PER_UNIT,
  )
}

function _ensureTracksOfObject(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    sequenceVariant?: SequenceVariantId
  },
) {
  const variantId = effectiveSequenceVariantForObjectKey(
    p.objectKey,
    p.sequenceVariant,
  )
  const s = stateEditors.coreByProject.historic.sheetsById.sequence._ensure({
    ...p,
    sequenceVariant: variantId,
  }).tracksByObject

  s[p.objectKey] ??= {trackData: {}, trackIdByPropPath: {}}

  return s[p.objectKey]!
}

/**
 * The variant an edit to how a prop is sequenced goes to. When that
 * isn't the variant asked for, because the object isn't overridden in
 * it, this also drops what it has for the prop (Studio used to write
 * there), which would hide the edit.
 */
function _editedVariantOfProp(
  p: WithoutSheetInstance<PropAddress> & {
    sequenceVariant?: SequenceVariantId
  },
): {variantId: SequenceVariantId; droppedTrack: boolean} {
  const shown = effectiveSequenceVariantForObjectKey(
    p.objectKey,
    p.sequenceVariant,
  )
  const sheetState = stateEditors.coreByProject.historic.sheetsById._ensure(p)
  const variantId = getEditedSequenceVariantForObject(
    sheetState,
    shown,
    p.objectKey,
  )
  if (variantId === shown) return {variantId, droppedTrack: false}

  const encodedPropPath = encodePathToProp(p.pathToProp)
  unblockInheritedSequencePropOnVariantInSheet(
    sheetState,
    shown,
    p.objectKey,
    encodedPropPath,
  )
  const tracks = getSequenceStateFromSheet(sheetState, shown)?.tracksByObject[
    p.objectKey
  ]
  const trackId = tracks?.trackIdByPropPath[encodedPropPath]
  if (!tracks || typeof trackId !== 'string') {
    return {variantId, droppedTrack: false}
  }
  delete tracks.trackIdByPropPath[encodedPropPath]
  delete tracks.trackData[trackId]
  return {variantId, droppedTrack: true}
}

export function setPrimitivePropAsSequenced(
  p: WithoutSheetInstance<PropAddress> & {
    sequenceVariant?: SequenceVariantId
    /** Id for a new track; a random one when left out. */
    trackId?: SequenceTrackId
  },
  config: PropTypeConfig,
) {
  if (isBackstageLiteStudio()) {
    return
  }
  const {variantId} = _editedVariantOfProp(p)
  const sheetState = stateEditors.coreByProject.historic.sheetsById._ensure(p)
  const pathEncoded = encodePathToProp(p.pathToProp)

  unblockInheritedSequencePropOnVariantInSheet(
    sheetState,
    variantId,
    p.objectKey,
    pathEncoded,
  )

  const tracks = _ensureTracksOfObject({
    ...p,
    sequenceVariant: variantId,
  })
  const possibleTrackId = tracks.trackIdByPropPath[pathEncoded]
  if (typeof possibleTrackId === 'string') return

  const trackId = p.trackId ?? generateSequenceTrackId()

  const track: BasicKeyframedTrack = {
    type: 'BasicKeyframedTrack',
    __debugName: `${p.objectKey}:${pathEncoded}`,
    keyframes: [],
  }

  tracks.trackData[trackId] = track
  tracks.trackIdByPropPath[pathEncoded] = trackId
}

export function setPrimitivePropAsStatic(
  p: WithoutSheetInstance<PropAddress> & {
    value: SerializablePrimitive
    sequenceVariant?: SequenceVariantId
  },
) {
  const {variantId, droppedTrack} = _editedVariantOfProp(p)
  const sheetState = stateEditors.coreByProject.historic.sheetsById._ensure(p)
  const encodedPropPath = encodePathToProp(p.pathToProp)
  const tracks = _ensureTracksOfObject({
    ...p,
    sequenceVariant: variantId,
  })
  const variantTrackId = tracks.trackIdByPropPath[encodedPropPath]

  if (typeof variantTrackId === 'string') {
    delete tracks.trackIdByPropPath[encodedPropPath]
    delete tracks.trackData[variantTrackId]
  }

  if (variantId === DEFAULT_SEQUENCE_VARIANT) {
    if (typeof variantTrackId !== 'string' && !droppedTrack) return
  } else {
    const defaultTrackId = getSequenceStateFromSheet(
      sheetState,
      DEFAULT_SEQUENCE_VARIANT,
    )?.tracksByObject[p.objectKey]?.trackIdByPropPath[encodedPropPath]

    if (typeof defaultTrackId === 'string') {
      blockInheritedSequencePropOnVariantInSheet(
        sheetState,
        variantId,
        p.objectKey,
        encodedPropPath,
      )
    } else if (typeof variantTrackId !== 'string') {
      return
    }
  }

  stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.setValueOfPrimitiveProp(
    {...p, sequenceVariant: variantId},
  )
}

export function resetPrimitivePropOnVariant(
  p: WithoutSheetInstance<PropAddress> & {
    sequenceVariant?: SequenceVariantId
  },
) {
  const {variantId} = _editedVariantOfProp(p)
  const sheetState = stateEditors.coreByProject.historic.sheetsById._ensure(p)
  const encodedPropPath = encodePathToProp(p.pathToProp)

  stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.unsetValueOfPrimitiveProp(
    {...p, sequenceVariant: variantId},
  )

  if (variantId !== DEFAULT_SEQUENCE_VARIANT) {
    copyPrimitivePropSequenceFromDefaultToVariantInSheet(
      sheetState,
      p.objectKey,
      variantId,
      encodedPropPath,
    )
    return
  }

  const tracks = _ensureTracksOfObject({
    ...p,
    sequenceVariant: variantId,
  })
  const variantTrackId = tracks.trackIdByPropPath[encodedPropPath]
  if (typeof variantTrackId === 'string') {
    delete tracks.trackIdByPropPath[encodedPropPath]
    delete tracks.trackData[variantTrackId]
  }
}

export function setCompoundPropAsStatic(
  p: WithoutSheetInstance<PropAddress> & {
    value: SerializableMap
  },
) {
  const tracks = _ensureTracksOfObject(p)

  for (const encodedPropPath of Object.keys(tracks.trackIdByPropPath)) {
    const propPath = JSON.parse(encodedPropPath)
    const isSubOfTargetPath = p.pathToProp.every(
      (key, i) => propPath[i] === key,
    )
    if (isSubOfTargetPath) {
      const trackId = tracks.trackIdByPropPath[encodedPropPath]
      if (typeof trackId !== 'string') continue
      delete tracks.trackIdByPropPath[encodedPropPath]
      delete tracks.trackData[trackId]
    }
  }

  stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.setValueOfCompoundProp(
    p,
  )
}

function _sheetForObjectAddress(
  p: WithoutSheetInstance<SheetObjectAddress>,
): Sheet | undefined {
  const studio = getStudio()
  if (!studio) return undefined
  const project = val(studio.projectsP)[p.projectId]
  if (!project) return undefined
  const template = val(project.sheetTemplatesP)[p.sheetId]
  return template?.getInstance('default' as SheetInstanceId)
}

/**
 * The track, from the variant that has it: the one given (else the one
 * Studio shows), or the default variant it is inherited from.
 */
function _getTrack(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    sequenceVariant?: SequenceVariantId
  },
) {
  const sequenceVariant = getSequenceVariantOwningTrackInSheetState(
    stateEditors.coreByProject.historic.sheetsById._ensure(p),
    p.objectKey,
    p.trackId,
    p.sequenceVariant ?? getStudioActiveSequenceVariant(p),
  )
  if (sequenceVariant === undefined) return undefined
  return _ensureTracksOfObject({...p, sequenceVariant}).trackData[p.trackId]
}

function _getBasicKeyframedTrack(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    sequenceVariant?: SequenceVariantId
  },
): BasicKeyframedTrack | undefined {
  const track = _getTrack(p)
  if (!track || !isBasicKeyframedTrack(track)) return undefined
  return track
}

function _getKeyframeById(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframeId: KeyframeId
  },
): Keyframe | undefined {
  const track = _getBasicKeyframedTrack(p)
  if (!track) return
  return track.keyframes.find((kf) => kf.id === p.keyframeId)
}

/**
 * Sets a keyframe at the exact specified position.
 * Any position snapping should be done by the caller.
 */
export function setKeyframeAtPosition<T extends SerializableValue>(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    position: number
    handles?: [number, number, number, number]
    value: T
    snappingFunction: SnappingFunction
    type?: KeyframeType
    ease?: KeyframeEase
    sequenceVariant?: SequenceVariantId
  },
) {
  const position = p.snappingFunction(p.position)
  const track = _getBasicKeyframedTrack(p)
  if (!track) return
  const {keyframes} = track
  const existingKeyframeIndex = keyframes.findIndex(
    (kf) => kf.position === position,
  )
  if (existingKeyframeIndex !== -1) {
    const kf = keyframes[existingKeyframeIndex]
    kf.value = p.value
    return
  }
  const indexOfLeftKeyframe = findLastIndex(
    keyframes,
    (kf) => kf.position < position,
  )
  if (indexOfLeftKeyframe === -1) {
    keyframes.unshift({
      // generating the keyframe within the `setKeyframeAtPosition` makes it impossible for us
      // to make this business logic deterministic, which is important to guarantee for collaborative
      // editing.
      id: generateKeyframeId(),
      position,
      connectedRight: true,
      handles: p.handles || [0.5, 1, 0.5, 0],
      type: p.type || 'bezier',
      ...(p.ease && {ease: p.ease}),
      value: p.value,
    })
    return
  }
  const leftKeyframe = keyframes[indexOfLeftKeyframe]
  keyframes.splice(indexOfLeftKeyframe + 1, 0, {
    id: generateKeyframeId(),
    position,
    connectedRight: leftKeyframe.connectedRight,
    handles: p.handles || [0.5, 1, 0.5, 0],
    type: p.type || 'bezier',
    ...(p.ease && {ease: p.ease}),
    value: p.value,
  })
}

export function unsetKeyframeAtPosition(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    position: number
    sequenceVariant?: SequenceVariantId
  },
) {
  const track = _getBasicKeyframedTrack(p)
  if (!track) return
  const {keyframes} = track
  const index = keyframes.findIndex((kf) => kf.position === p.position)
  if (index === -1) return

  keyframes.splice(index, 1)
}

type SnappingFunction = (p: number) => number

export function transformKeyframes(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframeIds: KeyframeId[]
    translate: number
    scale: number
    origin: number
    snappingFunction: SnappingFunction
    sequenceVariant?: SequenceVariantId
  },
) {
  const track = _getBasicKeyframedTrack(p)
  if (!track) return
  const initialKeyframes = current(track.keyframes)

  const selectedKeyframes = initialKeyframes.filter((kf) =>
    p.keyframeIds.includes(kf.id),
  )

  const sheet = _sheetForObjectAddress(p)
  const cap = sheet ? getSequenceEditorLengthCap(sheet) : Infinity
  const positionsAtStart = selectedKeyframes.map((kf) => kf.position)
  const limitedTranslate =
    p.scale === 1 && p.origin === 0
      ? limitKeyframeGroupTranslate(positionsAtStart, p.translate, cap)
      : p.translate

  const transformed = selectedKeyframes.map((untransformedKf) => {
    const newPosition = p.snappingFunction(
      transformNumber(untransformedKf.position, {
        ...p,
        translate: limitedTranslate,
      }),
    )
    return {
      ...untransformedKf,
      position: sheet
        ? clampSequenceEditorPosition(newPosition, sheet)
        : newPosition,
    }
  })

  replaceKeyframes({...p, keyframes: transformed})
}

/**
 * Sets the easing between keyframes
 *
 * X = in keyframeIds
 * * = not in keyframeIds
 * + = modified handle
 * ```
 * X- --- -*- --- -X
 * X+ --- +*- --- -X+
 * ```
 *
 * TODO - explain further
 */
export function setTweenBetweenKeyframes(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframeIds: KeyframeId[]
    handles: [number, number, number, number]
  },
) {
  const track = _getBasicKeyframedTrack(p)
  if (!track) return

  track.keyframes = track.keyframes.map((kf, i) => {
    const prevKf = track.keyframes[i - 1]
    const isBeingEdited = p.keyframeIds.includes(kf.id)
    const isAfterEditedKeyframe = p.keyframeIds.includes(prevKf?.id)

    if (isBeingEdited && !isAfterEditedKeyframe) {
      return {
        ...kf,
        handles: [kf.handles[0], kf.handles[1], p.handles[0], p.handles[1]],
      }
    } else if (isBeingEdited && isAfterEditedKeyframe) {
      return {
        ...kf,
        handles: [p.handles[2], p.handles[3], p.handles[0], p.handles[1]],
      }
    } else if (isAfterEditedKeyframe) {
      return {
        ...kf,
        handles: [p.handles[2], p.handles[3], kf.handles[2], kf.handles[3]],
      }
    } else {
      return kf
    }
  })
}

export function setHandlesForKeyframe(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframeId: KeyframeId
    sequenceVariant?: SequenceVariantId
    start?: [number, number]
    end?: [number, number]
  },
) {
  const keyframe = _getKeyframeById(p)
  if (keyframe) {
    keyframe.handles = [
      p.end?.[0] ?? keyframe.handles[0],
      p.end?.[1] ?? keyframe.handles[1],
      p.start?.[0] ?? keyframe.handles[2],
      p.start?.[1] ?? keyframe.handles[3],
    ]
  }
}

export function deleteKeyframes(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframeIds: KeyframeId[]
    sequenceVariant?: SequenceVariantId
  },
) {
  const track = _getBasicKeyframedTrack(p)
  if (!track) return

  track.keyframes = track.keyframes.filter(
    (kf) => p.keyframeIds.indexOf(kf.id) === -1,
  )
}

export function setKeyframeType(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframeId: KeyframeId
    sequenceVariant?: SequenceVariantId
    keyframeType: KeyframeType
  },
) {
  const kf = _getKeyframeById(p)
  if (kf) {
    kf.type = p.keyframeType
    delete kf.ease
  }
}

/** Eases the tween after a keyframe with a spring or a bounce. */
export function setKeyframeEase(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframeId: KeyframeId
    sequenceVariant?: SequenceVariantId
    ease: KeyframeEase
  },
) {
  const kf = _getKeyframeById(p)
  if (kf) {
    kf.type = 'bezier'
    kf.ease = p.ease
  }
}

export function setTweenLabel(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframeId: KeyframeId
    tweenLabel: string | undefined
  },
) {
  const keyframe = _getKeyframeById(p)
  if (!keyframe) return

  if (p.tweenLabel === undefined || p.tweenLabel === '') {
    delete keyframe.tweenLabel
  } else {
    keyframe.tweenLabel = p.tweenLabel
  }
}

// Future: consider whether a list of "partial" keyframes requiring `id` is possible to accept
//  * Consider how common this pattern is, as this sort of concept would best be encountered
//    a few times to start to see an opportunity for improved ergonomics / crdt.
export function replaceKeyframes(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    keyframes: Array<Keyframe>
    snappingFunction: SnappingFunction
    sequenceVariant?: SequenceVariantId
    /**
     * Clamp positions to this length instead of the live sequence
     * length. For callers that grow the sequence in the same
     * transaction, where the live length is still the old one.
     */
    lengthCap?: number
  },
) {
  const track = _getBasicKeyframedTrack(p)
  if (!track) return
  // A track made earlier in the same transaction isn't a draft yet.
  const initialKeyframes = isDraft(track.keyframes)
    ? current(track.keyframes)
    : track.keyframes.slice()
  const sanitizedKeyframes = p.keyframes
    .filter((kf) => {
      if (typeof kf.value === 'number' && !isFinite(kf.value)) return false
      if (!kf.handles.every((handleValue) => isFinite(handleValue)))
        return false

      return true
    })
    .map((kf) => {
      const sheet = _sheetForObjectAddress(p)
      let position = p.snappingFunction(kf.position)
      if (p.lengthCap !== undefined) {
        position = Math.min(Math.max(position, 0), p.lengthCap)
      } else if (sheet) {
        position = clampSequenceEditorPosition(position, sheet)
      }
      return {...kf, position}
    })

  const newKeyframesById = keyBy(sanitizedKeyframes, 'id')

  const unselected = initialKeyframes.filter((kf) => !newKeyframesById[kf.id])

  const unselectedByPosition = keyBy(unselected, 'position')

  // If the new transformed keyframes overlap with any existing keyframes,
  // we remove the overlapped keyframes
  sanitizedKeyframes.forEach(({position}) => {
    const existingKeyframeAtThisPosition = unselectedByPosition[position]
    if (existingKeyframeAtThisPosition) {
      pullFromArray(unselected, existingKeyframeAtThisPosition)
    }
  })

  const sorted = sortBy([...unselected, ...sanitizedKeyframes], 'position')

  track.keyframes = sorted
}

function _extendSequenceLengthForClipEnd(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    sequenceVariant?: SequenceVariantId
  },
  clipEnd: number,
) {
  const sheet = _sheetForObjectAddress(p)
  if (sheet && isSheetInPageMode(sheet)) {
    return
  }
  const variantId = effectiveSequenceVariantForObjectKey(
    p.objectKey,
    p.sequenceVariant,
  )
  const seq = stateEditors.coreByProject.historic.sheetsById.sequence._ensure({
    ...p,
    sequenceVariant: variantId,
  })
  const needed = parseFloat(clipEnd.toFixed(2))
  if (needed > seq.length) {
    seq.length = needed
  }
}

export function addGsapClipTrack(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    gsapAnimationId: string
    /** Omit for GSAP. */
    library?: GsapClipTrack['library']
    start: number
    duration: number
    timelineChildren?: GsapTimelineChildClip[]
    timelineSpan?: number
    /** For an animation that loops forever. */
    cycleDuration?: number
    sequenceVariant?: SequenceVariantId
  },
): SequenceTrackId {
  const duration = Math.max(p.duration, 0.01)
  const start = Math.max(p.start, 0)
  const tracks = _ensureTracksOfObject(p)
  const trackId = generateSequenceTrackId()
  const track: GsapClipTrack = {
    type: 'GsapClipTrack',
    gsapAnimationId: p.gsapAnimationId,
    start,
    duration,
    __debugName: `${p.library ?? 'gsap'}:${p.gsapAnimationId}`,
  }
  if (p.library) track.library = p.library
  if (p.cycleDuration) track.cycleDuration = p.cycleDuration
  if (p.timelineChildren && p.timelineChildren.length > 0) {
    track.timelineChildren = p.timelineChildren.map((c) => ({...c}))
    track.timelineSpan = p.timelineSpan ?? duration
  }
  track.baselineTiming = buildGsapClipBaselineTiming({
    duration,
    timelineSpan: track.timelineSpan,
    timelineChildren: track.timelineChildren,
    cycleDuration: track.cycleDuration,
  })
  tracks.trackData[trackId] = track
  const sheet = _sheetForObjectAddress(p)
  if (sheet) {
    const limited = limitGsapClipEndWithoutResizingPastDrag(
      track.start,
      track.duration,
      sheet,
    )
    track.start = limited.start
    track.duration = limited.duration
  }
  _extendSequenceLengthForClipEnd(p, gsapClipEndTime(track))
  return trackId
}

export function setGsapTimelineChildTiming(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    childId: string
    localStart?: number
    localDuration?: number
    timelineSpan?: number
    parentDuration?: number
    parentCycleDuration?: number
    sequenceVariant?: SequenceVariantId
  },
) {
  const track = _getTrack(p)
  if (!track || track.type !== 'GsapClipTrack') return
  if (!track.timelineChildren?.length) return
  const child = track.timelineChildren.find((c) => c.childId === p.childId)
  if (!child) return
  if (typeof p.localStart === 'number') {
    child.localStart = Math.max(p.localStart, 0)
  }
  if (typeof p.localDuration === 'number') {
    child.localDuration = Math.max(p.localDuration, 0.01)
  }
  if (typeof p.timelineSpan === 'number') {
    track.timelineSpan = Math.max(p.timelineSpan, 0.01)
  }
  if (typeof p.parentDuration === 'number') {
    track.duration = Math.max(p.parentDuration, 0.01)
  }
  if (typeof p.parentCycleDuration === 'number') {
    track.cycleDuration = Math.max(p.parentCycleDuration, 0.01)
  }
  _extendSequenceLengthForClipEnd(p, gsapClipEndTime(track))
}

export function setGsapClipTrackTiming(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    start?: number
    duration?: number
    /** Length of one cycle of an animation that loops forever. */
    cycleDuration?: number
    sequenceVariant?: SequenceVariantId
  },
) {
  const track = _getTrack(p)
  if (!track || track.type !== 'GsapClipTrack') return
  if (typeof p.cycleDuration === 'number') {
    track.cycleDuration = Math.max(p.cycleDuration, 0.01)
  }
  if (typeof p.start === 'number') {
    track.start = Math.max(p.start, 0)
  }
  if (typeof p.duration === 'number') {
    track.duration = Math.max(p.duration, 0.01)
  }
  const sheet = _sheetForObjectAddress(p)
  if (sheet) {
    const hasStart = typeof p.start === 'number'
    const hasDuration = typeof p.duration === 'number'
    if (hasStart && !hasDuration) {
      track.start = limitGsapClipMoveStart(track.start, track.duration, sheet)
    } else if (hasDuration && !hasStart) {
      track.duration = limitGsapClipResizeEndDuration(
        track.start,
        track.duration,
        sheet,
      )
    } else if (hasStart && hasDuration) {
      const fixedEnd = track.start + track.duration
      const limited = limitGsapClipResizeStart(track.start, fixedEnd, sheet)
      track.start = limited.start
      track.duration = limited.duration
    }
  }
  _extendSequenceLengthForClipEnd(p, gsapClipEndTime(track))
}

/** Eases the whole clip. A linear or missing `ease` removes it. */
export function setGsapClipTrackEase(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    ease: ReadonlyArray<number> | undefined
    sequenceVariant?: SequenceVariantId
  },
) {
  const track = _getTrack(p)
  if (!track || track.type !== 'GsapClipTrack') return
  const ease = normalizeGsapClipEase(p.ease)
  if (!ease) {
    delete track.ease
  } else if (ease.some((v, i) => v !== track.ease?.[i])) {
    track.ease = ease
  }
}

export function deleteGsapClipTrack(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    sequenceVariant?: SequenceVariantId
  },
) {
  const tracks = _ensureTracksOfObject(p)
  delete tracks.trackData[p.trackId]
}

/** Adds an animation clip: it plays another object's keyframes on this one. */
export function addSequenceClipTrack(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    clip: Omit<SequenceClipTrack, 'type'>
    /** For a caller that needs the id before the transaction runs. */
    trackId?: SequenceTrackId
    sequenceVariant?: SequenceVariantId
  },
): SequenceTrackId {
  const trackId = p.trackId ?? generateSequenceTrackId()
  const {source, start, duration} = p.clip
  const track: SequenceClipTrack = {
    type: 'SequenceClipTrack',
    source: {...source},
    start,
    duration,
  }
  _patchSequenceClip(track, p.clip)
  _ensureTracksOfObject(p).trackData[trackId] = track
  _extendSequenceLengthForClipEnd(p, track.start + track.duration)
  return trackId
}

/** Changes the given fields; an optional one that is `undefined` is removed. */
export function updateSequenceClipTrack(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    patch: Partial<Omit<SequenceClipTrack, 'type'>>
    sequenceVariant?: SequenceVariantId
  },
) {
  const track = _getTrack(p)
  if (!track || track.type !== 'SequenceClipTrack') return
  _patchSequenceClip(track, p.patch)
  _extendSequenceLengthForClipEnd(p, track.start + track.duration)
}

export function deleteSequenceClipTrack(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    sequenceVariant?: SequenceVariantId
  },
) {
  const track = _getTrack(p)
  if (!track || track.type !== 'SequenceClipTrack') return
  delete _ensureTracksOfObject(p).trackData[p.trackId]
}

function _patchSequenceClip(
  track: SequenceClipTrack,
  patch: Partial<Omit<SequenceClipTrack, 'type'>>,
) {
  if (patch.source) track.source = {...patch.source}
  if (patch.start !== undefined) track.start = Math.max(patch.start, 0)
  if (patch.duration !== undefined) {
    track.duration = Math.max(patch.duration, 0.01)
  }
  for (const key of ['sourceStart', 'sourceEnd'] as const) {
    if (!(key in patch)) continue
    const position = patch[key]
    if (position === undefined) delete track[key]
    else track[key] = Math.max(position, 0)
  }
  if ('cycleDuration' in patch) {
    if (patch.cycleDuration) {
      track.cycleDuration = Math.max(patch.cycleDuration, 0.01)
    } else {
      delete track.cycleDuration
    }
  }
  if ('mode' in patch) {
    if (patch.mode === 'add') track.mode = 'add'
    else delete track.mode
  }
}

export function resetGsapClipTrackToOriginal(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    sequenceVariant?: SequenceVariantId
  },
): boolean {
  const track = _getTrack(p)
  if (!track || track.type !== 'GsapClipTrack') return false
  const baseline = resolveGsapClipBaselineTiming(
    track,
    getAnimationEntryForAddress(p, track.gsapAnimationId),
  )
  if (!baseline) return false
  applyGsapClipBaselineToTrack(track, baseline)
  _extendSequenceLengthForClipEnd(p, gsapClipEndTime(track))
  return true
}

export function resetGsapTimelineChildToOriginal(
  p: WithoutSheetInstance<SheetObjectAddress> & {
    trackId: SequenceTrackId
    childId: string
    /** The length of the timeline with the child reset. */
    timelineSpan?: number
    sequenceVariant?: SequenceVariantId
  },
): boolean {
  const track = _getTrack(p)
  if (!track || track.type !== 'GsapClipTrack') return false
  const baseline = resolveGsapClipBaselineTiming(
    track,
    getAnimationEntryForAddress(p, track.gsapAnimationId),
  )
  if (!baseline) return false
  const {duration, cycleDuration} = track
  const spanBefore = track.timelineSpan ?? duration
  const ok = applyGsapTimelineChildBaselineToTrack(
    track,
    p.childId,
    baseline,
    p.timelineSpan,
  )
  if (ok) {
    // On a page a clip's length is how far it scrolls. Only one that is as
    // long as its timeline can have been lengthened for a child.
    const sheet = _sheetForObjectAddress(p)
    if (
      sheet &&
      isSheetInPageMode(sheet) &&
      (cycleDuration ?? duration) > spanBefore
    ) {
      track.duration = duration
      if (cycleDuration) track.cycleDuration = cycleDuration
    }
    _extendSequenceLengthForClipEnd(p, gsapClipEndTime(track))
  }
  return ok
}
