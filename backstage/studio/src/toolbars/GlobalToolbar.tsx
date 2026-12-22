import {usePrism, useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useEffect, useRef, useState} from 'react'
import {displayAgentName} from '@unseenco/backstage/studio/ai/callRunner'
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
import {studioHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/projectHasDivergedFromSavedState'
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
import SaveVersionPopover from './SaveVersionPopover'
import {openUnsavedChanges} from '@unseenco/backstage/studio/remoteVersions/unsavedChangesDialog'
import {
  openSignIn,
  remoteVersionsConfig,
  signedInPerson,
  signOutOfStudio,
  saveVersionPhase,
  unsavedPropCount,
  toggleVersionsPanel,
  versionsPanelOpen,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {closeStudio, visibilityShortcutLabel} from './StudioHiddenHint'
import {shortcutLabel} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import styles from './toolbar.module.css'
import {
  aiBridgeDisconnected,
  aiBridgeState,
} from '@unseenco/backstage/studio/ai/bridge'
import {studioLayers} from '@unseenco/backstage/studio/styles/layers'

/** A capsule: controls on a card, the same card as the panes. */
const Cap: React.FC<{
  children: React.ReactNode
  /** Holds text as well as buttons (the unsaved status). */
  wide?: boolean
  className?: string
  'data-has-pill'?: string
}> = ({children, wide, className, ...rest}) => (
  <div
    className={cx(styles.cap, className)}
    data-wide={wide ? '' : undefined}
    data-has-pill={rest['data-has-pill']}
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

const CRUMBS_MIN_WIDTH = 140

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

  // Too little room left for a readable name: hide the capsule (kept in
  // layout, so the width doesn't flip back and forth).
  const rootRef = useRef<HTMLDivElement>(null)
  const [tooNarrow, setTooNarrow] = useState(false)
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      setTooNarrow(el.getBoundingClientRect().width <= CRUMBS_MIN_WIDTH)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div
      ref={rootRef}
      className={styles.crumbs}
      data-hidden={tooNarrow ? '' : undefined}
    >
      {crumbs && (
        <Cap
          className={styles.crumbsCap}
          data-has-pill={crumbs.variant ? '' : undefined}
        >
          <span className={styles.crumb}>{crumbs.projectId}</span>
          {crumbs.sheetId !== undefined && (
            <>
              <CrumbChevron className={styles.chev} />
              <b className={styles.crumb}>{crumbs.sheetId}</b>
            </>
          )}
          {crumbs.variant && (
            <Tooltip content="Active variant">
              <span className={styles.variantPill} tabIndex={0}>
                <Variant />
                {crumbs.variant}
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
  return (
    <Tooltip
      wrap
      content={
        <>{DIVERGED_FROM_SAVED_STATE_TITLE}. Click to see every change.</>
      }
    >
      <button
        type="button"
        className={styles.status}
        data-testid="OutlinePanel-UnsavedIndicator"
        aria-haspopup="dialog"
        onClick={openUnsavedChanges}
      >
        <span className={styles.udot} />
        {count > 0
          ? `${count} unsaved ${count === 1 ? 'change' : 'changes'}`
          : 'Unsaved changes'}
      </button>
    </Tooltip>
  )
}

/**
 * Shows once an agent has made a call to this tab (over the dev server's MCP
 * endpoint or the hosted relay). It names the agent as the agent reports itself,
 * which is untrusted text: it's only ever shown as text, trimmed. Clicking
 * stops (or resumes) listening.
 */
const AgentIndicator: React.FC = () => {
  const state = useVal(aiBridgeState.pointer)
  const disconnected = state.status === 'disconnected'
  if (!disconnected && (state.status === 'off' || !state.mcpClient)) {
    return null
  }
  const name = displayAgentName(state.mcpClient?.name, 'The agent')
  const label = disconnected
    ? `${name} disconnected`
    : state.status === 'retrying'
    ? `${name} reconnecting`
    : `${name} connected`
  return (
    <Tooltip
      wrap
      content={
        disconnected
          ? `${name} can no longer edit this tab. Click to let it again.`
          : `${name} can read and preview edits in this tab. Click to disconnect this tab.`
      }
    >
      <button
        type="button"
        className={styles.status}
        data-testid="GlobalToolbar-ClaudeIndicator"
        aria-pressed={!disconnected}
        onClick={() => aiBridgeDisconnected.set(!disconnected)}
      >
        <span className={cx(styles.cdot, disconnected && styles.cdotOff)} />
        <span className={styles.agentName}>{label}</span>
      </button>
    </Tooltip>
  )
}

/**
 * Who is signed in to the versions server, with Sign out; or Sign in, which is
 * what lets an agent connect. Only where the provider has sign-in.
 */
const AccountIndicator: React.FC = () => {
  const config = useVal(remoteVersionsConfig.pointer)
  const person = useVal(signedInPerson.pointer)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  if (!config?.provider.signIn) return null
  if (!person) {
    return (
      <Tooltip wrap content="Sign in to let an AI agent edit this tab">
        <button
          type="button"
          className={styles.status}
          data-testid="GlobalToolbar-SignIn"
          onClick={() => void openSignIn()}
        >
          Sign in
        </button>
      </Tooltip>
    )
  }
  return (
    <>
      <Tooltip wrap content="Signed in">
        <button
          ref={buttonRef}
          type="button"
          className={styles.status}
          data-testid="GlobalToolbar-Account"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <span className={styles.agentName}>
            {person.name || person.email}
          </span>
        </button>
      </Tooltip>
      <Popover
        open={open}
        onOpenChange={setOpen}
        anchor={buttonRef}
        finalFocus={buttonRef}
        side="bottom"
        align="end"
        width={260}
        title="Signed in"
        closeButton
        footer={
          <Button
            variant="ghost"
            data-testid="GlobalToolbar-SignOut"
            onClick={() => {
              setOpen(false)
              void signOutOfStudio()
            }}
          >
            Sign out
          </Button>
        }
      >
        <div className={styles.account}>
          <strong>{person.name}</strong>
          <span>{person.email}</span>
        </div>
      </Popover>
    </>
  )
}

/**
 * Writes every changed project's state to its file through the local dev
 * server. Only on a local page or with a dev server connected (never on staging or
 * production); without a connected dev server it downloads the file.
 */
const PublishButton: React.FC<{hasUnsavedChanges: boolean}> = ({
  hasUnsavedChanges,
}) => {
  const status = useVal(devServerStatus.pointer)
  const phase = useVal(publishPhase.pointer)
  const connected = status.state === 'connected'
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [confirming, setConfirming] = useState(false)
  if (!canPublish(status)) return null

  const tooltip =
    phase.type === 'saving'
      ? 'Publishing…'
      : phase.type === 'saved'
      ? `Saved to ${phase.paths.join(', ')}`
      : !connected
      ? 'No dev server found, so this downloads the state file'
      : hasUnsavedChanges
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
          aria-busy={phase.type === 'saving'}
          onClick={() => {
            if (phase.type !== 'saving') setConfirming(true)
          }}
        >
          {phase.type === 'saving'
            ? 'Publishing…'
            : phase.type === 'saved'
            ? 'Published'
            : 'Publish'}
        </Button>
      </Tooltip>
      <Popover
        open={confirming}
        onOpenChange={setConfirming}
        anchor={buttonRef}
        finalFocus={buttonRef}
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

/** Opens the Save version popover; shown when remote versions are on. */
const SaveVersionButton: React.FC = () => {
  const [open, setOpen] = useState(false)
  const phase = useVal(saveVersionPhase.pointer)
  return (
    <SaveVersionPopover
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          variant="quiet"
          icon={phase.type === 'saved' ? <Check /> : <SaveVersion />}
          aria-busy={phase.type === 'saving'}
          data-testid="GlobalToolbar-SaveVersionButton"
        >
          {phase.type === 'saving'
            ? 'Saving…'
            : phase.type === 'saved'
            ? 'Saved'
            : 'Save version'}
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
 * The right-hand area shows one pane at a time: details or (with remote
 * versions on) versions. Picking a pane shows it, and shows the area if it
 * was hidden; the chevron button hides and shows the area.
 */
const RightPaneSwitch: React.FC<{
  remoteVersionsOn: boolean
  versionsShown: boolean
  areaVisible: boolean
}> = ({remoteVersionsOn, versionsShown, areaVisible}) => {
  if (!remoteVersionsOn) {
    return (
      <ToolButton
        label="Details"
        shortcut={shortcutLabel('toggleDetails')}
        data-testid="GlobalToolbar-DetailsButton"
        selected={areaVisible}
        onClick={() => setRightAreaVisible(!areaVisible)}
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
        value={versionsShown ? 'versions' : 'details'}
        onChange={(pane) => toggleVersionsPanel(pane === 'versions')}
        options={[
          {value: 'details', label: 'Details', icon: <Details />},
          {value: 'versions', label: 'Versions', icon: <History />},
        ]}
      />
    </span>
  )
}

const GlobalToolbar: React.FC = () => {
  const remoteVersionsOn = useVal(remoteVersionsConfig.pointer) !== undefined
  const versionsOpen = useVal(versionsPanelOpen.pointer)
  const versionsShown = versionsOpen && remoteVersionsOn
  const hasUnsavedChanges = usePrism(
    () => studioHasDivergedFromSavedState(),
    [],
  )
  const outlinePinned = useVal(getStudio().atomP.ahistoric.pinOutline) ?? true
  const detailsPinned = useVal(getStudio().atomP.ahistoric.pinDetails) ?? true
  const sequenceEditorPinned =
    useVal(getStudio().atomP.ahistoric.pinSequenceEditor) ?? true
  const notificationsPinned =
    useVal(getStudio().atomP.ahistoric.pinNotifications) ?? false
  const dockedMode = useVal(getStudio().atomP.historic.dockedMode) ?? false
  const {isDocked} = useLayoutMode()
  const {hasNotifications, hasUnread} = useNotifications()

  // Docked, the status sits on the tray; floating, there's no tray behind
  // it, so it goes in a capsule (with Save version, when that's there).
  const statusOnTray = isDocked && hasUnsavedChanges
  const statusInCap = !isDocked && hasUnsavedChanges

  return (
    <div
      className={styles.toolbar}
      data-docked={isDocked ? '' : undefined}
      style={isDocked ? undefined : {zIndex: studioLayers.toolbar}}
    >
      <div className={styles.side}>
        <Cap>
          <ToolButton
            label="Outline"
            shortcut={shortcutLabel('toggleOutline')}
            data-testid="OutlinePanel-TriggerButton"
            selected={outlinePinned}
            onClick={() => {
              getStudio().transaction(({stateEditors, drafts}) => {
                stateEditors.studio.ahistoric.setPinOutline(
                  !(drafts.ahistoric.pinOutline ?? true),
                )
              })
            }}
          >
            <Outline />
          </ToolButton>
          {!isBackstageLiteStudio() && (
            <ToolButton
              label="Sequencer"
              shortcut={shortcutLabel('toggleSequencer')}
              selected={sequenceEditorPinned}
              onClick={() => {
                getStudio().transaction(({stateEditors, drafts}) => {
                  stateEditors.studio.ahistoric.setPinSequenceEditor(
                    !(drafts.ahistoric.pinSequenceEditor ?? true),
                  )
                })
              }}
            >
              <TimelineIcon />
            </ToolButton>
          )}
          <span className={styles.sep} />
          <ToolButton
            label={dockedMode ? 'Float panels' : 'Dock panels'}
            data-testid="DockedLayout-ToggleButton"
            onClick={() => {
              getStudio().transaction(({stateEditors, drafts}) => {
                stateEditors.studio.historic.setDockedMode(
                  !(drafts.historic.dockedMode ?? false),
                )
              })
            }}
          >
            <DockLayout docked={dockedMode} />
          </ToolButton>
          {!isRemoteEditorWindow() && (
            <ToolButton
              label="Open in remote mode"
              onClick={openRemoteEditorWindow}
            >
              <RemoteEditorIcon />
            </ToolButton>
          )}
        </Cap>
        <ExtensionToolbar toolbarId="global" inToolbar />
      </div>
      <Breadcrumbs />
      <div className={cx(styles.side, styles.sideEnd)}>
        <AccountIndicator />
        <AgentIndicator />
        {statusOnTray && <UnsavedStatus />}
        <Cap wide={statusInCap}>
          {statusInCap && <UnsavedStatus />}
          {remoteVersionsOn && <SaveVersionButton />}
          {(statusInCap || remoteVersionsOn) && (
            <span className={styles.sep} data-testid="GlobalToolbar-ResetSep" />
          )}
          <ClearStateButton />
        </Cap>
        <PublishButton hasUnsavedChanges={hasUnsavedChanges} />
        <Cap>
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
          <span className={styles.sep} />
          <RightPaneSwitch
            remoteVersionsOn={remoteVersionsOn}
            versionsShown={versionsShown}
            areaVisible={detailsPinned}
          />
          <ToolButton
            label={`${detailsPinned ? 'Hide' : 'Show'} ${
              versionsShown ? 'versions' : 'details'
            }`}
            data-testid="GlobalToolbar-RightAreaToggle"
            onClick={() => setRightAreaVisible(!detailsPinned)}
          >
            {detailsPinned ? <DoubleChevronRight /> : <DoubleChevronLeft />}
          </ToolButton>
          {!isRemoteEditorWindow() && (
            <Tooltip content="Hide Studio" shortcut={visibilityShortcutLabel()}>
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
  )
}

export default GlobalToolbar
