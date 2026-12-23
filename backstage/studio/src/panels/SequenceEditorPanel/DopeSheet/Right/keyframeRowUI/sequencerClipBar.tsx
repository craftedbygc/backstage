import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import React from 'react'
import styles from './KeyframeRowUI.module.css'

type SequencerClipBarColorScheme =
  | 'backstage'
  | 'sequenceClip'
  | 'gsap'
  | 'gsapTimeline'
  | 'gsapChild'
  | 'gsapPart'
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
  $broken,
  ref,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & {
  $colorScheme: SequencerClipBarColorScheme
  $interactive?: boolean
  /** Its object is in the sequencer selection (`.clip.sel`). */
  $selected?: boolean
  /** Nesting level of a parent-row bar; deeper levels are tinted lighter. */
  $depth?: number
  /** It does nothing, because what it plays is gone. */
  $broken?: boolean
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
      data-broken={$broken ? '' : undefined}
      data-depth={$depth === undefined ? undefined : Math.min($depth, 3)}
    />
  )
}

/** What is trimmed off one end of a clip, faint next to its bar. In px. */
export function SequencerClipBarGhost({
  side,
  ...style
}: {
  side: 'left' | 'right'
  left: number
  width: number
}) {
  return (
    <div
      className={styles.barGhost}
      style={style}
      data-side={side}
      data-testid="sequence-clip-ghost"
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

/** Shows that a clip is eased, as its curve. Goes after the label. */
export function SequencerClipBarEaseMark({
  ease: [x1, y1, x2, y2],
}: {
  ease: readonly [number, number, number, number]
}) {
  return (
    <svg className={styles.barEase} viewBox="0 0 10 8" aria-hidden="true">
      <path d={`M0 8C${x1 * 10} ${8 - y1 * 8} ${x2 * 10} ${8 - y2 * 8} 10 0`} />
    </svg>
  )
}

/** A line at each place a looping clip starts over, in px from the bar's start. */
export function SequencerClipBarRepeatMarks({
  positions,
}: {
  positions: number[]
}) {
  return positions.map((left, i) => (
    <span key={i} className={styles.barRepeat} style={{left}} />
  ))
}

/**
 * A label of a timeline clip, in px from the bar's start: a small flag on its top
 * edge, with its name next to it when there is room and else in a tooltip.
 */
export function SequencerClipBarLabelMark({
  names,
  left,
  isNamed,
  onHoverChange,
}: {
  names: string[]
  left: number
  isNamed: boolean
  /** The bar has a tooltip too, which should stay closed meanwhile. */
  onHoverChange: (isHovered: boolean) => void
}) {
  const text = names.join(', ')
  return (
    <>
      {isNamed && (
        <span className={styles.barMarkName} style={{left}}>
          {text}
        </span>
      )}
      <Tooltip content={text}>
        <span
          className={styles.barMark}
          style={{left}}
          data-testid="clip-label-mark"
          onMouseEnter={() => onHoverChange(true)}
          onMouseLeave={() => onHoverChange(false)}
        />
      </Tooltip>
    </>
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
