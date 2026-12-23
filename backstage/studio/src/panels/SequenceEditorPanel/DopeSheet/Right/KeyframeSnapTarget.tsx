import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {Atom} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import {DopeSnapHitZone} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnapHitZoneUI'
import type {
  ObjectAddressKey,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import type {
  BasicKeyframedTrack,
  GsapClipTrack,
  HistoricPositionalSequence,
  Keyframe,
  SequenceClipTrack,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  isGsapClipTrack,
  isSequenceClipTrack,
} from '@unseenco/backstage-shared/sequence/trackData'
import {gsapTimelineChildClipInSequenceSpace} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/GsapClipTrack/gsapTimelineChildBarLayout'
import {readGsapClipLabels} from '@unseenco/backstage/studio/gsap/gsapClipLabels'
import {getAnimationEntryForAddress} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import type {SheetAddress} from '@unseenco/backstage-shared/utils/addresses'
import {uniq} from 'lodash-es'

type ISnapTargetPRops = {
  layoutP: Pointer<SequenceEditorPanelLayout>
  leaf: {nodeHeight: number}
  position: number
}

const KeyframeSnapTarget: React.FC<ISnapTargetPRops> = (props) => {
  return (
    <div
      style={{
        position: 'absolute',
        top: `${props.leaf.nodeHeight / 2}px`,
        left: `calc(${val(
          props.layoutP.scaledSpace.leftPadding,
        )}px + calc(var(--unitSpaceToScaledSpaceMultiplier) * ${
          props.position
        }px))`,
      }}
    >
      <DopeSnapHitZone isDragging={false} position={props.position} />
    </div>
  )
}

export default KeyframeSnapTarget

export type KeyframeSnapPositions = {
  [objectKey: ObjectAddressKey]: {
    [trackId: SequenceTrackId]: number[]
  }
}

const stateB = new Atom<
  | {
      // all keyframes must be snap targets
      mode: 'snapToAll'
    }
  | {
      // only these keyframes must be snap targets
      mode: 'snapToSome'
      positions: KeyframeSnapPositions
    }
  | {
      // no keyframe should be a snap target
      mode: 'snapToNone'
    }
>({mode: 'snapToNone'})

export const snapPositionsStateD = stateB.prism

export function snapToAll() {
  stateB.set({mode: 'snapToAll'})
}

export function snapToNone() {
  stateB.set({mode: 'snapToNone'})
}

export function snapToSome(positions: KeyframeSnapPositions) {
  stateB.set({mode: 'snapToSome', positions})
}

function collectKeyframeSnapPositions(
  tracksByObject: HistoricPositionalSequence['tracksByObject'],
  shouldIncludeKeyframe: (
    kf: Keyframe,
    track: {
      trackId: SequenceTrackId
      trackData: BasicKeyframedTrack
      objectKey: ObjectAddressKey
    },
  ) => boolean,
): KeyframeSnapPositions {
  return Object.fromEntries(
    Object.entries(tracksByObject ?? {}).map(
      ([objectKey, trackDataAndTrackIdByPropPath]) => [
        objectKey,
        Object.fromEntries(
          Object.entries(trackDataAndTrackIdByPropPath!.trackData).flatMap(
            ([trackId, track]) => {
              if (track?.type !== 'BasicKeyframedTrack') return []
              return [
                [
                  trackId,
                  track.keyframes
                    .filter((kf) =>
                      shouldIncludeKeyframe(kf, {
                        trackId,
                        trackData: track,
                        objectKey,
                      }),
                    )
                    .map((keyframe) => keyframe.position),
                ],
              ]
            },
          ),
        ),
      ],
    ),
  )
}

export function clipEdgeTimes(
  clip: Pick<GsapClipTrack | SequenceClipTrack, 'start' | 'duration'>,
): [number, number] {
  return [clip.start, clip.start + clip.duration]
}

type ShouldIncludeClip = (
  clip: GsapClipTrack | SequenceClipTrack,
  track: {
    trackId: SequenceTrackId
    objectKey: ObjectAddressKey
  },
) => boolean

/** The ends of every clip, and of the tweens in a timeline's. */
export function collectClipEdgeSnapPositions(
  tracksByObject: HistoricPositionalSequence['tracksByObject'],
  shouldIncludeClip?: ShouldIncludeClip,
  /** To find the live timelines, whose labels are snapped to as well. */
  sheetAddress?: SheetAddress,
): KeyframeSnapPositions {
  return Object.fromEntries(
    Object.entries(tracksByObject ?? {}).map(
      ([objectKey, trackDataAndTrackIdByPropPath]) => [
        objectKey,
        Object.fromEntries(
          Object.entries(trackDataAndTrackIdByPropPath!.trackData).flatMap(
            ([trackId, track]) => {
              if (!track) return []
              const isGsap = isGsapClipTrack(track)
              if (!isGsap && !isSequenceClipTrack(track)) return []
              if (
                shouldIncludeClip &&
                !shouldIncludeClip(track, {trackId, objectKey})
              ) {
                return []
              }
              const positions: number[] = [...clipEdgeTimes(track)]
              if (!isGsap) return [[trackId, positions]]
              if (track.timelineChildren?.length) {
                const span = track.timelineSpan ?? track.duration
                for (const child of track.timelineChildren) {
                  const seq = gsapTimelineChildClipInSequenceSpace(
                    track,
                    child,
                    span,
                  )
                  positions.push(seq.start, seq.start + seq.duration)
                }
              }
              if (sheetAddress) {
                const entry = getAnimationEntryForAddress(
                  {...sheetAddress, objectKey},
                  track.gsapAnimationId,
                )
                for (const {position} of readGsapClipLabels(track, entry)) {
                  positions.push(position)
                }
              }
              return [[trackId, uniq(positions)]]
            },
          ),
        ),
      ],
    ),
  )
}

export function mergeKeyframeSnapPositions(
  ...positionMaps: KeyframeSnapPositions[]
): KeyframeSnapPositions {
  const merged: KeyframeSnapPositions = {}

  for (const positionMap of positionMaps) {
    for (const [objectKey, tracks] of Object.entries(positionMap)) {
      if (!merged[objectKey]) {
        merged[objectKey] = {}
      }
      for (const [trackId, positions] of Object.entries(tracks)) {
        const existing = merged[objectKey]![trackId] ?? []
        merged[objectKey]![trackId] = uniq([...existing, ...positions])
      }
    }
  }

  return merged
}

export function collectSequenceEditorSnapPositions(
  tracksByObject: HistoricPositionalSequence['tracksByObject'],
  options: {
    sheetAddress: SheetAddress
    shouldIncludeKeyframe: (
      kf: Keyframe,
      track: {
        trackId: SequenceTrackId
        trackData: BasicKeyframedTrack
        objectKey: ObjectAddressKey
      },
    ) => boolean
    shouldIncludeClip?: ShouldIncludeClip
  },
): KeyframeSnapPositions {
  return mergeKeyframeSnapPositions(
    collectKeyframeSnapPositions(tracksByObject, options.shouldIncludeKeyframe),
    collectClipEdgeSnapPositions(
      tracksByObject,
      options.shouldIncludeClip,
      options.sheetAddress,
    ),
  )
}
