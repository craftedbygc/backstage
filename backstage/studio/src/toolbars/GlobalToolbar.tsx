import {isDockedMode} from '@unseenco/backstage/studio/UIRoot/isDockedMode'
import {usePrism, useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useRef, useState} from 'react'
import {Popover} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import {
  Tooltip,
  TooltipContent,
} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {SegmentedControl} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import ExtensionToolbar from './ExtensionToolbar/ExtensionToolbar'
import ClearStateButton from './ClearStateButton'
import {
  Details,
  Outline,
  Bell,
  Check,
  Publish,
  SaveVersion,
  History,
  CrumbChevron,
  Variant,
  Close,
  Gear,
} from '@unseenco/backstage/studio/uiComponents/icons'
import DoubleChevronLeft from '@unseenco/backstage/studio/uiComponents/icons/DoubleChevronLeft'
import DoubleChevronRight from '@unseenco/backstage/studio/uiComponents/icons/DoubleChevronRight'
import TimelineIcon from '@unseenco/backstage/studio/uiComponents/icons/TimelineIcon'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import RemoteEditorIcon from '@unseenco/backstage/studio/uiComponents/icons/RemoteEditorIcon'
import DockLayout from '@unseenco/backstage/studio/uiComponents/icons/DockLayout'
import {useNotifications} from '@unseenco/backstage/studio/notify'
import {
  isRemoteEditorWindow,
  openRemoteEditorWindow,
} from '@unseenco/backstage/studio/remoteEditor'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {
  studioHasDivergedFromSavedState,
  studioHasUnpublishedChanges,
} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
import {DIVERGED_FROM_SAVED_STATE_TITLE} from '@unseenco/backstage/studio/propEditors/savedStateTitles'
import {
  canPublish,
  devServerStatus,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import {
  publishPhase,
  publishToProject,
} from '@unseenco/backstage/studio/devServer/publish'
import {
  getSequenceEditorProjectId,
  resolveSequenceEditorSheet,
} from '@unseenco/backstage/studio/selectors'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import AccountButton from './AccountButton'
import AgentButton from './AgentButton'
import ConnectAgentButton from './ConnectAgentButton'
import SaveVersionPopover from './SaveVersionPopover'
import DevicePreviewControl from '@unseenco/backstage/studio/devicePreview/DevicePreviewControl'
import {
  ToolbarCollapseContext,
  useIsCollapsed,
  useToolbarCollapse,
} from './toolbarCollapse'
import {openUnsavedChanges} from '@unseenco/backstage/studio/remoteVersions/unsavedChangesDialog'
import {
  saveVersionPhase,
  unsavedPropCount,
  toggleVersionsPanel,
  versionPlaces,
  versionsPanelOpen,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {useSetting} from '@unseenco/backstage/studio/settings/settings'
import {
  settingsPaneOpen,
  toggleSettingsPane,
} from '@unseenco/backstage/studio/settings/settingsStore'
import {closeStudio, visibilityShortcutLabel} from './StudioHiddenHint'
import {shortcutLabel} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {isSinglePane} from '@unseenco/backstage/studio/utils/studioLayout'
import {isPanelShown} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanes'
import {
  detailPanelId,
  outlinePanelId,
  sequencerPanelId,
} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import styles from './toolbar.module.css'
import {studioLayers} from '@unseenco/backstage/studio/styles/layers'

/** A capsule: controls on a card, the same card as the panes. */
const Cap: React.FC<{
  children: React.ReactNode
  /** Holds text as well as buttons (the unsaved status). */
  wide?: boolean
  className?: string
  'data-has-pill'?: string
  /** Its name in the onboarding tour. */
  'data-tour'?: string
}> = ({children, wide, className, ...rest}) => (
  <div
    className={cx(styles.cap, className)}
    data-wide={wide ? '' : undefined}
    {...rest}
  >
    {children}
  </div>
)

/** An icon button that names itself in a tooltip. */
const ToolButton: React.FC<
  React.ComponentProps<typeof IconButton> & {shortcut?: string}
> = ({shortcut, ...props}) => (
  <Tooltip content={props.label} shortcut={shortcut}>
    <IconButton {...props} />
  </Tooltip>
)

/** Project › sheet, and the active variant, for what the sequencer shows. */
const Breadcrumbs: React.FC = () => {
  const crumbs = usePrism(() => {
    const sheet = resolveSequenceEditorSheet({fallbackToProjectSheet: true})
    const projectId = sheet?.address.projectId ?? getSequenceEditorProjectId()
    if (!projectId) return undefined
    return {
      projectId: projectId as string,
      sheetId: sheet?.address.sheetId as string | undefined,
      variant: sheet
        ? getStudioActiveSequenceVariant(sheet.address)
        : undefined,
    }
  }, [])

  const namesCollapsed = useIsCollapsed('names')

  return (
    <div className={styles.crumbs}>
      {crumbs && (
        <Cap
          className={styles.crumbsCap}
          data-has-pill={crumbs.variant ? '' : undefined}
        >
          {crumbs.sheetId === undefined ? (
            <span className={styles.crumb}>{crumbs.projectId}</span>
          ) : (
            <>
              <span className={cx(styles.crumb, styles.projectCrumb)}>
                {crumbs.projectId}
              </span>
              <CrumbChevron className={cx(styles.chev, styles.projectCrumb)} />
              <Tooltip
                content={`${crumbs.projectId} › ${crumbs.sheetId}`}
                disabled={!namesCollapsed}
              >
                <b className={styles.crumb}>{crumbs.sheetId}</b>
              </Tooltip>
            </>
          )}
          {crumbs.variant && (
            <Tooltip
              content={
                namesCollapsed
                  ? `Active variant: ${crumbs.variant}`
                  : 'Active variant'
              }
            >
              <span className={styles.variantPill} tabIndex={0}>
                <Variant />
                <span data-label>{crumbs.variant}</span>
              </span>
            </Tooltip>
          )}
        </Cap>
      )}
    </div>
  )
}

/**
 * "N unsaved changes": the state differs from the project's state file. The
 * count is of changed props; without one (the props match but something else
 * differs), it says "Unsaved changes". Opens the list of changes.
 */
const UnsavedStatus: React.FC = () => {
  const count = usePrism(() => unsavedPropCount(), [])
  const collapsed = useIsCollapsed('unsaved')
  const label =
    count > 0
      ? `${count} unsaved ${count === 1 ? 'change' : 'changes'}`
      : 'Unsaved changes'
  return (
    <Tooltip
      wrap
      content={
        collapsed ? (
          <TooltipContent title={label}>
            {DIVERGED_FROM_SAVED_STATE_TITLE}. Click to see every change.
          </TooltipContent>
        ) : (
          <>{DIVERGED_FROM_SAVED_STATE_TITLE}. Click to see every change.</>
        )
      }
    >
      <button
        type="button"
        className={styles.status}
        data-testid="OutlinePanel-UnsavedIndicator"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={openUnsavedChanges}
      >
        <span className={styles.udot} />
        <span>
          {count > 0 && count}
          <span data-label>
            {count === 0
              ? 'Unsaved changes'
              : count === 1
                ? ' unsaved change'
                : ' unsaved changes'}
          </span>
        </span>
      </button>
    </Tooltip>
  )
}

/**
 * Writes every changed project's state to its file through the local dev
 * server. Only on a local page or with a dev server connected (never on staging or
 * production); without a connected dev server it downloads the file.
 */
const PublishButton: React.FC = () => {
  const hasUnpublishedChanges = usePrism(
    () => studioHasUnpublishedChanges(),
    [],
  )
  const status = useVal(devServerStatus.pointer)
  const phase = useVal(publishPhase.pointer)
  const connected = status.state === 'connected'
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [confirming, setConfirming] = useState(false)
  const confirmFirst = useSetting('confirmPublish')
  if (!canPublish(status)) return null

  const tooltip =
    phase.type === 'saving'
      ? 'Publishing…'
      : phase.type === 'saved'
        ? `Saved to ${phase.paths.join(', ')}`
        : !connected
          ? 'No dev server found, so this downloads the state file'
          : hasUnpublishedChanges
            ? 'Write the changes to the project’s state file'
            : 'The project already matches its state file'

  const publish = () => {
    setConfirming(false)
    void publishToProject()
  }

  return (
    <>
      <Tooltip content={tooltip} wrap>
        <Button
          ref={buttonRef}
          variant="primary"
          className={styles.publish}
          icon={phase.type === 'saved' ? <Check /> : <Publish />}
          data-testid="GlobalToolbar-PublishButton"
          data-tour="saving"
          aria-busy={phase.type === 'saving'}
          onClick={() => {
            if (phase.type === 'saving') return
            if (confirmFirst || confirming) setConfirming(!confirming)
            else publish()
          }}
        >
          <span data-label>
            {phase.type === 'saving'
              ? 'Publishing…'
              : phase.type === 'saved'
                ? 'Published'
                : 'Publish'}
          </span>
        </Button>
      </Tooltip>
      <Popover
        open={confirming}
        onOpenChange={setConfirming}
        opener={buttonRef}
        side="bottom"
        align="end"
        width={300}
        title="Publish changes?"
        closeButton
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              data-testid="GlobalToolbar-PublishConfirm"
              onClick={publish}
            >
              Publish
            </Button>
          </>
        }
      >
        {connected
          ? 'This overwrites the project’s state file with the current state.'
          : 'No dev server found, so this downloads the state file.'}
      </Popover>
    </>
  )
}

/** Opens the Save version popover; shown when versions can be kept. */
const SaveVersionButton: React.FC = () => {
  const [open, setOpen] = useState(false)
  const phase = useVal(saveVersionPhase.pointer)
  const collapsed = useIsCollapsed('save')
  return (
    <SaveVersionPopover
      labelInTooltip={collapsed}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          variant="quiet"
          icon={phase.type === 'saved' ? <Check /> : <SaveVersion />}
          aria-busy={phase.type === 'saving'}
          className={styles.save}
          data-testid="GlobalToolbar-SaveVersionButton"
        >
          <span data-label>
            {phase.type === 'saving'
              ? 'Saving…'
              : phase.type === 'saved'
                ? 'Saved'
                : 'Save version'}
          </span>
        </Button>
      }
    />
  )
}

function setRightAreaVisible(visible: boolean) {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinDetails(visible)
  })
}

/**
 * The right-hand area shows one pane at a time: details or (with somewhere
 * to keep them) versions. Picking a pane shows it, and shows the area if it
 * was hidden; the chevron button hides and shows the area. While Settings has
 * the area, neither is picked.
 */
const RightPaneSwitch: React.FC<{
  versionsOn: boolean
  versionsShown: boolean
  settingsShown: boolean
  areaVisible: boolean
}> = ({versionsOn, versionsShown, settingsShown, areaVisible}) => {
  const collapsed = useIsCollapsed('panes')
  if (!versionsOn) {
    return (
      <ToolButton
        label="Details"
        shortcut={shortcutLabel('toggleDetails')}
        data-testid="GlobalToolbar-DetailsButton"
        selected={areaVisible && !settingsShown}
        onClick={() => {
          setRightAreaVisible(settingsShown || !areaVisible)
          toggleSettingsPane(false)
        }}
      >
        <Details />
      </ToolButton>
    )
  }
  return (
    // Pressing the selected pane again only matters when the area is
    // hidden: it shows it. The segmented control ignores that press, so
    // catch it here.
    <span
      className={styles.paneSwitch}
      onClickCapture={() => {
        if (!areaVisible) setRightAreaVisible(true)
      }}
    >
      <SegmentedControl
        size="bare"
        aria-label="Right pane"
        allowEmpty
        value={settingsShown ? null : versionsShown ? 'versions' : 'details'}
        onChange={(pane) => {
          toggleVersionsPanel(pane === 'versions')
          toggleSettingsPane(false)
        }}
        options={[
          {
            value: 'details',
            label: 'Details',
            icon: <Details />,
            labelInTooltip: collapsed,
          },
          {
            value: 'versions',
            label: 'Versions',
            icon: <History />,
            labelInTooltip: collapsed,
          },
        ]}
      />
    </span>
  )
}

const GlobalToolbar: React.FC = () => {
  const versionsOn = usePrism(() => versionPlaces().length > 0, [])
  const versionsOpen = useVal(versionsPanelOpen.pointer)
  const versionsShown = versionsOpen && versionsOn
  const settingsShown = useVal(settingsPaneOpen.pointer)
  const hasUnsavedChanges = usePrism(
    () => studioHasDivergedFromSavedState(),
    [],
  )
  // Behind another tab of a merged pane, a pane counts as hidden: its button
  // brings it to the front.
  const outlineShown = usePrism(() => isPanelShown(outlinePanelId), [])
  const detailsShown = usePrism(() => isPanelShown(detailPanelId), [])
  const sequencerShown = usePrism(() => isPanelShown(sequencerPanelId), [])
  const notificationsPinned =
    useVal(getStudio().atomP.ahistoric.pinNotifications) ?? false
  const dockedMode = isDockedMode(
    useVal(getStudio().atomP.ahistoric.dockedMode),
  )
  const {isDocked} = useLayoutMode()
  const {hasNotifications, hasUnread} = useNotifications()

  // Docked, the status sits on the tray; floating, there's no tray behind
  // it, so it goes in a capsule (with Save version, when that's there).
  const statusOnTray = isDocked && hasUnsavedChanges
  const statusInCap = !isDocked && hasUnsavedChanges

  const rootRef = useRef<HTMLDivElement>(null)
  const collapse = useToolbarCollapse(rootRef)

  return (
    <ToolbarCollapseContext.Provider value={collapse}>
      <div
        ref={rootRef}
        className={styles.toolbar}
        data-docked={isDocked ? '' : undefined}
        style={isDocked ? undefined : {zIndex: studioLayers.toolbar}}
      >
        <div className={styles.side}>
          <Cap>
            {!isSinglePane() && (
              <ToolButton
                label="Outline"
                shortcut={shortcutLabel('toggleOutline')}
                data-testid="OutlinePanel-TriggerButton"
                data-tour="outline-button"
                selected={outlineShown}
                onClick={() => {
                  getStudio().transaction(({stateEditors}) => {
                    stateEditors.studio.ahistoric.setPinOutline(!outlineShown)
                  })
                }}
              >
                <Outline />
              </ToolButton>
            )}
            {!isBackstageLiteStudio() && (
              <ToolButton
                label="Sequencer"
                data-tour="sequencer-button"
                shortcut={shortcutLabel('toggleSequencer')}
                selected={sequencerShown}
                onClick={() => {
                  getStudio().transaction(({stateEditors}) => {
                    stateEditors.studio.ahistoric.setPinSequenceEditor(
                      !sequencerShown,
                    )
                  })
                }}
              >
                <TimelineIcon />
              </ToolButton>
            )}
            {!isSinglePane() && (
              <>
                <span className={styles.sep} />
                <ToolButton
                  label={dockedMode ? 'Float panels' : 'Dock panels'}
                  data-testid="DockedLayout-ToggleButton"
                  onClick={() => {
                    getStudio().transaction(({stateEditors, drafts}) => {
                      stateEditors.studio.ahistoric.setDockedMode(
                        !isDockedMode(drafts.ahistoric.dockedMode),
                      )
                    })
                  }}
                >
                  <DockLayout docked={dockedMode} />
                </ToolButton>
              </>
            )}
            {!isRemoteEditorWindow() && (
              <ToolButton
                label="Open in remote mode"
                onClick={openRemoteEditorWindow}
              >
                <RemoteEditorIcon />
              </ToolButton>
            )}
            {/* A preview needs docked mode. */}
            {!isSinglePane() && (
              <span className={styles.devices}>
                <span className={styles.sep} />
                <DevicePreviewControl />
              </span>
            )}
          </Cap>
          <ExtensionToolbar toolbarId="global" inToolbar />
        </div>
        <Breadcrumbs />
        <div className={cx(styles.side, styles.sideEnd)}>
          {statusOnTray && <UnsavedStatus />}
          <Cap wide={statusInCap} data-tour="saving">
            {statusInCap && <UnsavedStatus />}
            {versionsOn && <SaveVersionButton />}
            {(statusInCap || versionsOn) && (
              <span
                className={styles.sep}
                data-testid="GlobalToolbar-ResetSep"
              />
            )}
            <ClearStateButton />
          </Cap>
          <PublishButton />
          <Cap>
            {/* First, so nothing moves when an agent connects. */}
            <ConnectAgentButton />
            <AgentButton />
            <Tooltip
              wrap
              content={
                hasNotifications ? (
                  'Notifications'
                ) : (
                  <TooltipContent title="No notifications">
                    Notifications will appear here when you get them.
                  </TooltipContent>
                )
              }
            >
              <IconButton
                label="Notifications"
                selected={notificationsPinned}
                badge={hasUnread && !notificationsPinned ? '' : undefined}
                onClick={() => {
                  getStudio().transaction(({stateEditors, drafts}) => {
                    stateEditors.studio.ahistoric.setPinNotifications(
                      !(drafts.ahistoric.pinNotifications ?? false),
                    )
                  })
                }}
              >
                <Bell />
              </IconButton>
            </Tooltip>
            <AccountButton />
            <span className={styles.sep} />
            <RightPaneSwitch
              versionsOn={versionsOn}
              versionsShown={versionsShown}
              settingsShown={settingsShown}
              areaVisible={detailsShown}
            />
            <ToolButton
              label={`${detailsShown ? 'Hide' : 'Show'} ${
                settingsShown
                  ? 'settings'
                  : versionsShown
                    ? 'versions'
                    : 'details'
              }`}
              data-testid="GlobalToolbar-RightAreaToggle"
              data-tour="details-button"
              onClick={() => setRightAreaVisible(!detailsShown)}
            >
              {detailsShown ? <DoubleChevronRight /> : <DoubleChevronLeft />}
            </ToolButton>
            <ToolButton
              label="Settings"
              data-testid="GlobalToolbar-SettingsButton"
              data-tour="settings-button"
              selected={settingsShown && detailsShown}
              onClick={() => {
                toggleSettingsPane(!(settingsShown && detailsShown))
                setRightAreaVisible(true)
              }}
            >
              <Gear />
            </ToolButton>
            {!isRemoteEditorWindow() && (
              <Tooltip
                content="Hide Studio"
                shortcut={visibilityShortcutLabel()}
              >
                <IconButton
                  label="Hide Studio"
                  data-testid="GlobalToolbar-CloseButton"
                  onClick={closeStudio}
                >
                  <Close />
                </IconButton>
              </Tooltip>
            )}
          </Cap>
        </div>
      </div>
    </ToolbarCollapseContext.Provider>
  )
}

export default GlobalToolbar
