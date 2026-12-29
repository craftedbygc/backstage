import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import React from 'react'
import ReactDOM from 'react-dom'
import {useStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import styles from './PropStateMark.module.css'

export {DIVERGED_FROM_SAVED_STATE_TITLE} from './savedStateTitles'

type PropStateMarkProps = {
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
  /** A visual copy (the keyframe pill's): out of the tab order and hidden from AT. */
  passive?: boolean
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
  passive,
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
      tabIndex={passive ? -1 : undefined}
      aria-hidden={passive ? true : undefined}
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
  /** In the pill, reached by the arrow keys from the mark. */
  passive?: boolean
}> = ({dir, onClick, presencePrimary, attrs, passive}) => (
  <button
    type="button"
    className={styles.navBtn}
    data-dir={dir}
    data-off={onClick ? undefined : ''}
    data-presence={presencePrimary ? 'primary' : undefined}
    aria-label={dir === 'prev' ? 'Previous keyframe' : 'Next keyframe'}
    aria-disabled={onClick ? undefined : true}
    tabIndex={passive ? -1 : undefined}
    onClick={onClick}
    {...attrs}
  >
    <Chevron />
  </button>
)

/** At most one pill is open: opening one closes the last. */
let closeActivePill: (() => void) | null = null

const PILL_W = 40
const PILL_H = 22

/**
 * The sequencer's version: the arrows are always beside the mark, with no pill
 * and no hover needed.
 */
export const KeyframeNavInline: React.FC<{
  prev: React.ReactNode
  mark: React.ReactNode
  next: React.ReactNode
}> = ({prev, mark, next}) => (
  <span className={styles.navInline}>
    {prev}
    {mark}
    {next}
  </span>
)

/**
 * The gutter slot for a sequenced prop. Resting, it's the mark alone. While
 * the mark is hovered (or the mark has keyboard focus) a single pill with the
 * previous/next arrows is portalled into Studio's overlay layer, centred on
 * the mark, so it can extend past the pane's edge. Arrow keys move focus
 * between the mark and the arrows.
 */
export const KeyframeNav: React.FC<{
  prev: React.ReactElement<React.ComponentProps<typeof KeyframeNavButton>>
  mark: React.ReactElement<PropStateMarkProps>
  next: React.ReactElement<React.ComponentProps<typeof KeyframeNavButton>>
}> = ({prev, mark, next}) => {
  const container = useStudioPortalContainer()
  const slotRef = React.useRef<HTMLSpanElement>(null)
  const pillRef = React.useRef<HTMLSpanElement>(null)
  const held = React.useRef({row: false, pill: false, focus: false})
  const timer = React.useRef<number | undefined>(undefined)
  const [rect, setRect] = React.useState<DOMRect | null>(null)
  const [markFocused, setMarkFocused] = React.useState(false)
  const open = rect !== null

  const forceClose = React.useCallback(() => {
    window.clearTimeout(timer.current)
    held.current = {row: false, pill: false, focus: false}
    setRect(null)
    setMarkFocused(false)
  }, [])

  const sync = React.useCallback(() => {
    window.clearTimeout(timer.current)
    const h = held.current
    if (h.row || h.pill || h.focus) {
      setRect((r) => {
        if (r) return r
        if (closeActivePill && closeActivePill !== forceClose) closeActivePill()
        closeActivePill = forceClose
        return slotRef.current?.getBoundingClientRect() ?? null
      })
    } else {
      // Leaving the row for the pill (or back) takes a moment.
      timer.current = window.setTimeout(() => setRect(null), 80)
    }
  }, [forceClose])

  React.useEffect(() => {
    // Only the mark itself opens the pill, not the whole row.
    const row = slotRef.current
    if (!row) return
    const on = () => {
      held.current.row = true
      sync()
    }
    const off = () => {
      held.current.row = false
      sync()
    }
    row.addEventListener('pointerenter', on)
    row.addEventListener('pointerleave', off)
    return () => {
      row.removeEventListener('pointerenter', on)
      row.removeEventListener('pointerleave', off)
      window.clearTimeout(timer.current)
      if (closeActivePill === forceClose) closeActivePill = null
    }
  }, [sync, forceClose])

  // Scrolling, moving or resizing the pane moves the mark: close.
  React.useEffect(() => {
    if (!open) return
    let raf = 0
    const watch = () => {
      const now = slotRef.current?.getBoundingClientRect()
      if (
        !now ||
        Math.abs(now.x - rect.x) > 0.5 ||
        Math.abs(now.y - rect.y) > 0.5
      ) {
        forceClose()
        return
      }
      raf = requestAnimationFrame(watch)
    }
    raf = requestAnimationFrame(watch)
    return () => cancelAnimationFrame(raf)
  }, [open, rect, forceClose])

  const onFocus = (e: React.FocusEvent) => {
    if (!(e.target as Element).matches(':focus-visible')) return
    held.current.focus = true
    setMarkFocused(e.target === slotRef.current?.querySelector('button'))
    sync()
  }
  const onBlur = (e: React.FocusEvent) => {
    const to = e.relatedTarget as Node | null
    if (to && (slotRef.current?.contains(to) || pillRef.current?.contains(to)))
      return
    held.current.focus = false
    setMarkFocused(false)
    sync()
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const pill = pillRef.current?.querySelectorAll('button')
    const real = slotRef.current?.querySelector('button')
    if (!pill || pill.length < 3 || !real) return
    const order = [pill[0], real, pill[2]] as HTMLElement[]
    const i = order.indexOf(e.target as HTMLElement)
    if (i < 0) return
    const j = Math.min(2, Math.max(0, i + (e.key === 'ArrowLeft' ? -1 : 1)))
    e.preventDefault()
    order[j].focus()
  }

  const passiveMark = React.cloneElement(mark, {
    passive: true,
    attrs: {...mark.props.attrs, ...(markFocused ? {'data-kf-focus': ''} : {})},
  })

  return (
    <span
      className={styles.navSlot}
      ref={slotRef}
      data-open={open ? '' : undefined}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      {mark}
      {open &&
        container &&
        ReactDOM.createPortal(
          <span
            ref={pillRef}
            className={styles.nav}
            style={{
              left: toStudioPx(rect.x + rect.width / 2) - PILL_W / 2,
              top: toStudioPx(rect.y + rect.height / 2) - PILL_H / 2,
            }}
            onPointerEnter={() => {
              held.current.pill = true
              sync()
            }}
            onPointerLeave={() => {
              held.current.pill = false
              sync()
            }}
            onFocus={onFocus}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
          >
            {React.cloneElement(prev, {passive: true})}
            {passiveMark}
            {React.cloneElement(next, {passive: true})}
          </span>,
          container,
        )}
    </span>
  )
}
