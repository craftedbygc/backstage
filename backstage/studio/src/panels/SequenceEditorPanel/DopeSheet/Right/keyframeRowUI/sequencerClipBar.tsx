import React from 'react'
import styles from './KeyframeRowUI.module.css'

export type SequencerClipBarColorScheme =
  | 'backstage'
  | 'gsap'
  | 'gsapTimeline'
  | 'gsapChild'
  | 'scrollTrigger'
  | 'scrollTriggerChild'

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
  $selected,
  $depth,
  ref,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & {
  $colorScheme: SequencerClipBarColorScheme
  $interactive?: boolean
  /** Its object is in the sequencer selection (`.clip.sel`). */
  $selected?: boolean
  /** Nesting level of a parent-row bar; deeper levels are tinted lighter. */
  $depth?: number
  ref?: React.Ref<HTMLDivElement>
}) {
  return (
    <div
      {...rest}
      ref={ref}
      className={styles.bar}
      data-scheme={$colorScheme}
      data-interactive={$interactive !== false ? '' : undefined}
      data-sel={$selected ? '' : undefined}
      data-depth={$depth === undefined ? undefined : Math.min($depth, 3)}
    />
  )
}

export function SequencerClipBarLabel(props: {
  children?: React.ReactNode
  /** Quieter text after the label, e.g. a clip's duration. */
  hint?: React.ReactNode
}) {
  return (
    <span className={styles.barLabel}>
      {props.children}
      {props.hint !== undefined && (
        <span className={styles.barHint}>{props.hint}</span>
      )}
    </span>
  )
}

export function SequencerClipBarEdgeHandle(props: {
  $side: 'left' | 'right'
  ref?: React.Ref<HTMLDivElement>
}) {
  return (
    <div ref={props.ref} className={styles.barEdge} data-side={props.$side} />
  )
}
