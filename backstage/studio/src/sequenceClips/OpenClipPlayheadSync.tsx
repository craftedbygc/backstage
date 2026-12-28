import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type Sequence from '@unseenco/backstage/sequences/Sequence'
import type {Pointer, Ticker} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import {
  clipToSourceTime,
  sourceToClipTime,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {syncPageScrollToSequencePosition} from '@unseenco/backstage/studio/sheets/syncPageScrollToSequencePosition'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {clamp} from 'lodash-es'
import type React from 'react'
import {useEffect} from 'react'
import {getClipTimeMap, getOpenClip} from './openClip'

/** Closer than this, the two playheads agree. In the source's unit. */
const TOLERANCE = 5e-4

/** Links them until the returned function is called. */
export function linkPlayheads(
  hostSequence: Sequence,
  sourceSequence: Sequence,
  ticker: Ticker,
): () => void {
  /** Where the source's playhead was put, to tell when something else moves it. */
  let synced = sourceSequence.position

  const stopFollowingHost = prism(() => {
    const open = getOpenClip()
    return (
      open &&
      clipToSourceTime(
        getClipTimeMap(open.host, open.clip),
        val(hostSequence.positionPrism),
      )
    )
  }).onChange(
    ticker,
    (position) => {
      if (position === undefined) return
      // Exactly on a keyframe, without the noise of the conversion
      const onGrid = sourceSequence.closestGridPosition(position)
      const next = clamp(
        Math.abs(onGrid - position) < TOLERANCE ? onGrid : position,
        0,
        sourceSequence.length,
      )
      if (Math.abs(next - sourceSequence.position) < TOLERANCE) return
      sourceSequence.position = next
      synced = sourceSequence.position
    },
    true,
  )

  const stopFollowingSource = sourceSequence.positionPrism.onChange(
    ticker,
    (position) => {
      if (position === synced) return
      synced = position
      const open = getOpenClip()
      if (!open) return
      const {start, duration, cycleDuration} = open.clip.clip
      const map = getClipTimeMap(open.host, open.clip)
      let next = sourceToClipTime(map, position)
      if (cycleDuration) {
        // The end of a cycle is also the start of the next. Stay in this one.
        const cycle = Math.floor(
          (hostSequence.position - start) / cycleDuration + 1e-6,
        )
        const last = Math.ceil(duration / cycleDuration - 1e-6) - 1
        const end = start + (clamp(cycle, 0, last) + 1) * cycleDuration
        next = Math.min(next, end - cycleDuration * 1e-5)
      }
      hostSequence.position = clamp(next, 0, hostSequence.length)
      syncPageScrollToSequencePosition(open.host.sheet)
    },
  )

  return () => {
    stopFollowingHost()
    stopFollowingSource()
  }
}

/**
 * While a clip is unfolded, its source's playhead is where the sequencer's is
 * in the clip. So the keyframe buttons and the details pane work on the source
 * at the time that shows. Jumping to one of its keyframes moves the
 * sequencer's playhead along.
 */
const OpenClipPlayheadSync: React.FC<{layoutP: Pointer<{sheet: Sheet}>}> = ({
  layoutP,
}) => {
  const read = (pick: 'host' | 'sourceObject') => () => {
    const open = getOpenClip()
    // A path has no playhead of its own
    return open && !open.pathProp && open.host.sheet === val(layoutP.sheet)
      ? getStudioSequence(open[pick].sheet)
      : undefined
  }
  const hostSequence = usePrism(read('host'), [layoutP])
  const sourceSequence = usePrism(read('sourceObject'), [layoutP])

  useEffect(() => {
    if (!hostSequence || !sourceSequence) return
    return linkPlayheads(hostSequence, sourceSequence, getStudio().ticker)
  }, [hostSequence, sourceSequence])

  return null
}

export default OpenClipPlayheadSync
