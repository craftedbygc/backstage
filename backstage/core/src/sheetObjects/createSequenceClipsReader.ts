import createKeyframedTrackReader from '@unseenco/backstage-shared/sequence/readKeyframedTrack'
import {
  sequenceClipRange,
  sequenceClipSourcePosition,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {
  SequenceClip,
  SequenceClipRange,
  SequenceClipSourceTrack,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {
  getPropConfigByPath,
  isPropConfSequencable,
} from '@unseenco/backstage-shared/propTypes/utils'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {SequenceClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from './SheetObject'
import createTreeReader from './createTreeReader'

export type IClipsReader = (
  position: number,
  /** The values of the object's own keyframes. */
  own: SerializableMap,
  /** All its values without the clips. */
  base: SerializableMap,
) => SerializableMap

/** A clip, and where it is at the position being read. */
type ClipState = {
  clip: SequenceClipTrack
  range: SequenceClipRange
  end: number
  phase: 'before' | 'playing' | 'after'
  sourcePosition: number
}

/** One clip's part in one prop. */
type ClipOnProp = {state: ClipState; read: () => SerializableValue}

/**
 * Creates a function that reads what an object's clips do to its props:
 *
 * - `replace` clips set the prop while they play, the one that started last on
 *   top. Outside them its own keyframes apply, or if there are none, the last
 *   value of the clip that ended last (before any clip: the first value of the
 *   first one).
 * - `add` clips add how far the source has moved since the clip started, and
 *   keep that when they end, until a `replace` clip starts.
 *
 * All that depends on the state is worked out here, once, so that reading a
 * frame costs about as much as reading keyframes does.
 *
 * @returns `undefined` when no clip has a source with a prop the object has too.
 */
export default function createSequenceClipsReader(
  obj: SheetObject,
  config: PropTypeConfig,
  /** By start. */
  clips: ReadonlyArray<SequenceClip>,
  /** The source tracks of each clip. */
  sources: ReadonlyArray<ReadonlyArray<SequenceClipSourceTrack>>,
): IClipsReader | undefined {
  const states: ClipState[] = []
  const props = new Map<
    string,
    {path: PathToProp; replace: ClipOnProp[]; add: ClipOnProp[]}
  >()

  clips.forEach(({clip}, i) => {
    const range = sequenceClipRange(clip, sources[i])
    const state: ClipState = {
      clip,
      range,
      end: clip.start + clip.duration,
      phase: 'before',
      sourcePosition: range.from,
    }
    let isUsed = false

    for (const {encodedPath, path, track} of sources[i]) {
      if (obj.template.isNonSequencablePropPath(path)) continue
      const propConfig = getPropConfigByPath(config, path)
      if (!propConfig || !isPropConfSequencable(propConfig)) continue
      const {keyframes} = track
      // The same path can be another type of prop on the source
      if (
        propConfig.deserializeAndSanitize(keyframes[0].value as never) ===
        undefined
      ) {
        continue
      }

      let prop = props.get(encodedPath)
      if (!prop) props.set(encodedPath, (prop = {path, replace: [], add: []}))
      const readTrack = createKeyframedTrackReader(propConfig)

      if (clip.mode !== 'add') {
        prop.replace.push({
          state,
          read: () => readTrack(keyframes, state.sourcePosition),
        })
      } else if (propConfig.type === 'number') {
        const valueAtStart: number = readTrack(keyframes, range.from)
        prop.add.push({
          state,
          read: () => readTrack(keyframes, state.sourcePosition) - valueAtStart,
        })
      } else {
        if (prop.replace.length === 0) props.delete(encodedPath)
        continue
      }
      isUsed = true
    }
    if (isUsed) states.push(state)
  })

  if (states.length === 0) return undefined

  const readProps = createTreeReader(
    [...props.values()].map(({path, replace, add}) => ({
      path,
      read: (own: SerializableMap, base: SerializableMap) => {
        const replaced = replace.length > 0 && readReplaced(replace, own, path)
        const value = replaced ? replaced.read() : getDeep(base, path)
        return add.length > 0 && typeof value === 'number'
          ? value + readAdded(add, replace)
          : (value as SerializableValue)
      },
    })),
  )

  return (position, own, base) => {
    for (const state of states) {
      state.phase =
        position < state.clip.start
          ? 'before'
          : position <= state.end
            ? 'playing'
            : 'after'
      state.sourcePosition = sequenceClipSourcePosition(
        state.clip,
        state.range,
        position,
      )
    }
    return readProps(own, base)
  }
}

/** The clip that sets the prop, if any. */
function readReplaced(
  clips: ClipOnProp[],
  own: SerializableMap,
  path: PathToProp,
): ClipOnProp | undefined {
  let playing: ClipOnProp | undefined
  let ended: ClipOnProp | undefined
  for (const clip of clips) {
    const {phase, end} = clip.state
    if (phase === 'playing') playing = clip
    else if (phase === 'after' && !(ended && ended.state.end > end)) {
      ended = clip
    }
  }
  if (playing) return playing
  if (getDeep(own, path) !== undefined) return undefined
  return ended ?? clips[0]
}

function readAdded(clips: ClipOnProp[], replace: ClipOnProp[]): number {
  let lastReplaceStart = -Infinity
  for (const {state} of replace) {
    if (state.phase !== 'before') lastReplaceStart = state.clip.start
  }
  let sum = 0
  for (const {state, read} of clips) {
    if (state.phase === 'before') continue
    if (state.phase === 'after' && state.end <= lastReplaceStart) continue
    sum += read() as number
  }
  return sum
}
