import {formatPreviewWindowName} from '@unseenco/backstage-shared/remoteEditorWindow'
import type {PageSize} from '@unseenco/backstage-shared/devServerProtocol'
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
import {
  ArrowClockwise,
  Close,
  Rotate,
} from '@unseenco/backstage/studio/uiComponents/icons'
import {setPageCovered} from '@unseenco/backstage/studio/UI/coveredPage'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import type {Preset} from './previewDevices'
import {
  fitScale,
  previewUrl,
  rotatePreview,
  rotateSize,
  sameSize,
  setPreviewDevice,
} from './previewDevices'
import {inheritedSize, resizePreset} from './usePreviewSizes'
import {ResizeHandles} from './ResizeHandles'
import {SizeInputs} from './SizeInputs'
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
 * Whether the pointer is down in this window. The frame would otherwise take
 * the pointer from a drag that starts next to it.
 */
function usePointerIsDown(): boolean {
  const [isDown, setIsDown] = useState(false)
  useEffect(() => {
    const down = () => setIsDown(true)
    const up = () => setIsDown(false)
    const ends = ['pointerup', 'pointercancel', 'blur']
    // On the way down, before a drag stops them.
    window.addEventListener('pointerdown', down, true)
    for (const end of ends) window.addEventListener(end, up, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      for (const end of ends) window.removeEventListener(end, up, true)
    }
  }, [])
  return isDown
}

/**
 * The page in a frame of a phone's or tablet's size, over the page itself.
 * Being a window of its own, it gets everything right that depends on the
 * window's size. Studio in the frame shows nothing: this one drives it.
 */
const DevicePreview: React.FC<{preset: Preset; rotated: boolean}> = ({
  preset,
  rotated,
}) => {
  const {viewportWidth, viewportHeight} = useLayoutMode()
  const studioScale = useStudioScale()
  const pointerIsDown = usePointerIsDown()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const {isBlocked, isLate, onLoad} = usePreviewFrame(frameRef)
  const [frame] = useState(() => ({
    src: previewUrl(),
    name: formatPreviewWindowName(getBackstageWindowTabId()),
  }))

  const {label, width, height} = preset
  const size = rotated ? rotateSize(preset) : {width, height}
  const inherited = inheritedSize(preset)
  const resize = (next: PageSize | undefined, save: boolean) =>
    resizePreset(preset, next && rotated ? rotateSize(next) : next, {save})

  // In screen px, as the page is: Studio's own scale doesn't apply to it.
  const fit = fitScale(size, {
    width: (viewportWidth - 2 * PADDING) * studioScale,
    height: (viewportHeight - 2 * PADDING - BAR_HEIGHT - GAP) * studioScale,
  })
  // It doesn't grow during a drag, so the edge stays under the pointer.
  const [scaleBeforeDrag, setScaleBeforeDrag] = useState<number>()
  const scale = Math.min(fit, scaleBeforeDrag ?? fit)
  const scaleInStudio = scale / studioScale

  return (
    <div className={styles.root} data-testid="DevicePreview">
      <div className={styles.bar}>
        <span className={styles.label}>
          <span className={styles.name}>{label}</span>
          <SizeInputs
            quiet
            label={label}
            size={size}
            onChange={(next) => resize(next, true)}
          />
          {scale < 1 && <span>{`${Math.round(scale * 100)}%`}</span>}
        </span>
        {inherited && !sameSize(preset, inherited) && (
          <Tooltip content={`Back to ${inherited.width} × ${inherited.height}`}>
            <IconButton
              size="sm"
              label="Reset size"
              onClick={() => resize(undefined, true)}
            >
              <ArrowClockwise />
            </IconButton>
          </Tooltip>
        )}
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
        className={styles.stage}
        style={{
          width: size.width * scaleInStudio,
          height: size.height * scaleInStudio,
        }}
      >
        <div className={styles.screen}>
          <iframe
            ref={frameRef}
            {...frame}
            title={`${label} preview`}
            className={styles.frame}
            data-hidden={isBlocked ? '' : undefined}
            data-inert={pointerIsDown ? '' : undefined}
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
        <ResizeHandles
          size={size}
          scale={scaleInStudio}
          onStart={() => setScaleBeforeDrag(scale)}
          onResize={resize}
          onEnd={() => setScaleBeforeDrag(undefined)}
        />
      </div>
    </div>
  )
}

export default DevicePreview
