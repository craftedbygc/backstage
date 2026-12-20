import {encodeDomElementHighlightTarget} from '@unseenco/backstage-shared/gsap/domElementHighlightTarget'
import {
  onRemoteDomElementHighlightChange,
  postRemoteDomHighlightBroadcast,
  postRemoteDomHighlightClear,
} from '@unseenco/backstage-shared/sheets/remoteDomElementHighlight'
import {getSequenceEditorProjectId} from '@unseenco/backstage/studio/selectors'
import {isRemoteEditorWindow} from '@unseenco/backstage/studio/remoteEditor'
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  getOffViewportSides,
  intersectRectWithViewport,
} from './domElementHighlightViewport'
import styles from './DomElementHighlightOverlay.module.css'

type DomElementHighlightContextValue = {
  showElementHighlight: (element: Element) => void
  hideElementHighlight: () => void
}

const DomElementHighlightContext =
  createContext<DomElementHighlightContextValue | null>(null)

export function DomElementHighlightProvider(props: {
  children: React.ReactNode
}): React.ReactElement {
  const [rect, setRect] = useState<DOMRect | null>(null)

  const showElementHighlight = useCallback((element: Element) => {
    if (typeof document === 'undefined' || !element.isConnected) {
      setRect(null)
      return
    }
    if (isRemoteEditorWindow()) {
      const projectId = getSequenceEditorProjectId()
      const target = encodeDomElementHighlightTarget(element)
      if (projectId && target) {
        postRemoteDomHighlightBroadcast(projectId, target)
      }
      return
    }
    setRect(element.getBoundingClientRect())
  }, [])

  const hideElementHighlight = useCallback(() => {
    if (isRemoteEditorWindow()) {
      const projectId = getSequenceEditorProjectId()
      if (projectId) {
        postRemoteDomHighlightClear(projectId)
      }
      return
    }
    setRect(null)
  }, [])

  useEffect(() => {
    if (isRemoteEditorWindow()) {
      return
    }
    return onRemoteDomElementHighlightChange((element) => {
      if (!element || !element.isConnected) {
        setRect(null)
        return
      }
      setRect(element.getBoundingClientRect())
    })
  }, [])

  const value = useMemo(
    () => ({showElementHighlight, hideElementHighlight}),
    [showElementHighlight, hideElementHighlight],
  )

  return (
    <DomElementHighlightContext.Provider value={value}>
      {props.children}
      {rect ? <DomElementHighlightOverlay rect={rect} /> : null}
    </DomElementHighlightContext.Provider>
  )
}

export function useDomElementHighlight(): DomElementHighlightContextValue {
  const ctx = useContext(DomElementHighlightContext)
  if (!ctx) {
    throw new Error(
      'useDomElementHighlight must be used within DomElementHighlightProvider',
    )
  }
  return ctx
}

const ARROW_GLYPH = {
  top: '▲',
  bottom: '▼',
  left: '◀',
  right: '▶',
} as const

const DomElementHighlightOverlay: React.FC<{rect: DOMRect}> = ({rect}) => {
  const offViewport = getOffViewportSides(rect)
  const showHighlightOnScreen = intersectRectWithViewport(rect) !== null
  const showArrows =
    offViewport.top ||
    offViewport.bottom ||
    offViewport.left ||
    offViewport.right

  return (
    <>
      {showHighlightOnScreen ? (
        <div
          data-backstage-gsap-target-highlight=""
          className={styles.highlight}
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        />
      ) : null}
      {showArrows ? (
        <>
          {offViewport.top ? (
            <span className={styles.arrow} data-edge="top">
              {ARROW_GLYPH.top}
            </span>
          ) : null}
          {offViewport.bottom ? (
            <span className={styles.arrow} data-edge="bottom">
              {ARROW_GLYPH.bottom}
            </span>
          ) : null}
          {offViewport.left ? (
            <span className={styles.arrow} data-edge="left">
              {ARROW_GLYPH.left}
            </span>
          ) : null}
          {offViewport.right ? (
            <span className={styles.arrow} data-edge="right">
              {ARROW_GLYPH.right}
            </span>
          ) : null}
        </>
      ) : null}
    </>
  )
}
