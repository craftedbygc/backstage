import {isDockedMode} from '@unseenco/backstage/studio/UIRoot/isDockedMode'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {isRemoteEditorWindow} from '@unseenco/backstage/studio/remoteEditor'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import React, {useEffect, useLayoutEffect, useMemo} from 'react'
import styles from './UIRoot.module.css'
import PanelsRoot from './PanelsRoot'
import DockedPanelsRoot from './DockedPanelsRoot'
import GlobalToolbar from '@unseenco/backstage/studio/toolbars/GlobalToolbar'
import {LayoutModeProvider} from './LayoutModeContext'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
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
import {useUpdateCheck} from '@unseenco/backstage/studio/updateCheck/useUpdateCheck'
import {useChordialCaptureEvents} from '@unseenco/backstage/studio/uiComponents/chordial/useChodrial'
import {DomElementHighlightProvider} from '@unseenco/backstage/studio/gsap/DomElementHighlightOverlay'
import {ChordialOverlay} from '@unseenco/backstage/studio/uiComponents/chordial/ChordialOverlay'
import StateConflictDialog from './StateConflictDialog'
import StudioHiddenHint from '@unseenco/backstage/studio/toolbars/StudioHiddenHint'
import PublishConflictDialog from './PublishConflictDialog'
import DiskChangeDialog from './DiskChangeDialog'
import AccessKeyDialog from './AccessKeyDialog'
import PreviewBar from './PreviewBar'
import AiBar from './AiBar'
import MergeDialog from './MergeDialog'
import UnsavedChangesDialog from './UnsavedChangesDialog'
import AddClipDialog from '@unseenco/backstage/studio/sequenceClips/AddClipDialog'
import AddSheetClipDialog from '@unseenco/backstage/studio/sequenceClips/AddSheetClipDialog'
import {startClipSourceWarnings} from '@unseenco/backstage/studio/sequenceClips/clipSourceWarnings'
import {
  isBackstageLiteStudio,
  isBackstageLiteStudioLocked,
} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'
import SinglePane from '@unseenco/backstage/studio/panels/SinglePane/SinglePane'
import {startDevServerDetection} from '@unseenco/backstage/studio/devServer/devServerClient'
import {startAiBridgeWhenConnected} from '@unseenco/backstage/studio/ai/bridge'
import {startAiRelayWhenSignedIn} from '@unseenco/backstage/studio/ai/relay'
import {ShortcutsDialog} from '@unseenco/backstage/studio/panels/SettingsPanel/ShortcutsDialog'
import Tour from '@unseenco/backstage/studio/tour/Tour'
import {openTourOnLoad} from '@unseenco/backstage/studio/tour/tourState'
import {startPublishRequestChecks} from '@unseenco/backstage/studio/remoteVersions/publishRequests'

const INTERNAL_LOGGING = /Playground.+Backstage\.js/.test(
  (typeof document !== 'undefined' ? document?.title : null) ?? '',
)

/** Outlines what a GSAP or Anime.js clip animates; Studio Lite has none. */
const HighlightProvider = isBackstageLiteStudioLocked()
  ? React.Fragment
  : DomElementHighlightProvider

/** Runs while Studio is mounted, unless it's only there for a site's visitors. */
function useDeveloperEffect(start: () => void | (() => void)) {
  useEffect(() => (isDetailsOnly() ? undefined : start()), [])
}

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

  // The host element is a fixed overlay; strict containment keeps its layout
  // and paint from reaching the page.
  useLayoutEffect(() => {
    const host = props.containerShadow.host as HTMLElement | undefined
    if (!host?.style) return
    const previous = host.style.contain
    host.style.contain = 'strict'
    return () => {
      host.style.contain = previous
    }
  }, [props.containerShadow])

  // Look for a local Backstage dev server (Publish, Save to project).
  useDeveloperEffect(startDevServerDetection)
  useDeveloperEffect(startAiBridgeWhenConnected)
  useDeveloperEffect(startAiRelayWhenSignedIn)
  useDeveloperEffect(startPublishRequestChecks)
  useDeveloperEffect(openTourOnLoad)
  useUpdateCheck()
  useEffect(
    () => (isBackstageLiteStudio() ? undefined : startClipSourceWarnings()),
    [],
  )

  const chordialRootRef = useChordialCaptureEvents()

  const inside = usePrism(() => {
    const visiblityState = val(studio.atomP.ahistoric.visibilityState)
    const isStudioHidden =
      !isRemoteEditorWindow() && visiblityState === 'everythingIsHidden'

    const initialised = val(studio.atomP.ephemeral.initialised)
    const dockedMode = isDockedMode(val(studio.atomP.ahistoric.dockedMode))

    return !initialised ? null : (
      <ProvideLogger logger={logger}>
        <MountExtensionComponents />
        <ProvideStudioPortalContainer container={portalLayer}>
          <TooltipProvider>
            <ProvideStyles target={props.containerShadow}>
              <>
                <HighlightProvider>
                  {isStudioHidden ? (
                    <>
                      <div className={styles.hiddenChrome} aria-hidden>
                        <LayoutModeProvider>
                          <Notifier />
                        </LayoutModeProvider>
                      </div>
                      <StudioHiddenHint />
                      {/* Dialogs portal here, outside aria-hidden. */}
                      <PortalLayer ref={portalLayerRef} />
                      <StateConflictDialog />
                    </>
                  ) : (
                    <PointerEventsHandler
                      className={styles.root}
                      ref={chordialRootRef}
                    >
                      <PortalLayer ref={portalLayerRef} />
                      <ChordialOverlay />
                      <LayoutModeProvider>
                        {isDetailsOnly() ? (
                          <SinglePane />
                        ) : dockedMode ? (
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
                      {!isDetailsOnly() && (
                        <>
                          <PublishConflictDialog />
                          <DiskChangeDialog />
                          <AccessKeyDialog />
                          <PreviewBar />
                          <AiBar />
                          <MergeDialog />
                          <UnsavedChangesDialog />
                          <ShortcutsDialog />
                          <Tour />
                        </>
                      )}
                      {!isBackstageLiteStudio() && <AddClipDialog />}
                      {!isBackstageLiteStudio() && <AddSheetClipDialog />}
                    </PointerEventsHandler>
                  )}
                </HighlightProvider>
              </>
            </ProvideStyles>
          </TooltipProvider>
        </ProvideStudioPortalContainer>
      </ProvideLogger>
    )
  }, [studio, portalLayerRef, portalLayer])

  return inside
}

const MountExtensionComponents: React.FC<{}> = () => {
  return <MountAll />
}
