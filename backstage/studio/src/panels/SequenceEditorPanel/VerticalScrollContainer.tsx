import noop from '@unseenco/backstage-shared/utils/noop'
import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {zIndexes} from './SequenceEditorPanel'
import styles from './VerticalScrollContainer.module.css'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import {topStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/rulerConstants'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'
import {
  SequencerRowWindowProvider,
  SequencerRowWindowState,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'

type ReceiveVerticalWheelEventFn = (ev: Pick<WheelEvent, 'deltaY'>) => void

const ctx = createContext<ReceiveVerticalWheelEventFn>(noop)

const scrollByContext = createContext<(deltaY: number) => void>(noop)

const revealContext = createContext<(top: number, height: number) => void>(noop)

/** What covers the top of the rows, and the scrollbar under them. */
const insetTop = transportStripHeight + topStripHeight
const insetBottom = 12

/**
 * See {@link VerticalScrollContainer} and references for how to use this.
 */
export const useReceiveVerticalWheelEvent = (): ReceiveVerticalWheelEventFn =>
  useContext(ctx)

export function useVerticalScrollContainerScrollBy(): (deltaY: number) => void {
  return useContext(scrollByContext)
}

/** Scrolls a row into view, if it isn't: `top` as in the sequencer's tree. */
export function useVerticalScrollContainerReveal() {
  return useContext(revealContext)
}

/**
 * This is used in the sequence editor where we block wheel events to handle
 * pan/zoom on the time axis. The issue this solves, is that when blocking those
 * wheel events, we prevent the vertical scroll events from being fired. This container
 * comes with a context and a hook (see {@link useReceiveVerticalWheelEvent}) that allows
 * the code that traps the wheel events to pass them to the vertical scroller root, which
 * we then use to manually dispatch scroll events.
 */
const VerticalScrollContainer: React.FC<{
  children: React.ReactNode
  /** The container's height, which decides which rows are virtualised away. */
  viewportHeight: number
}> = (props) => {
  const ref = useRef<HTMLDivElement | null>(null)
  const [rowWindow] = useState(
    () => new SequencerRowWindowState(props.viewportHeight),
  )
  useLayoutEffect(() => {
    rowWindow.setHeight(props.viewportHeight)
  }, [rowWindow, props.viewportHeight])
  const receiveVerticalWheelEvent = useCallback<ReceiveVerticalWheelEventFn>(
    (event) => {
      ref.current!.scrollBy(0, event.deltaY)
    },
    [],
  )
  const reveal = useCallback((top: number, height: number) => {
    const el = ref.current!
    const above = top - insetTop
    const below = top + height + insetBottom - el.clientHeight
    if (el.scrollTop > above || below > above) el.scrollTop = above
    else if (el.scrollTop < below) el.scrollTop = below
  }, [])

  return (
    <scrollByContext.Provider
      value={(deltaY) => {
        ref.current?.scrollBy(0, deltaY)
      }}
    >
      <ctx.Provider value={receiveVerticalWheelEvent}>
        <revealContext.Provider value={reveal}>
          <SequencerRowWindowProvider value={rowWindow}>
            <ScrollArea
              viewportRef={ref}
              viewportClassName={styles.viewport}
              // the bar runs between the ruler and the horizontal scrollbar
              insetTop={insetTop}
              insetBottom={insetBottom}
              // inline: Base UI sets the root's `position: relative` inline
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: zIndexes.scrollableArea,
              }}
              data-sequence-editor-vertical-scroll=""
              onScroll={(event) => {
                rowWindow.setScrollTop(event.currentTarget.scrollTop)
              }}
            >
              {props.children}
            </ScrollArea>
          </SequencerRowWindowProvider>
        </revealContext.Provider>
      </ctx.Provider>
    </scrollByContext.Provider>
  )
}

export default VerticalScrollContainer
