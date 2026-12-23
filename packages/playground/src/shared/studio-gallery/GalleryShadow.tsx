import React, {useLayoutEffect, useState} from 'react'
import {createPortal} from 'react-dom'
import {adoptStudioStyles} from '@unseenco/backstage/studio/styles/styleRegistry'
import {registerPaneClasses} from '@unseenco/backstage/studio/styles/paneClasses'
import {refreshStudioTokenSheet} from '@unseenco/backstage/studio/styles/tokens'
import {ProvideStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {TooltipProvider} from '@unseenco/backstage/studio/primitives'
import type {StudioTokens} from '@unseenco/backstage/studio/styles/tokens'

/**
 * Renders its children the way Studio renders its UI: in a shadow root with
 * Studio's sheets adopted (tokens on `:host`, then every CSS module), a portal
 * layer for popups, and the shared tooltip group. Nothing is added to the
 * page's own stylesheets.
 *
 * `tokens` overrides the `:host` tokens for everything inside, popups
 * included, so the token panel can drive the primitives live.
 */
export const GalleryShadow: React.FC<{
  tokens: StudioTokens
  /** Plain CSS for the gallery's own layout, scoped to the shadow root. */
  css: string
  children: React.ReactNode
}> = ({tokens, css, children}) => {
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const [shadow, setShadow] = useState<ShadowRoot | null>(null)
  const [portalLayer, setPortalLayer] = useState<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    if (!host) return
    const root = host.shadowRoot ?? host.attachShadow({mode: 'open'})
    setShadow(root)
    refreshStudioTokenSheet()
    registerPaneClasses()
    return adoptStudioStyles(root)
  }, [host])

  return (
    <div ref={setHost} style={{display: 'contents'}}>
      {shadow &&
        createPortal(
          <div className="gallery-root" style={tokens as React.CSSProperties}>
            <style>{css}</style>
            <ProvideStudioPortalContainer container={portalLayer}>
              <TooltipProvider>{children}</TooltipProvider>
            </ProvideStudioPortalContainer>
            {/* Like Studio's PortalLayer: popups sit above, take no clicks themselves. */}
            <div
              ref={setPortalLayer}
              style={{
                position: 'fixed',
                inset: 0,
                pointerEvents: 'none',
                zIndex: 51,
              }}
            />
          </div>,
          shadow as unknown as Element,
        )}
    </div>
  )
}
