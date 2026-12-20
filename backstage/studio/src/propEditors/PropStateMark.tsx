import React from 'react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import styles from './PropStateMark.module.css'

export {DIVERGED_FROM_SAVED_STATE_TITLE} from './savedStateTitles'

export type PropStateMarkProps = {
  /** Driven by a sequence: a diamond instead of a dot. */
  sequenced?: boolean
  /** The playhead is on one of its keyframes (draws the ring). */
  onKeyframe?: boolean
  /** Differs from the saved state (yellow). */
  changed?: boolean
  /** Set by code, never saved (outline). */
  transient?: boolean
  /**
   * What clicking does. `sequence` also reveals the filled diamond while the
   * row is hovered; `toggle` adds or removes the keyframe at the playhead.
   */
  action?: 'sequence' | 'toggle'
  onClick?: (e: React.MouseEvent) => void
  label?: string
  tooltip?: React.ReactNode
  /** The sequencer is hovering this prop's keyframe. */
  presencePrimary?: boolean
  attrs?: {[attr: `data-${string}`]: string}
}

/**
 * The mark in a Details row's gutter. See "Prop-state marks" in
 * planning/studio-ui-refresh.md.
 */
export const PropStateMark: React.FC<PropStateMarkProps> = ({
  sequenced,
  onKeyframe,
  changed,
  transient,
  action,
  onClick,
  label,
  tooltip,
  presencePrimary,
  attrs,
}) => {
  const data = {
    'data-prop-mark': '',
    'data-seq': sequenced ? '' : undefined,
    'data-on': sequenced && onKeyframe ? '' : undefined,
    'data-changed': changed ? '' : undefined,
    'data-transient': transient && !changed ? '' : undefined,
    'data-action': action,
    'data-presence': presencePrimary ? 'primary' : undefined,
    ...attrs,
  }
  const mark = action ? (
    <button
      type="button"
      className={styles.mark}
      aria-label={label}
      onClick={onClick}
      {...data}
    >
      <i className={styles.dia} />
    </button>
  ) : (
    <span className={styles.mark} aria-label={label} {...data}>
      <i className={styles.dia} />
    </span>
  )

  return tooltip ? <Tooltip content={tooltip}>{mark}</Tooltip> : mark
}

const Chevron: React.FC = () => (
  <svg
    width="10"
    height="10"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m6 4 4 4-4 4" />
  </svg>
)

export const KeyframeNavButton: React.FC<{
  dir: 'prev' | 'next'
  onClick?: () => void
  presencePrimary?: boolean
  attrs?: {[attr: `data-${string}`]: string}
}> = ({dir, onClick, presencePrimary, attrs}) => (
  <button
    type="button"
    className={styles.navBtn}
    data-dir={dir}
    data-off={onClick ? undefined : ''}
    data-presence={presencePrimary ? 'primary' : undefined}
    aria-label={dir === 'prev' ? 'Previous keyframe' : 'Next keyframe'}
    aria-disabled={onClick ? undefined : true}
    onClick={onClick}
    {...attrs}
  >
    <Chevron />
  </button>
)

/** The gutter slot for a sequenced prop: arrows grow around the mark on hover. */
export const KeyframeNav: React.FC<{children: React.ReactNode}> = ({
  children,
}) => (
  <span className={styles.navSlot}>
    <span className={styles.nav}>{children}</span>
  </span>
)
