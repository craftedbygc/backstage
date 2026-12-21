import React from 'react'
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
 * area is hovered or scrolling. The sequencer keeps its own scrollbars.
 *
 * Swap a scrolling `div` for it and pass the div's class as
 * `viewportClassName`; refs and scroll handlers go on the viewport too.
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
  ...viewportProps
}: ScrollAreaProps) {
  return (
    <BaseScrollArea.Root
      className={cx(styles.root, className)}
      data-grow={grow ? '' : undefined}
      data-pin={pin}
    >
      <BaseScrollArea.Viewport
        tabIndex={-1}
        {...viewportProps}
        ref={viewportRef}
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
