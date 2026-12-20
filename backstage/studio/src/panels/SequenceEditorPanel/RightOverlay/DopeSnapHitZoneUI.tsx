import React from 'react'
import DopeSnap from './DopeSnap'
import {includeLockFrameStampAttrs} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider'
import styles from './RightOverlay.module.css'

type DopeSnapHitZoneProps = Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'ref'
> & {
  ref?: React.Ref<HTMLDivElement>
  /** Where it snaps to, in unit space. */
  position: number
  /** This is the thing being dragged, so it doesn't snap to itself. */
  isDragging: boolean
  /** `except-markers`: a marker, which other markers don't snap to. */
  snaps?: 'all' | 'except-markers'
}

/**
 * A snap target: a 12px square centred on `position` (place it with its
 * container). The playhead snaps to it on hover (`data-pos` and the frame
 * stamp lock), and while something is being dragged it takes the pointer and
 * shows the ⸢⸤⸣⸥ corners.
 */
export function DopeSnapHitZone({
  position,
  isDragging,
  snaps = 'all',
  className,
  ...rest
}: DopeSnapHitZoneProps) {
  return (
    <div
      {...rest}
      {...includeLockFrameStampAttrs(position)}
      {...DopeSnap.includePositionSnapAttrs(position)}
      className={className ? `${styles.hitZone} ${className}` : styles.hitZone}
      data-snap-zone=""
      data-snaps={snaps}
      data-dragged={isDragging ? '' : undefined}
    />
  )
}
