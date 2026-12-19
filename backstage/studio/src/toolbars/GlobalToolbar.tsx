import {usePrism, useVal} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useCallback, useState} from 'react'
import styled, {css} from 'styled-components'
import type {$IntentionalAny} from '@unseenco/backstage/dataverse/src/types'
import useTooltip from '@unseenco/backstage/studio/uiComponents/Popover/useTooltip'
import BasicTooltip from '@unseenco/backstage/studio/uiComponents/Popover/BasicTooltip'
import ExtensionToolbar from './ExtensionToolbar/ExtensionToolbar'
import ExtensionFlyoutMenu from './ExtensionToolbar/tools/ExtensionFlyoutMenu'
import PinButton from './PinButton'
import {
  Details,
  Outline,
  Bell,
  ArrowClockwise,
  Check,
  Publish,
  SaveVersion,
  History,
} from '@unseenco/backstage/studio/uiComponents/icons'
import DoubleChevronLeft from '@unseenco/backstage/studio/uiComponents/icons/DoubleChevronLeft'
import DoubleChevronRight from '@unseenco/backstage/studio/uiComponents/icons/DoubleChevronRight'
import TimelineIcon from '@unseenco/backstage/studio/uiComponents/icons/TimelineIcon'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import RemoteEditorIcon from '@unseenco/backstage/studio/uiComponents/icons/RemoteEditorIcon'
import DockLayout from '@unseenco/backstage/studio/uiComponents/icons/DockLayout'
import ToolbarIconButton from '@unseenco/backstage/studio/uiComponents/toolbar/ToolbarIconButton'
import {
  useNotifications,
  useEmptyNotificationsTooltip,
} from '@unseenco/backstage/studio/notify'
import {
  isRemoteEditorWindow,
  openRemoteEditorWindow,
} from '@unseenco/backstage/studio/remoteEditor'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {
  DOCKED_TOOLBAR_BUTTON_SIZE,
  DOCKED_TOOLBAR_PADDING_X,
  DOCKED_TOOLBAR_PADDING_Y,
} from '@unseenco/backstage/studio/UIRoot/dockedLayoutConstants'
import {studioHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {DIVERGED_FROM_SAVED_STATE_TITLE} from '@unseenco/backstage/studio/propEditors/SavedStateDiamondWrapper'
import {
  STATUS_DOT_SIZE_PX,
  statusDotTopLeft,
  statusDotTopRight,
} from '@unseenco/backstage/studio/uiComponents/UnsavedChangesDot'
import {
  devServerExplicitlyConfigured,
  devServerStatus,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import {
  publishPhase,
  publishToProject,
} from '@unseenco/backstage/studio/devServer/publish'

import SaveVersionPopover from './SaveVersionPopover'
import {
  remoteVersionsConfig,
  saveVersionPhase,
  toggleVersionsPanel,
  versionsPanelOpen,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'

const Container = styled.div<{$docked: boolean}>`
  pointer-events: none;
  display: flex;
  justify-content: space-between;

  ${({$docked}) =>
    $docked
      ? css`
          align-items: center;
          width: 100%;
          box-sizing: border-box;
          flex: 1;
          min-height: ${DOCKED_TOOLBAR_BUTTON_SIZE +
          DOCKED_TOOLBAR_PADDING_Y * 2}px;
          padding: ${DOCKED_TOOLBAR_PADDING_Y}px ${DOCKED_TOOLBAR_PADDING_X}px;
        `
      : css`
          height: 36px;
          padding: 12px;
        `};
`

const SubContainer = styled.div`
  display: flex;
  gap: 8px;
`

const HasUpdatesBadge = styled.div<{
  type: 'info' | 'warning' | 'error'
  $corner?: 'top-left' | 'top-right'
}>`
  position: absolute;
  background: ${({type}) =>
    type === 'info'
      ? 'var(--studio-legacy-accent-soft)'
      : type === 'error'
      ? '#d00'
      : '#f59e0b'};
  width: ${STATUS_DOT_SIZE_PX}px;
  height: ${STATUS_DOT_SIZE_PX}px;
  border-radius: 50%;
  pointer-events: none;
  ${({$corner}) =>
    $corner === 'top-left' ? statusDotTopLeft : statusDotTopRight};
`

const GroupDivider = styled.div`
  position: absolute;
  height: 32px;
  width: 1px;
  background: #373b40;
  opacity: 0.4;
`

/**
 * Writes every changed project's state to its file through the local dev
 * server. Hidden unless a dev server was found (or configured).
 */
const PublishButton: React.FC<{hasUnsavedChanges: boolean}> = ({
  hasUnsavedChanges,
}) => {
  const status = useVal(devServerStatus.pointer)
  const phase = useVal(publishPhase.pointer)
  const connected = status.state === 'connected'
  if (!connected && !devServerExplicitlyConfigured()) return null

  const title =
    phase.type === 'saving'
      ? 'Publishing…'
      : phase.type === 'saved'
      ? `Saved to ${phase.paths.join(', ')}`
      : !connected
      ? 'Publish (no dev server found, so this downloads the state file)'
      : hasUnsavedChanges
      ? 'Publish changes to the project'
      : 'Publish: the project already matches its state file'

  return (
    <ToolbarIconButton
      data-testid="GlobalToolbar-PublishButton"
      className={phase.type === 'idle' ? '' : 'selected'}
      aria-busy={phase.type === 'saving'}
      onClick={() => void publishToProject()}
      title={title}
    >
      {phase.type === 'saved' ? <Check /> : <Publish />}
      {hasUnsavedChanges && phase.type === 'idle' ? (
        <HasUpdatesBadge
          type="warning"
          data-testid="GlobalToolbar-PublishUnsavedIndicator"
        />
      ) : null}
    </ToolbarIconButton>
  )
}

const SaveVersionWrapper = styled.div`
  position: relative;
  display: flex;
`

/** Opens the Save version popover; shown when remote versions are on. */
const SaveVersionButton: React.FC = () => {
  const [open, setOpen] = useState(false)
  const phase = useVal(saveVersionPhase.pointer)
  const close = useCallback(() => setOpen(false), [])
  return (
    <SaveVersionWrapper>
      <ToolbarIconButton
        data-testid="GlobalToolbar-SaveVersionButton"
        className={open || phase.type !== 'idle' ? 'selected' : ''}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-busy={phase.type === 'saving'}
        onClick={() => setOpen((o) => !o)}
        title="Save version"
      >
        {phase.type === 'saved' ? <Check /> : <SaveVersion />}
      </ToolbarIconButton>
      {open ? <SaveVersionPopover onClose={close} /> : null}
    </SaveVersionWrapper>
  )
}

/**
 * The right-hand area shows one pane at a time: details or (with remote
 * versions on) versions. Each pane's button shows it, or hides the area when
 * it's already showing; the chevron button hides and shows whichever pane is
 * selected.
 */
function showRightPane(pane: 'details' | 'versions') {
  const pinned = getStudio().atomP.ahistoric.pinDetails
  const visible = (val(pinned) ?? true) !== false
  const current = versionsPanelOpen.get() ? 'versions' : 'details'
  if (visible && current === pane) {
    setRightAreaVisible(false)
    return
  }
  toggleVersionsPanel(pane === 'versions')
  if (!visible) setRightAreaVisible(true)
}

function setRightAreaVisible(visible: boolean) {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinDetails(visible)
  })
}

const RightPaneButton: React.FC<{
  pane: 'details' | 'versions'
  active: boolean
}> = ({pane, active}) => (
  <ToolbarIconButton
    data-testid={
      pane === 'versions'
        ? 'GlobalToolbar-VersionsButton'
        : 'GlobalToolbar-DetailsButton'
    }
    className={active ? 'selected' : ''}
    aria-pressed={active}
    onClick={() => showRightPane(pane)}
    title={pane === 'versions' ? 'Versions' : 'Details'}
  >
    {pane === 'versions' ? <History /> : <Details />}
  </ToolbarIconButton>
)

const GlobalToolbar: React.FC = () => {
  const remoteVersionsOn = useVal(remoteVersionsConfig.pointer) !== undefined
  const versionsOpen = useVal(versionsPanelOpen.pointer)
  const versionsShown = versionsOpen && remoteVersionsOn
  const hasUnsavedChanges = usePrism(
    () => studioHasDivergedFromSavedState(),
    [],
  )
  const [triggerTooltip, triggerButtonRef] = useTooltip(
    {
      enabled: hasUnsavedChanges,
      enterDelay: hasUnsavedChanges ? 0 : 200,
    },
    () =>
      hasUnsavedChanges ? (
        <BasicTooltip>
          <>
            {DIVERGED_FROM_SAVED_STATE_TITLE}. Open the outline to see which
            objects have unsaved changes.
          </>
        </BasicTooltip>
      ) : (
        <BasicTooltip>
          <>Outline</>
        </BasicTooltip>
      ),
  )

  const outlinePinned = useVal(getStudio().atomP.ahistoric.pinOutline) ?? true
  const detailsPinned = useVal(getStudio().atomP.ahistoric.pinDetails) ?? true
  const sequenceEditorPinned =
    useVal(getStudio().atomP.ahistoric.pinSequenceEditor) ?? true
  const dockedMode = useVal(getStudio().atomP.historic.dockedMode) ?? false
  const {isDocked} = useLayoutMode()

  const {hasNotifications} = useNotifications()

  const [notificationsTooltip, notificationsTriggerRef] =
    useEmptyNotificationsTooltip()

  return (
    <Container $docked={isDocked}>
      <SubContainer>
        {triggerTooltip}
        <PinButton
          ref={triggerButtonRef as $IntentionalAny}
          data-testid="OutlinePanel-TriggerButton"
          onClick={() => {
            getStudio().transaction(({stateEditors, drafts}) => {
              stateEditors.studio.ahistoric.setPinOutline(
                !(drafts.ahistoric.pinOutline ?? true),
              )
            })
          }}
          icon={<Outline />}
          pinHintIcon={<DoubleChevronRight />}
          unpinHintIcon={<DoubleChevronLeft />}
          pinned={outlinePinned}
        >
          {hasUnsavedChanges ? (
            <HasUpdatesBadge
              type="warning"
              $corner="top-left"
              data-testid="OutlinePanel-UnsavedIndicator"
            />
          ) : null}
        </PinButton>
        {!isBackstageLiteStudio() ? (
          <PinButton
            title="Toggle Timeline"
            onClick={() => {
              getStudio().transaction(({stateEditors, drafts}) => {
                stateEditors.studio.ahistoric.setPinSequenceEditor(
                  !(drafts.ahistoric.pinSequenceEditor ?? true),
                )
              })
            }}
            icon={<TimelineIcon />}
            pinHintIcon={<TimelineIcon />}
            unpinHintIcon={<TimelineIcon />}
            pinned={sequenceEditorPinned}
          />
        ) : null}
        <ExtensionFlyoutMenu
          config={{
            type: 'Flyout',
            label: <ArrowClockwise />,
            title: 'Clear state',
            'data-testid': 'GlobalToolbar-ClearStateButton',
            items: [
              {
                label: 'Clear project state',
                onClick: () => {
                  if (
                    window.confirm(
                      'Clear project state? This removes all keyframes, sheets, and other project animation data. Studio preferences will not be affected.',
                    )
                  ) {
                    void getStudio().clearProjectPersistentStorage()
                  }
                },
              },
              {
                label: 'Clear studio state',
                onClick: () => {
                  if (
                    window.confirm(
                      'Clear studio state? This resets panel layout, sequencer scroll/zoom, and other studio preferences. Project animation data will not be affected.',
                    )
                  ) {
                    getStudio().clearStudioPersistentStorage()
                  }
                },
              },
            ],
          }}
        />
        <ToolbarIconButton
          data-testid="DockedLayout-ToggleButton"
          className={dockedMode ? 'selected' : ''}
          onClick={() => {
            getStudio().transaction(({stateEditors, drafts}) => {
              stateEditors.studio.historic.setDockedMode(
                !(drafts.historic.dockedMode ?? false),
              )
            })
          }}
          title={dockedMode ? 'Float panels' : 'Dock panels'}
        >
          <DockLayout docked={dockedMode} />
        </ToolbarIconButton>
        {!isRemoteEditorWindow() && (
          <ToolbarIconButton
            onClick={openRemoteEditorWindow}
            title="Open remote editor window"
          >
            <RemoteEditorIcon />
          </ToolbarIconButton>
        )}
        <ExtensionToolbar showLeftDivider toolbarId="global" />
      </SubContainer>
      <SubContainer>
        <PublishButton hasUnsavedChanges={hasUnsavedChanges} />
        {remoteVersionsOn ? <SaveVersionButton /> : null}
        {remoteVersionsOn ? (
          <RightPaneButton
            pane="versions"
            active={detailsPinned && versionsShown}
          />
        ) : null}
        <RightPaneButton
          pane="details"
          active={detailsPinned && !versionsShown}
        />
        {notificationsTooltip}
        <PinButton
          ref={notificationsTriggerRef as $IntentionalAny}
          onClick={() => {
            getStudio().transaction(({stateEditors, drafts}) => {
              stateEditors.studio.ahistoric.setPinNotifications(
                !(drafts.ahistoric.pinNotifications ?? false),
              )
            })
          }}
          icon={<Bell />}
          pinHintIcon={<Bell />}
          unpinHintIcon={<Bell />}
          pinned={useVal(getStudio().atomP.ahistoric.pinNotifications) ?? false}
        >
          {hasNotifications && <HasUpdatesBadge type="warning" />}
        </PinButton>
        <ToolbarIconButton
          data-testid="GlobalToolbar-RightAreaToggle"
          onClick={() => setRightAreaVisible(!detailsPinned)}
          title={
            detailsPinned
              ? `Hide ${versionsShown ? 'versions' : 'details'}`
              : `Show ${versionsShown ? 'versions' : 'details'}`
          }
        >
          {detailsPinned ? <DoubleChevronRight /> : <DoubleChevronLeft />}
        </ToolbarIconButton>
      </SubContainer>
    </Container>
  )
}

export default GlobalToolbar
