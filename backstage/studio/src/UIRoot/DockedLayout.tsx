import {
  getStudioRect,
  useStudioScale,
} from '@unseenco/backstage/studio/styles/studioScale'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {isRemoteEditorWindow} from '@unseenco/backstage/studio/remoteEditor'
import {useVal} from '@unseenco/backstage/react'
import React, {useLayoutEffect, useRef} from 'react'
import styles from './DockedLayout.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {useLayoutMode} from './LayoutModeContext'
import DockResizeHandle from './DockResizeHandle'
import DevicePreview from '@unseenco/backstage/studio/devicePreview/DevicePreview'
import {useDevicePreview} from '@unseenco/backstage/studio/devicePreview/usePreviewSizes'
import {notifyDockedResize} from '@unseenco/backstage/studio/UI/dockedViewport'
import {
  applyDockedPageViewport,
  clearDockedPageViewport,
} from './syncDockedPageViewport'
import {
  resetDockedToolbarHeight,
  setDockedToolbarHeight,
} from './dockedToolbarHeight'

const DockedGridArea = {
  toolbar: 'toolbar',
  outline: 'outline',
  viewport: 'viewport',
  panes: 'panes',
  details: 'details',
  sequencer: 'sequencer',
} as const

type SlotProps = {children?: React.ReactNode}

export const MeasuredDockedToolbarSlot: React.FC<SlotProps> = ({children}) => {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return

    const updateHeight = () => {
      setDockedToolbarHeight(getStudioRect(el).height)
    }

    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(el)

    return () => {
      observer.disconnect()
      resetDockedToolbarHeight()
    }
  }, [])

  return (
    <div ref={ref} className={cx(styles.slot, styles.toolbar)}>
      {children}
    </div>
  )
}

export const DockedOutlineSlot: React.FC<SlotProps> = ({children}) => {
  const {outlineWidth} = useLayoutMode()
  return (
    <div
      className={cx(
        styles.slot,
        styles.outline,
        outlineWidth === 0 && styles.hidden,
      )}
    >
      <div className={styles.pane}>{children}</div>
      {outlineWidth > 0 && <DockResizeHandle edge="outlineRight" />}
    </div>
  )
}

export const DockedViewportSlot: React.FC = () => {
  const preview = useDevicePreview()
  return (
    <div className={styles.viewport}>
      {preview && <DevicePreview {...preview} />}
    </div>
  )
}

/** The column of extension panes, there only while one is docked in it. */
export const DockedPanesSlot: React.FC<SlotProps> = ({children}) => (
  <div className={cx(styles.slot, styles.panes)}>
    <div className={styles.pane}>{children}</div>
    <DockResizeHandle edge="panesLeft" />
  </div>
)

export const DockedDetailsSlot: React.FC<SlotProps> = ({children}) => {
  const {detailsWidth} = useLayoutMode()
  return (
    <div
      className={cx(
        styles.slot,
        styles.details,
        detailsWidth === 0 && styles.hidden,
      )}
    >
      <div className={styles.pane}>{children}</div>
      {detailsWidth > 0 && <DockResizeHandle edge="detailsLeft" />}
    </div>
  )
}

export const DockedSequencerSlot: React.FC<SlotProps> = ({children}) => (
  <div className={cx(styles.slot, styles.sequencer)}>
    <div className={styles.pane}>{children}</div>
    <DockResizeHandle edge="sequencerTop" />
  </div>
)

/** Grid tracks for the panes that are showing; hidden panes take no gutter. */
function gridTemplate(
  outlineWidth: number,
  panesWidth: number,
  detailsWidth: number,
  sequencerHeight: number,
): React.CSSProperties {
  const middle = [
    outlineWidth > 0 ? DockedGridArea.outline : null,
    DockedGridArea.viewport,
    panesWidth > 0 ? DockedGridArea.panes : null,
    detailsWidth > 0 ? DockedGridArea.details : null,
  ].filter((area): area is NonNullable<typeof area> => area !== null)
  const rows = [
    middle.map(() => DockedGridArea.toolbar),
    middle,
    ...(sequencerHeight > 0
      ? [middle.map(() => DockedGridArea.sequencer)]
      : []),
  ]
  return {
    gridTemplateAreas: rows.map((row) => `'${row.join(' ')}'`).join(' '),
    gridTemplateColumns: [
      outlineWidth > 0 ? `${outlineWidth}px` : null,
      'minmax(0, 1fr)',
      panesWidth > 0 ? `${panesWidth}px` : null,
      detailsWidth > 0 ? `${detailsWidth}px` : null,
    ]
      .filter(Boolean)
      .join(' '),
    gridTemplateRows: [
      'auto',
      'minmax(0, 1fr)',
      sequencerHeight > 0 ? `${sequencerHeight}px` : null,
    ]
      .filter(Boolean)
      .join(' '),
  }
}

const DockedLayout: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {
    viewportInsets,
    viewportWidth,
    viewportHeight,
    outlineWidth,
    panesWidth,
    detailsWidth,
    sequencerHeight,
    isDocked,
  } = useLayoutMode()
  const scale = useStudioScale()
  const visibilityState = useVal(getStudio().atomP.ahistoric.visibilityState)
  const isStudioHidden =
    !isRemoteEditorWindow() && visibilityState === 'everythingIsHidden'

  useLayoutEffect(() => {
    if (!isDocked || isStudioHidden) {
      clearDockedPageViewport()
      notifyDockedResize(null)
      return
    }

    // The page isn't scaled, so its rect is in screen px.
    const viewport = {
      top: viewportInsets.top * scale,
      left: viewportInsets.left * scale,
      width: viewportWidth * scale,
      height: viewportHeight * scale,
    }

    applyDockedPageViewport(viewport)
    notifyDockedResize(viewport)

    return () => {
      clearDockedPageViewport()
      notifyDockedResize(null)
    }
  }, [
    isDocked,
    isStudioHidden,
    viewportInsets.top,
    viewportInsets.left,
    viewportWidth,
    viewportHeight,
    scale,
  ])

  return (
    <div
      className={styles.grid}
      style={gridTemplate(
        outlineWidth,
        panesWidth,
        detailsWidth,
        sequencerHeight,
      )}
    >
      {children}
    </div>
  )
}

export default DockedLayout
