import {formatPreviewWindowName} from '@unseenco/backstage-shared/remoteEditorWindow'
import {getBackstageWindowTabId} from '@unseenco/backstage-shared/utils/backstageWindowTabId'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {
  isRemoteEditorWindow,
  openRemoteEditorWindow,
} from '@unseenco/backstage/studio/remoteEditor'
import {useStudioScale} from '@unseenco/backstage/studio/styles/studioScale'
import {Close, Rotate} from '@unseenco/backstage/studio/uiComponents/icons'
import {setPageCovered} from '@unseenco/backstage/studio/UI/coveredPage'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import type {DevicePreviewState} from './previewDevices'
import {
  devices,
  fitScale,
  previewSize,
  previewUrl,
  rotatePreview,
  setPreviewDevice,
} from './previewDevices'
import {forwardShortcuts} from './forwardShortcuts'
import styles from './DevicePreview.module.css'

/** Matches `.bar`'s height and `.root`'s padding and gap. */
const BAR_HEIGHT = 28
const PADDING = 10
const GAP = 8

/** How long a loaded page's Studio may take to connect before we say so. */
const CONNECT_TIMEOUT_MS = 6000

/** The frame's window and document, unless it shows a page we can't reach. */
function reachablePage(frame: HTMLIFrameElement) {
  try {
    const {contentWindow, contentDocument} = frame
    return contentWindow && contentDocument
      ? {window: contentWindow, document: contentDocument}
      : undefined
  } catch {
    return undefined
  }
}

/** Connects the frame to this window's Studio, and says how that went. */
function usePreviewFrame(ref: React.RefObject<HTMLIFrameElement | null>) {
  const [page, setPage] = useState<'loading' | 'loaded' | 'blocked'>('loading')
  const [isLate, setIsLate] = useState(false)
  const connected = useVal(getStudio().preview.pointer.tabId) !== undefined

  // Before the frame's page can run.
  useLayoutEffect(() => {
    const {preview} = getStudio()
    preview.open()
    setPageCovered(true)
    return () => {
      preview.close()
      setPageCovered(false)
    }
  }, [])

  useEffect(() => {
    if (page !== 'loaded' || connected) return
    const timeout = setTimeout(() => setIsLate(true), CONNECT_TIMEOUT_MS)
    return () => {
      clearTimeout(timeout)
      setIsLate(false)
    }
  }, [page, connected])

  const onLoad = () => {
    const loaded = ref.current && reachablePage(ref.current)
    if (!loaded) {
      getStudio().preview.disconnect()
      setPage('blocked')
      return
    }
    setPage('loaded')
    forwardShortcuts(loaded.window)
    loaded.window.addEventListener('pagehide', () => {
      getStudio().preview.disconnect()
      setPage('loading')
    })
  }

  return {isBlocked: page === 'blocked', isLate: isLate && !connected, onLoad}
}

/**
 * The page in a frame of a phone's or tablet's size, over the page itself.
 * Being a window of its own, it gets everything right that depends on the
 * window's size. Studio in the frame shows nothing: this one drives it.
 */
const DevicePreview: React.FC<DevicePreviewState> = (props) => {
  const {viewportWidth, viewportHeight} = useLayoutMode()
  const studioScale = useStudioScale()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const {isBlocked, isLate, onLoad} = usePreviewFrame(frameRef)
  const [frame] = useState(() => ({
    src: previewUrl(),
    name: formatPreviewWindowName(getBackstageWindowTabId()),
  }))

  const size = previewSize(props)
  const {label} = devices[props.device]
  // In screen px, as the page is: Studio's own scale doesn't apply to it.
  const scale = fitScale(size, {
    width: (viewportWidth - 2 * PADDING) * studioScale,
    height: (viewportHeight - 2 * PADDING - BAR_HEIGHT - GAP) * studioScale,
  })
  const scaleInStudio = scale / studioScale

  return (
    <div className={styles.root} data-testid="DevicePreview">
      <div className={styles.bar}>
        <span className={styles.label}>
          {label} <span>{`${size.width} × ${size.height}`}</span>
          {scale < 1 && <span>{`${Math.round(scale * 100)}%`}</span>}
        </span>
        {isLate && (
          <Tooltip
            wrap
            content="Studio didn't start on the page in the preview, so your edits don't show there."
          >
            <span className={styles.warning} tabIndex={0}>
              Not connected
            </span>
          </Tooltip>
        )}
        <Tooltip content="Rotate">
          <IconButton size="sm" label="Rotate" onClick={rotatePreview}>
            <Rotate />
          </IconButton>
        </Tooltip>
        <Tooltip content="Back to full size">
          <IconButton
            size="sm"
            label="Back to full size"
            onClick={() => setPreviewDevice(undefined)}
          >
            <Close />
          </IconButton>
        </Tooltip>
      </div>
      <div
        className={styles.screen}
        style={{
          width: size.width * scaleInStudio,
          height: size.height * scaleInStudio,
        }}
      >
        <iframe
          ref={frameRef}
          {...frame}
          title={`${label} preview`}
          className={styles.frame}
          data-hidden={isBlocked ? '' : undefined}
          style={{...size, transform: `scale(${scaleInStudio})`}}
          onLoad={onLoad}
        />
        {isBlocked && (
          <div className={styles.message} role="alert">
            <strong>This page can’t be previewed here</strong>
            <p>
              It didn’t load inside Studio. Sites can refuse that with an
              X-Frame-Options or frame-ancestors header, and links to other
              sites don’t work in the preview.
            </p>
            {!isRemoteEditorWindow() && (
              <>
                <p>
                  Open remote mode instead, and use your browser’s device
                  emulation on the page.
                </p>
                <Button onClick={openRemoteEditorWindow}>
                  Open in remote mode
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default DevicePreview
