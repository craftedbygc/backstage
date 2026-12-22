import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import React, {useCallback, useLayoutEffect, useState} from 'react'
import {ScrollArea as BaseScrollArea} from '@base-ui/react/scroll-area'
import styles from './ScrollArea.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

export type ScrollAreaProps = {
  children: React.ReactNode
  /**
   * Classes for the viewport, the element that scrolls. Give it the scroll
   * container's own class (padding, flex layout, gap); its `overflow` and
   * scrollbar styles are replaced.
   */
  viewportClassName?: string
  /** Classes for the outer box, which takes the container's place in its parent. */
  className?: string
  /** Which way the content scrolls (default `vertical`). */
  orientation?: 'vertical' | 'horizontal' | 'both'
  /**
   * Grows to fill a flex parent (`flex: 1`), for a pane's main list. Without
   * it the area is as big as its content and shrinks when its parent is too
   * small.
   */
  grow?: boolean
  /** The viewport, e.g. to read or set its scroll position. */
  viewportRef?: React.Ref<HTMLDivElement>
  /** Pins the scrollbars visible, for the gallery. */
  'data-pin'?: 'hover'
  /** Inline styles for the outer box. */
  style?: React.CSSProperties
  /**
   * Extra room above and below the vertical scrollbar, for bars drawn over
   * the viewport from outside it (the sequencer's ruler, its horizontal
   * scrollbar). Sticky children inside the viewport are measured anyway.
   */
  insetTop?: number
  insetBottom?: number
} & Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'className' | 'children' | 'style'
>

const overflowStyles: Record<
  NonNullable<ScrollAreaProps['orientation']>,
  React.CSSProperties
> = {
  vertical: {overflowX: 'hidden', overflowY: 'auto'},
  horizontal: {overflowX: 'auto', overflowY: 'hidden'},
  both: {overflow: 'auto'},
}

/**
 * Studio's scroll container (Base UI Scroll Area): native scrolling with the
 * browser's scrollbar hidden and a thin overlay thumb that shows while the
 * area is hovered or scrolling. The sequencer keeps its own horizontal bar.
 *
 * Swap a scrolling `div` for it and pass the div's class as
 * `viewportClassName`; refs and scroll handlers go on the viewport too.
 *
 * Sticky children at the top of the viewport (a pane's title bar, a filter
 * row) are measured, and the vertical scrollbar starts below them.
 *
 * ```tsx
 * <ScrollArea grow viewportClassName={styles.list}>{rows}</ScrollArea>
 * ```
 */
export function ScrollArea({
  children,
  viewportClassName,
  className,
  orientation = 'vertical',
  grow,
  viewportRef,
  'data-pin': pin,
  style,
  insetTop = 0,
  insetBottom = 0,
  ...viewportProps
}: ScrollAreaProps) {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const [stickyTop, setStickyTop] = useState(0)
  const refViewport = useCallback(
    (el: HTMLDivElement | null) => {
      setViewport(el)
      if (typeof viewportRef === 'function') viewportRef(el)
      else if (viewportRef) {
        ;(
          viewportRef as React.MutableRefObject<HTMLDivElement | null>
        ).current = el
      }
    },
    [viewportRef],
  )
  useStickyTop(viewport, setStickyTop)

  return (
    <BaseScrollArea.Root
      className={cx(styles.root, className)}
      style={
        {
          ...style,
          '--sticky-top': `${stickyTop + insetTop}px`,
          '--inset-bottom': `${insetBottom}px`,
        } as React.CSSProperties
      }
      data-grow={grow ? '' : undefined}
      data-pin={pin}
    >
      <BaseScrollArea.Viewport
        tabIndex={-1}
        {...viewportProps}
        ref={refViewport}
        className={cx(styles.viewport, viewportClassName)}
        style={overflowStyles[orientation]}
      >
        {children}
      </BaseScrollArea.Viewport>
      {orientation !== 'horizontal' && (
        <BaseScrollArea.Scrollbar
          orientation="vertical"
          className={styles.scrollbar}
        >
          <BaseScrollArea.Thumb className={styles.thumb} />
        </BaseScrollArea.Scrollbar>
      )}
      {orientation !== 'vertical' && (
        <BaseScrollArea.Scrollbar
          orientation="horizontal"
          className={styles.scrollbar}
        >
          <BaseScrollArea.Thumb className={styles.thumb} />
        </BaseScrollArea.Scrollbar>
      )}
    </BaseScrollArea.Root>
  )
}

/**
 * Reports the height of the sticky children that lead the viewport (those
 * with `position: sticky`, in order from the first), so the vertical
 * scrollbar can start below them. Follows children being added or removed
 * and their size changing.
 */
function useStickyTop(
  viewport: HTMLElement | null,
  onChange: (height: number) => void,
) {
  useLayoutEffect(() => {
    if (!viewport) return
    const win = viewport.ownerDocument.defaultView ?? window
    let observed: Element[] = []
    const resizeObserver = new win.ResizeObserver(() => measure())

    function measure() {
      const sticky: HTMLElement[] = []
      for (const child of Array.from(viewport!.children)) {
        if (!(child instanceof win.HTMLElement)) break
        if (win.getComputedStyle(child).position !== 'sticky') break
        sticky.push(child)
      }
      const last = sticky[sticky.length - 1]
      onChange(
        last
          ? Math.round(
              toStudioPx(
                last.getBoundingClientRect().bottom -
                  viewport!.getBoundingClientRect().top,
              ),
            )
          : 0,
      )
      if (
        sticky.length !== observed.length ||
        sticky.some((el, i) => el !== observed[i])
      ) {
        resizeObserver.disconnect()
        sticky.forEach((el) => resizeObserver.observe(el))
        observed = sticky
      }
    }

    const mutationObserver = new win.MutationObserver(measure)
    mutationObserver.observe(viewport, {childList: true})
    measure()
    return () => {
      mutationObserver.disconnect()
      resizeObserver.disconnect()
    }
  }, [viewport, onChange])
}
