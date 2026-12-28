import createKeyframedTrackReader from '@unseenco/backstage-shared/sequence/readKeyframedTrack'
import {
  getPropConfigByPath,
  isPropConfSequencable,
} from '@unseenco/backstage-shared/propTypes/utils'
import type {
  PathToProp,
  PathToProp_Encoded,
} from '@unseenco/backstage-shared/utils/addresses'
import type {SerializableValue} from '@unseenco/backstage-shared/utils/types'
import type {
  PropTypeConfig,
  PropTypeConfig_AllSimples,
} from '@unseenco/backstage/propTypes'
import {createPathOnObject, listPathLeaves} from './pathOnObject'
import type {PathToPlay} from './pathOnObject'
import {sequenceClipRange, sequenceClipSourcePosition} from './sequenceClips'
import type {
  SequenceClip,
  SequenceClipRange,
  SequenceClipSourceTrack,
} from './sequenceClips'

/** A clip, and where it is at the position the player was last moved to. */
type ClipState = {
  clip: SequenceClip
  range: SequenceClipRange
  end: number
  phase: 'before' | 'playing' | 'after'
  sourcePosition: number
}

/** One clip's part in one prop. */
type ClipOnProp = {
  state: ClipState
  /** The value of a `replace` clip, or what an `add` clip adds. */
  read: () => SerializableValue
}

export type PropWithClips = {
  path: PathToProp
  encodedPath: PathToProp_Encoded
  /** By start. */
  replace: ClipOnProp[]
  add: ClipOnProp[]
}

export type SequenceClipPlayer = {
  /** The props the clips change, by encoded path. */
  props: ReadonlyMap<PathToProp_Encoded, PropWithClips>
  /** Moves every clip to a position of the sequence, for the reads after it. */
  seek(position: number): void
}

/**
 * Works out which props an object's clips change, and how. Everything that
 * depends on the state is done here, once, so that reading a frame costs about
 * as much as reading keyframes does.
 *
 * - `replace` clips set the prop while they play, the one that started last on
 *   top. Outside them its own keyframes apply, or if there are none, the last
 *   value of the clip that ended last (before any clip: the first value of the
 *   first one). See {@link getReplacingClip}.
 * - `add` clips add how far the source has moved since the clip started, and
 *   keep that when they end, until a `replace` clip starts. See
 *   {@link readAddedByClips}.
 *
 * A clip of a path moves the object along it, and turns it. `add` only moves it.
 *
 * @returns `undefined` when no clip has a source with a prop the object has too.
 */
export default function createSequenceClipPlayer(
  config: PropTypeConfig,
  /** By start. */
  clips: ReadonlyArray<SequenceClip>,
  /** The source tracks of each clip. */
  sources: ReadonlyArray<ReadonlyArray<SequenceClipSourceTrack>>,
  /** Props of the object that can't be sequenced. */
  isSkippedPath: (path: PathToProp) => boolean,
  /** The paths of the clips that play one. */
  paths: ReadonlyArray<PathToPlay | undefined>,
): SequenceClipPlayer | undefined {
  const states: ClipState[] = []
  const props = new Map<PathToProp_Encoded, PropWithClips>()
  const propFor = (path: PathToProp, encodedPath: PathToProp_Encoded) => {
    let prop = props.get(encodedPath)
    if (!prop) {
      prop = {path, encodedPath, replace: [], add: []}
      props.set(encodedPath, prop)
    }
    return prop
  }
  let playhead = 0
  const onSeek: Array<() => void> = []

  clips.forEach((clip, i) => {
    const range = sequenceClipRange(clip.clip, sources[i])
    const state: ClipState = {
      clip,
      range,
      end: clip.clip.start + clip.clip.duration,
      phase: 'before',
      sourcePosition: range.from,
    }
    let isUsed = false

    const pathToPlay = paths[i]
    if (pathToPlay) {
      const onObject = createPathOnObject(config, pathToPlay)
      onSeek.push(onObject.invalidate)
      const isAdded = clip.clip.mode === 'add'
      for (const leaf of listPathLeaves(config, isSkippedPath)) {
        if (isAdded && leaf.of === 'rotation') continue
        const read = () => onObject.read(leaf, state.sourcePosition, playhead)
        const prop = propFor(leaf.path, leaf.encodedPath)
        if (isAdded) {
          const valueAtStart = onObject.read(leaf, range.from, playhead)
          prop.add.push({state, read: () => read() - valueAtStart})
        } else {
          prop.replace.push({state, read})
        }
        isUsed = true
      }
    }

    for (const {encodedPath, path, track} of sources[i]) {
      const propConfig =
        !isSkippedPath(path) && getConfigOfPropForClip(config, {path, track})
      if (!propConfig) continue
      const {keyframes} = track
      const isAdded = clip.clip.mode === 'add'
      if (isAdded && propConfig.type !== 'number') continue

      const prop = propFor(path, encodedPath)
      const readTrack = createKeyframedTrackReader(propConfig)
      if (isAdded) {
        const valueAtStart: number = readTrack(keyframes, range.from)
        prop.add.push({
          state,
          read: () => readTrack(keyframes, state.sourcePosition) - valueAtStart,
        })
      } else {
        prop.replace.push({
          state,
          read: () => readTrack(keyframes, state.sourcePosition),
        })
      }
      isUsed = true
    }
    if (isUsed) states.push(state)
  })

  if (states.length === 0) return undefined

  return {
    props,
    seek(position) {
      playhead = position
      for (const fn of onSeek) fn()
      for (const state of states) {
        const {clip} = state.clip
        state.phase =
          position < clip.start
            ? 'before'
            : position <= state.end
              ? 'playing'
              : 'after'
        state.sourcePosition = sequenceClipSourcePosition(
          clip,
          state.range,
          position,
        )
      }
    },
  }
}

/**
 * The prop a source track plays on in an object with this config, by path.
 * `undefined` when there is none, or it takes another type of value.
 */
export function getConfigOfPropForClip(
  config: PropTypeConfig,
  {path, track}: Pick<SequenceClipSourceTrack, 'path' | 'track'>,
): PropTypeConfig_AllSimples | undefined {
  const propConfig = getPropConfigByPath(config, path)
  if (!propConfig || !isPropConfSequencable(propConfig)) return undefined
  return propConfig.deserializeAndSanitize(
    track.keyframes[0].value as never,
  ) === undefined
    ? undefined
    : propConfig
}

/** The clip that sets the prop, if any. */
export function getReplacingClip(
  {replace}: PropWithClips,
  hasOwnKeyframes: boolean,
): ClipOnProp | undefined {
  let playing: ClipOnProp | undefined
  let ended: ClipOnProp | undefined
  for (const clip of replace) {
    const {phase, end} = clip.state
    if (phase === 'playing') playing = clip
    else if (phase === 'after' && !(ended && ended.state.end > end)) {
      ended = clip
    }
  }
  if (playing) return playing
  if (hasOwnKeyframes) return undefined
  return ended ?? replace[0]
}

/** What the prop's `add` clips add up to. */
export function readAddedByClips({add, replace}: PropWithClips): number {
  let lastReplaceStart = -Infinity
  for (const {state} of replace) {
    if (state.phase !== 'before') lastReplaceStart = state.clip.clip.start
  }
  let sum = 0
  for (const {state, read} of add) {
    if (state.phase === 'before') continue
    if (state.phase === 'after' && state.end <= lastReplaceStart) continue
    sum += read() as number
  }
  return sum
}
