import React from 'react'
import styles from './KeyframeRowUI.module.css'

export type SequencerClipBarColorScheme = 'gsap' | 'gsapTimeline' | 'backstage'

/** Holds a clip track's bar. */
export function SequencerClipBarTrackContainer(props: {
  children?: React.ReactNode
}) {
  return <div className={styles.barTrack}>{props.children}</div>
}

/**
 * A bar on a parent row (`.pbar` on the boards) or a GSAP clip row: drag it to
 * move what it spans, or drag its ends ({@link SequencerClipBarEdgeHandle}).
 */
export function SequencerClipBar({
  $colorScheme,
  $interactive,
  ref,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & {
  $colorScheme: SequencerClipBarColorScheme
  $interactive?: boolean
  ref?: React.Ref<HTMLDivElement>
}) {
  return (
    <div
      {...rest}
      ref={ref}
      className={styles.bar}
      data-scheme={$colorScheme}
      data-interactive={$interactive !== false ? '' : undefined}
    />
  )
}

export function SequencerClipBarLabel(props: {children?: React.ReactNode}) {
  return <span className={styles.barLabel}>{props.children}</span>
}

export function SequencerClipBarEdgeHandle(props: {
  $side: 'left' | 'right'
  ref?: React.Ref<HTMLDivElement>
}) {
  return (
    <div ref={props.ref} className={styles.barEdge} data-side={props.$side} />
  )
}
