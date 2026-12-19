import getStudio from '@unseenco/backstage/studio/getStudio'
import {isRemoteEditorWindow} from '@unseenco/backstage/studio/remoteEditor'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import React, {useEffect, useMemo} from 'react'
import styled, {createGlobalStyle} from 'styled-components'
import PanelsRoot from './PanelsRoot'
import DockedPanelsRoot from './DockedPanelsRoot'
import GlobalToolbar from '@unseenco/backstage/studio/toolbars/GlobalToolbar'
import {LayoutModeProvider} from './LayoutModeContext'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {PortalContext} from 'reakit'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import useKeyboardShortcuts from './useKeyboardShortcuts'
import PointerEventsHandler from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import {MountAll} from '@unseenco/backstage/studio/utils/renderInPortalInContext'
import {PortalLayer, ProvideStyles} from '@unseenco/backstage/studio/css'
import {ProvideStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {TooltipProvider} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {
  createBackstageInternalLogger,
  BackstageLoggerLevel,
} from '@unseenco/backstage-shared/logger'
import {ProvideLogger} from '@unseenco/backstage/studio/uiComponents/useLogger'
import {Notifier} from '@unseenco/backstage/studio/notify'
import {useChordialCaptureEvents} from '@unseenco/backstage/studio/uiComponents/chordial/useChodrial'
import {DomElementHighlightProvider} from '@unseenco/backstage/studio/gsap/DomElementHighlightOverlay'
import {ChordialOverlay} from '@unseenco/backstage/studio/uiComponents/chordial/ChordialOverlay'
import StateConflictDialog from './StateConflictDialog'
import PublishConflictDialog from './PublishConflictDialog'
import DiskChangeDialog from './DiskChangeDialog'
import AccessKeyDialog from './AccessKeyDialog'
import PreviewBar from './PreviewBar'
import MergeDialog from './MergeDialog'
import {startDevServerDetection} from '@unseenco/backstage/studio/devServer/devServerClient'

const MakeRootHostContainStatic =
  typeof window !== 'undefined'
    ? createGlobalStyle`
  :host {
    contain: strict;
  }
`
    : ({} as ReturnType<typeof createGlobalStyle>)

const Container = styled(PointerEventsHandler)`
  z-index: 50;
  position: fixed;
  inset: 0;
`

const HiddenChrome = styled.div`
  z-index: 50;
  position: fixed;
  inset: 0;
  pointer-events: none;
`

const INTERNAL_LOGGING = /Playground.+Backstage\.js/.test(
  (typeof document !== 'undefined' ? document?.title : null) ?? '',
)

function useUIRootLogger() {
  return useMemo(() => {
    const uiRootLogger = createBackstageInternalLogger()
    uiRootLogger.configureLogging({
      min: BackstageLoggerLevel.DEBUG,
      dev: INTERNAL_LOGGING,
      internal: INTERNAL_LOGGING,
    })
    return uiRootLogger.getLogger().named('Backstage.js UIRoot')
  }, [])
}

export default function UIRoot(props: {
  containerShadow: ShadowRoot & HTMLElement
}) {
  const studio = getStudio()
  const [portalLayerRef, portalLayer] = useRefAndState<HTMLDivElement>(
    undefined as $IntentionalAny,
  )

  const logger = useUIRootLogger()

  useKeyboardShortcuts()

  const visiblityState = useVal(studio.atomP.ahistoric.visibilityState)
  useEffect(() => {
    if (!isRemoteEditorWindow() && visiblityState === 'everythingIsHidden') {
      console.warn(
        `Backstage.js Studio is hidden. Use the keyboard shortcut 'alt + \\' to restore the studio, or call studio.ui.restore().`,
      )
    }
    return () => {}
  }, [visiblityState])

  // Look for a local Backstage dev server (Publish, Save to project).
  useEffect(() => startDevServerDetection(), [])

  const chordialRootRef = useChordialCaptureEvents()

  const inside = usePrism(() => {
    const visiblityState = val(studio.atomP.ahistoric.visibilityState)
    const isStudioHidden =
      !isRemoteEditorWindow() && visiblityState === 'everythingIsHidden'

    const initialised = val(studio.atomP.ephemeral.initialised)
    const dockedMode = val(studio.atomP.historic.dockedMode) ?? false

    return !initialised ? null : (
      <ProvideLogger logger={logger}>
        <MountExtensionComponents />
        <PortalContext.Provider value={portalLayer}>
          <ProvideStudioPortalContainer container={portalLayer}>
            <TooltipProvider>
              <ProvideStyles
                target={
                  window.__IS_VISUAL_REGRESSION_TESTING === true
                    ? undefined
                    : props.containerShadow
                }
              >
                <>
                  <MakeRootHostContainStatic />
                  <DomElementHighlightProvider>
                    {isStudioHidden ? (
                      <HiddenChrome aria-hidden>
                        <LayoutModeProvider>
                          <Notifier />
                        </LayoutModeProvider>
                        <StateConflictDialog />
                      </HiddenChrome>
                    ) : (
                      <Container
                        // @ts-ignore
                        ref={chordialRootRef}
                      >
                        <PortalLayer ref={portalLayerRef} />
                        <ChordialOverlay />
                        <LayoutModeProvider>
                          {dockedMode ? (
                            <DockedPanelsRoot />
                          ) : (
                            <>
                              <GlobalToolbar />
                              <PanelsRoot />
                            </>
                          )}
                          <Notifier />
                        </LayoutModeProvider>
                        <StateConflictDialog />
                        <PublishConflictDialog />
                        <DiskChangeDialog />
                        <AccessKeyDialog />
                        <PreviewBar />
                        <MergeDialog />
                      </Container>
                    )}
                  </DomElementHighlightProvider>
                </>
              </ProvideStyles>
            </TooltipProvider>
          </ProvideStudioPortalContainer>
        </PortalContext.Provider>
      </ProvideLogger>
    )
  }, [studio, portalLayerRef, portalLayer])

  return inside
}

const MountExtensionComponents: React.FC<{}> = () => {
  return <MountAll />
}
