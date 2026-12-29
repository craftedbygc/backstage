import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {
  floatingCardStyle,
  panelZIndexes,
} from '@unseenco/backstage/studio/panels/BasePanel/common'
import BasePanel, {
  usePanel,
} from '@unseenco/backstage/studio/panels/BasePanel/BasePanel'
import PanelResizers from '@unseenco/backstage/studio/panels/BasePanel/PanelResizers'
import {
  PaneGrip,
  dragZoneClassName,
  usePaneDrag,
} from '@unseenco/backstage/studio/panels/BasePanel/PanelDragZone'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import {
  floatingPaneBaseZIndex,
  useFloatingPaneLayer,
} from '@unseenco/backstage/studio/panels/BasePanel/paneStack'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {detailPanelId} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import CombinePanesButton from '@unseenco/backstage/studio/panels/BasePanel/CombinePanesButton'
import {
  defaultPosition,
  minDims,
} from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import {
  Button,
  IconButton,
  Menu,
  MenuItem,
  SegmentedControl,
  TextInput,
} from '@unseenco/backstage/studio/primitives'
import type {SegmentedOption} from '@unseenco/backstage/studio/primitives'
import {
  ArrowClockwise,
  Ellipsis,
  History,
} from '@unseenco/backstage/studio/uiComponents/icons'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import DoubleChevronRight from '@unseenco/backstage/studio/uiComponents/icons/DoubleChevronRight'
import Pencil from '@unseenco/backstage/studio/uiComponents/icons/Pencil'
import Trash from '@unseenco/backstage/studio/uiComponents/icons/Trash'
import Publish from '@unseenco/backstage/studio/uiComponents/icons/Publish'
import Download from '@unseenco/backstage/studio/uiComponents/icons/Download'
import Eye from '@unseenco/backstage/studio/uiComponents/icons/Eye'
import {
  applyVersion,
  notePreviewedVersionListed,
  previewLoading,
  previewState,
  togglePreview,
} from '@unseenco/backstage/studio/remoteVersions/preview'
import {
  basedOn,
  shortRevision,
} from '@unseenco/backstage/studio/remoteVersions/basedOn'
import {
  canChangeVersion,
  cleanVersionLabel,
  currentProjectState,
  deleteVersion,
  downloadVersionJson,
  forgetAccessKey,
  signedInPerson,
  signOutOfStudio,
  hasAccessKey,
  MAX_LABEL_LENGTH,
  remoteVersionsConfig,
  renameVersion,
  restoreVersion,
  setVersionStatus,
  toggleVersionsPanel,
  versionPlaces,
  versionsChanged,
  withAccess,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {relativeTime} from '@unseenco/backstage/studio/remoteVersions/relativeTime'
import {
  mergeSession,
  openMerge,
  versionChangeSummary,
} from '@unseenco/backstage/studio/remoteVersions/mergeSession'
import type {VersionChangeSummary} from '@unseenco/backstage/studio/remoteVersions/mergeSession'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {versionedProjects} from '@unseenco/backstage/studio/remoteVersions/versionedProjects'
import {RemoteVersionsError} from '@unseenco/backstage/studio/remoteVersions/types'
import type {
  PlacedVersion,
  VersionPlace,
  VersionStatus,
} from '@unseenco/backstage/studio/remoteVersions/types'
import {devServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import {getSavedProjectState} from '@unseenco/backstage/studio/propEditors/savedProjectState'
import {
  canRequestPublish,
  canWithdrawRequest,
  withdrawRequest,
} from '@unseenco/backstage/studio/remoteVersions/publishRequests'
import RequestCard from './RequestCard'
import ShareCard from './ShareCard'
import styles from './VersionsPanel.module.css'

const REFRESH_MS = 30_000

type ProjectList =
  | {type: 'loading'}
  | {type: 'ready'; items: PlacedVersion[]}
  | {type: 'error'; message: string}
  | {type: 'needsKey'}
  /** Versions on this computer, for a project the dev server doesn't know. */
  | {type: 'notConfigured'}

type Lists = Record<string, ProjectList>

const listKey = (place: VersionPlace, projectId: string) =>
  `${place}/${projectId}`

async function fetchList(
  place: VersionPlace,
  projectId: string,
): Promise<ProjectList> {
  try {
    const result = await withAccess('view', (p) => p.list(projectId), place)
    if (!result) return {type: 'needsKey'}
    return {type: 'ready', items: result.items.map((v) => ({...v, place}))}
  } catch (e) {
    if (
      place === 'computer' &&
      e instanceof RemoteVersionsError &&
      e.code === 'not-found'
    ) {
      return {type: 'notConfigured'}
    }
    return {type: 'error', message: (e as Error).message}
  }
}

/** Background refreshes never open the access key dialog. */
const canListQuietly = (place: VersionPlace) =>
  place === 'computer' || hasAccessKey()

/**
 * Lists every project's saved versions in each place: on open, on window
 * focus, and every 30 s while mounted.
 */
function useVersionLists(places: VersionPlace[], projectIds: string[]) {
  const [lists, setLists] = useState<Lists>({})
  const placesKey = places.join('\n')
  const projectsKey = projectIds.join('\n')
  const generations = useRef<Record<VersionPlace, number>>({
    computer: 0,
    remote: 0,
  })

  const refresh = useCallback(
    async (place: VersionPlace, showLoading: boolean) => {
      const ids = projectsKey ? projectsKey.split('\n') : []
      const gen = ++generations.current[place]
      const setAll = (list: ProjectList) =>
        setLists((l) => ({
          ...l,
          ...Object.fromEntries(ids.map((id) => [listKey(place, id), list])),
        }))
      if (showLoading) setAll({type: 'loading'})
      // Sequential: a missing key opens one dialog, not one per project.
      for (const id of ids) {
        const next = await fetchList(place, id)
        if (gen !== generations.current[place]) return
        setLists((l) => ({...l, [listKey(place, id)]: next}))
      }
    },
    [projectsKey],
  )

  const refreshQuietly = useCallback(() => {
    for (const place of placesKey.split('\n') as VersionPlace[]) {
      if (canListQuietly(place)) void refresh(place, false)
    }
  }, [refresh, placesKey])

  useEffect(() => {
    const current = generations.current
    for (const place of placesKey.split('\n') as VersionPlace[]) {
      void refresh(place, true)
    }
    const timer = setInterval(refreshQuietly, REFRESH_MS)
    window.addEventListener('focus', refreshQuietly)
    return () => {
      current.computer++
      current.remote++
      clearInterval(timer)
      window.removeEventListener('focus', refreshQuietly)
    }
  }, [refresh, refreshQuietly, placesKey])

  // A version saved from this page shows up straight away, and the ones on
  // this computer come and go with the dev server.
  const changed = useVal(versionsChanged.pointer)
  const serverState = useVal(devServerStatus.pointer).state
  const trigger = `${changed} ${serverState}`
  const lastTrigger = useRef(trigger)
  useEffect(() => {
    if (trigger === lastTrigger.current) return
    lastTrigger.current = trigger
    refreshQuietly()
  }, [trigger, refreshQuietly])

  /** Forgets the remote lists, when the key or sign-in goes. */
  const clearRemote = useCallback(() => {
    generations.current.remote++
    setLists((l) => ({
      ...l,
      ...Object.fromEntries(
        (projectsKey ? projectsKey.split('\n') : []).map((id) => [
          listKey('remote', id),
          {type: 'needsKey' as const},
        ]),
      ),
    }))
  }, [projectsKey])

  return {lists, refresh, clearRemote}
}

const svgProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

const CheckIcon = () => (
  <svg
    width="10"
    height="10"
    viewBox="0 0 16 16"
    strokeWidth="1.6"
    {...svgProps}
  >
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>
)

const WarnIcon = () => (
  <svg
    width="10"
    height="10"
    viewBox="0 0 16 16"
    strokeWidth="1.5"
    {...svgProps}
  >
    <path d="M8 2.5 14 13H2L8 2.5Z" />
    <path d="M8 6.5v3" />
    <path d="M8 11.3v.1" />
  </svg>
)

const MergeIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 16 16"
    strokeWidth="1.4"
    {...svgProps}
  >
    <circle cx="4.5" cy="3.5" r="1.5" />
    <circle cx="4.5" cy="12.5" r="1.5" />
    <circle cx="11.5" cy="8" r="1.5" />
    <path d="M4.5 5v6" />
    <path d="M4.5 5c0 2.5 2 3 5.5 3" />
  </svg>
)

const KeyIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    strokeWidth="1.4"
    {...svgProps}
  >
    <circle cx="5.5" cy="10.5" r="3" />
    <path d="m7.6 8.4 5.4-5.4" />
    <path d="m11 5 2 2" />
  </svg>
)

const ErrorIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    strokeWidth="1.5"
    {...svgProps}
  >
    <circle cx="8" cy="8" r="5.5" />
    <path d="m6 6 4 4" />
    <path d="m10 6-4 4" />
  </svg>
)

/** A small status label (tray.css `.pill`). */
const Pill: React.FC<{
  tone?: 'ok' | 'warn' | 'info'
  children: React.ReactNode
}> = ({tone, children}) => (
  <span className={styles.pill} data-tone={tone}>
    {tone === 'ok' ? <CheckIcon /> : tone === 'warn' ? <WarnIcon /> : null}
    {children}
  </span>
)

/** The pane's empty, access key and error states (tray.css `.v-state`). */
const PaneState: React.FC<{
  icon: React.ReactNode
  danger?: boolean
  title: React.ReactNode
  children?: React.ReactNode
  role?: string
}> = ({icon, danger, title, children, role}) => (
  <div className={styles.state} role={role}>
    <span
      className={styles.stateIcon}
      data-tone={danger ? 'danger' : undefined}
    >
      {icon}
    </span>
    <b>{title}</b>
    {children}
  </div>
)

const Skeleton: React.FC = () => (
  <div className={styles.skel} aria-label="Loading versions…" role="status">
    {[
      ['62%', '40%'],
      ['48%', '34%'],
      ['70%', '30%'],
    ].map(([a, b]) => (
      <div key={a} className={styles.sk}>
        <i style={{width: a}} />
        <i style={{width: b}} />
      </div>
    ))}
  </div>
)

/** Keeps keys typed in a card away from Studio's shortcuts. */
const stopKeys = (e: React.KeyboardEvent) => e.stopPropagation()

const RenameCard: React.FC<{
  version: PlacedVersion
  onDone: () => void
}> = ({version, onDone}) => {
  const [label, setLabel] = useState(version.label)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const clean = cleanVersionLabel(label)
  const submit = async () => {
    if (!clean || saving) return
    if (clean === version.label) return onDone()
    setSaving(true)
    const ok = await renameVersion(version, clean)
    setSaving(false)
    if (ok) onDone()
  }

  return (
    <form
      className={styles.card}
      aria-label="Rename version"
      data-testid="VersionsPanel-RenameCard"
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          onDone()
        }
      }}
      onKeyUp={stopKeys}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <TextInput
        ref={inputRef}
        aria-label="Version name"
        value={label}
        maxLength={MAX_LABEL_LENGTH}
        onChange={(e) => setLabel(e.target.value)}
      />
      <div className={styles.cardActions}>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!clean || saving}>
          Save
        </Button>
      </div>
    </form>
  )
}

const DeleteCard: React.FC<{
  version: PlacedVersion
  onCancel: () => void
  onDeleted: () => void
}> = ({version, onCancel, onDeleted}) => {
  const [deleting, setDeleting] = useState(false)
  const deleteRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    deleteRef.current?.focus()
  }, [])

  return (
    <form
      className={styles.card}
      data-danger=""
      role="alertdialog"
      aria-label="Delete version"
      data-testid="VersionsPanel-DeleteCard"
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          onCancel()
        }
      }}
      onKeyUp={stopKeys}
      onSubmit={async (e) => {
        e.preventDefault()
        if (deleting) return
        setDeleting(true)
        const ok = await deleteVersion(version)
        if (ok) onDeleted()
        else setDeleting(false)
      }}
    >
      <p className={styles.cardText}>
        Delete “{version.label}”{' '}
        {version.place === 'computer'
          ? 'from this computer'
          : 'for everyone on this site'}
        ?
      </p>
      <div className={styles.cardActions}>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          ref={deleteRef}
          type="submit"
          variant="danger"
          disabled={deleting}
        >
          Delete
        </Button>
      </div>
    </form>
  )
}

const BasedOnLine: React.FC<{
  version: PlacedVersion
  localRevisions: string[]
}> = ({version, localRevisions}) => {
  const based = basedOn(version.baseRevision, localRevisions)
  if (based.kind === 'unknown') return null
  return (
    <div className={styles.dev} data-testid="VersionsPanel-BasedOn">
      <span>
        Based on{' '}
        <span className={styles.mono}>{shortRevision(based.revision)}</span> ·{' '}
        {based.kind === 'same' ? (
          'same as local'
        ) : based.kind === 'behind' ? (
          `${based.revisionsBehind} ${
            based.revisionsBehind === 1 ? 'rev' : 'revs'
          } behind local`
        ) : (
          <span className={styles.older}>older build</span>
        )}
      </span>
    </div>
  )
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

const COMPARE_DEBOUNCE_MS = 600

/** `value`, once it has stayed the same for `ms`. */
function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (settled === value) return
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms, settled])
  return settled
}

/** Dev mode: how the version would merge into the local state. */
const ChangesLine: React.FC<{version: PlacedVersion}> = ({version}) => {
  // Subscribing to the local state recomputes the line after every edit.
  const liveLocal = useVal(
    getStudio().atomP.historic.coreByProject[version.projectId as ProjectId],
  )
  // Edits (dragging keyframes, scrubbing values) change the state many times
  // a second: compare once they settle.
  const local = useDebounced(liveLocal, COMPARE_DEBOUNCE_MS)
  const [summary, setSummary] = useState<
    VersionChangeSummary | 'error' | undefined
  >()
  useEffect(() => {
    if (!local) return
    let live = true
    versionChangeSummary(version)?.then(
      (s) => live && setSummary(s),
      () => live && setSummary('error'),
    )
    return () => {
      live = false
    }
  }, [local, version.projectId, version.id, version.updatedAt])

  return (
    <div className={styles.dev} data-testid="VersionsPanel-Changes">
      {summary === undefined ? (
        <Pill>Changes · comparing…</Pill>
      ) : summary === 'error' ? (
        <Pill>Changes · couldn't compare</Pill>
      ) : summary.changed === 0 ? (
        <Pill>Changes · nothing new</Pill>
      ) : summary.conflicts === 0 ? (
        <Pill tone="ok">
          {plural(summary.changed, 'prop', 'props')} · merges cleanly
        </Pill>
      ) : (
        <Pill tone="warn">
          {plural(summary.changed, 'prop', 'props')} ·{' '}
          {plural(summary.conflicts, 'conflict', 'conflicts')}
        </Pill>
      )}
    </div>
  )
}

const MergeButton: React.FC<{version: PlacedVersion}> = ({version}) => (
  <Button
    className={styles.small}
    variant="primary"
    icon={<MergeIcon />}
    disabled={!!useVal(mergeSession.pointer)}
    data-testid="VersionsPanel-Merge"
    onClick={() => void openMerge(version)}
  >
    Merge…
  </Button>
)

/**
 * A version on this computer: the person's own earlier state, so it's used
 * whole. If the project was published since it was saved, that would drop what
 * was published, so merging comes first.
 */
const ComputerVersionActions: React.FC<{
  version: PlacedVersion
  publishedSince: boolean
}> = ({version, publishedSince}) => (
  <>
    {publishedSince ? (
      <>
        <div className={styles.dev} data-testid="VersionsPanel-PublishedSince">
          <span>The project was published after this was saved</span>
        </div>
        <ChangesLine version={version} />
      </>
    ) : null}
    <div className={styles.btns}>
      {publishedSince ? <MergeButton version={version} /> : null}
      <Button
        className={styles.small}
        variant={publishedSince ? 'ghost' : 'primary'}
        data-testid="VersionsPanel-Use"
        onClick={() => void applyVersion(version)}
      >
        Use this version
      </Button>
    </div>
  </>
)

/** Who asked for a version to be published, or who turned it down. */
const RequestLines: React.FC<{version: PlacedVersion; live: boolean}> = ({
  version,
  live,
}) => {
  const {request, resolution, status} = version
  if (!request) return null
  return (
    <div data-testid="VersionsPanel-Request">
      <p className={styles.request}>
        {status === 'open'
          ? `${request.by.name} asked to publish this ${relativeTime(request.at)}`
          : status === 'dismissed'
            ? `${resolution?.by.name ?? 'Someone'} dismissed the request`
            : live
              ? 'Its changes are on this site'
              : 'Waiting for a deploy'}
      </p>
      {status === 'open' && request.note ? (
        <p className={styles.request}>“{request.note}”</p>
      ) : null}
    </div>
  )
}

/** Request publish, or Withdraw. Developers merge instead of asking. */
const RequestActions: React.FC<{
  version: PlacedVersion
  onRequest: () => void
}> = ({version, onRequest}) => {
  const [withdrawing, setWithdrawing] = useState(false)
  const waiting = version.status === 'open' && !!version.request
  if (version.status === 'merged') return null
  if (waiting && !canWithdrawRequest(version)) return null
  return (
    <div className={styles.btns}>
      {waiting ? (
        <Button
          className={styles.small}
          variant="ghost"
          disabled={withdrawing}
          onClick={async () => {
            setWithdrawing(true)
            await withdrawRequest(version)
            setWithdrawing(false)
          }}
        >
          Withdraw request
        </Button>
      ) : (
        <Button
          className={styles.small}
          variant="secondary"
          data-testid="VersionsPanel-Request-Button"
          onClick={onRequest}
        >
          Request publish
        </Button>
      )}
    </div>
  )
}

const VersionRow: React.FC<{
  version: PlacedVersion
  /** Remote mode only reads; elsewhere, versions can be merged. */
  devMode: boolean
  canShare: boolean
  localRevisions: string[]
  /** The history in the project's state file, newest first. */
  savedRevisions: string[]
  onDeleted: (version: PlacedVersion) => void
}> = ({
  version,
  devMode,
  canShare,
  localRevisions,
  savedRevisions,
  onDeleted,
}) => {
  const [mode, setMode] = useState<
    'idle' | 'renaming' | 'deleting' | 'sharing' | 'requesting'
  >('idle')
  const canRequest = usePrism(canRequestPublish, [])
  const preview = useVal(previewState.pointer)
  const loading = useVal(previewLoading.pointer) === version.id
  const previewing =
    preview?.type === 'previewing' && preview.version.id === version.id
  useVal(signedInPerson.pointer) // canChangeVersion() depends on it
  const canChange = canChangeVersion(version)

  if (mode === 'renaming') {
    return <RenameCard version={version} onDone={() => setMode('idle')} />
  }
  if (mode === 'deleting') {
    return (
      <DeleteCard
        version={version}
        onCancel={() => setMode('idle')}
        onDeleted={() => onDeleted(version)}
      />
    )
  }

  if (mode === 'sharing') {
    return <ShareCard version={version} onDone={() => setMode('idle')} />
  }
  if (mode === 'requesting') {
    return <RequestCard version={version} onDone={() => setMode('idle')} />
  }

  const onComputer = version.place === 'computer'
  const merged = !onComputer && version.status === 'merged'
  const dismissed = !onComputer && version.status === 'dismissed'
  const requested = !!version.request && version.status === 'open'
  const setStatus = (status: VersionStatus) =>
    void setVersionStatus(version, status, version.status)
  const [savedRevision] = savedRevisions
  // On a deployed site: its build has the version.
  const live = !devMode && merged && savedRevisions.includes(version.revision)

  return (
    <div
      className={styles.item}
      data-testid="VersionsPanel-Row"
      data-selected={previewing ? '' : undefined}
    >
      <div className={styles.top}>
        <span className={styles.name} title={version.label}>
          {version.label}
        </span>
        {merged ? <Pill tone="ok">{live ? 'Live' : 'Merged'}</Pill> : null}
        {requested ? <Pill tone="info">Requested</Pill> : null}
        {dismissed && (devMode || version.request) ? (
          <Pill>Dismissed</Pill>
        ) : null}
        <span className={styles.acts}>
          <Tooltip content={previewing ? 'Exit preview' : 'Preview'}>
            <IconButton
              label="Preview"
              size="sm"
              selected={previewing}
              disabled={loading}
              data-testid="VersionsPanel-Preview"
              onClick={() => void togglePreview(version)}
            >
              <Eye />
            </IconButton>
          </Tooltip>
          {canChange ? (
            <>
              <Tooltip content="Rename">
                <IconButton
                  label="Rename"
                  size="sm"
                  onClick={() => setMode('renaming')}
                >
                  <Pencil />
                </IconButton>
              </Tooltip>
              <Tooltip content="Delete">
                <IconButton
                  label="Delete"
                  size="sm"
                  onClick={() => setMode('deleting')}
                >
                  <Trash />
                </IconButton>
              </Tooltip>
            </>
          ) : null}
          {devMode ? (
            <Menu
              tooltip="More"
              align="end"
              trigger={
                <IconButton label="More" size="sm">
                  <Ellipsis />
                </IconButton>
              }
            >
              {onComputer && canShare ? (
                <MenuItem icon={<Publish />} onClick={() => setMode('sharing')}>
                  Share…
                </MenuItem>
              ) : null}
              {onComputer && savedRevision === version.baseRevision ? (
                <MenuItem
                  icon={<MergeIcon />}
                  onClick={() => void openMerge(version)}
                >
                  Merge…
                </MenuItem>
              ) : null}
              {merged ? (
                <MenuItem
                  icon={<ArrowClockwise />}
                  onClick={() => setStatus('open')}
                >
                  Reopen
                </MenuItem>
              ) : null}
              <MenuItem
                icon={<Download />}
                onClick={() => void downloadVersionJson(version)}
              >
                Download JSON
              </MenuItem>
            </Menu>
          ) : null}
        </span>
      </div>
      <div className={styles.sub}>
        <span>
          {onComputer ? null : `${version.author.name} · `}
          {relativeTime(version.createdAt)} ·{' '}
          {plural(version.summary.changed, 'change', 'changes')}
        </span>
      </div>
      {onComputer ? null : <RequestLines version={version} live={live} />}
      {onComputer ? (
        <ComputerVersionActions
          version={version}
          publishedSince={
            !!savedRevision && savedRevision !== version.baseRevision
          }
        />
      ) : devMode ? (
        <>
          <BasedOnLine version={version} localRevisions={localRevisions} />
          {merged ? null : <ChangesLine version={version} />}
          {merged ? null : (
            <div className={styles.btns}>
              <MergeButton version={version} />
              <Button
                className={styles.small}
                variant="ghost"
                onClick={() => setStatus(dismissed ? 'open' : 'dismissed')}
              >
                {dismissed ? 'Reopen' : 'Dismiss'}
              </Button>
            </div>
          )}
        </>
      ) : canRequest ? (
        <RequestActions
          version={version}
          onRequest={() => setMode('requesting')}
        />
      ) : null}
    </div>
  )
}

const UNDO_MS = 8000

const UndoNotice: React.FC<{
  version: PlacedVersion
  onClose: () => void
}> = ({version, onClose}) => {
  useEffect(() => {
    const timer = setTimeout(onClose, UNDO_MS)
    return () => clearTimeout(timer)
  }, [onClose])
  return (
    <div
      className={styles.undo}
      role="status"
      data-testid="VersionsPanel-UndoBar"
    >
      <Trash />
      <span>Deleted “{version.label}”</span>
      <Button
        className={styles.small}
        variant="quiet"
        onClick={async () => {
          onClose()
          await restoreVersion(version)
        }}
      >
        Undo
      </Button>
    </div>
  )
}

const EMPTY_TAB_MESSAGE: Record<VersionStatus, string> = {
  open: 'No open versions.',
  merged: 'Nothing merged yet.',
  dismissed: 'Nothing dismissed.',
}

const TAB_NAMES: [VersionStatus, string][] = [
  ['open', 'Open'],
  ['merged', 'Merged'],
  ['dismissed', 'Dismissed'],
]

/** For developers: what someone is waiting for, then the rest as listed. */
const requestedFirst = (versions: PlacedVersion[]) => [
  ...versions.filter((v) => v.request),
  ...versions.filter((v) => !v.request),
]

type PlaceSectionProps = {
  place: VersionPlace
  projectIds: string[]
  lists: Lists
  refresh: (place: VersionPlace, showLoading: boolean) => Promise<void>
}

const PLACE_NAMES: Record<VersionPlace, string> = {
  computer: 'On this computer',
  remote: 'Remote',
}

/** How many of each status a place's lists hold. */
function countVersions(lists: Array<ProjectList | undefined>) {
  const byStatus: Record<VersionStatus, number> = {
    open: 0,
    merged: 0,
    dismissed: 0,
  }
  let total = 0
  for (const l of lists) {
    if (l?.type !== 'ready') continue
    total += l.items.length
    for (const v of l.items) byStatus[v.status]++
  }
  return {total, byStatus}
}

/** Who sees a place's versions. */
const PlaceIntro: React.FC<{place: VersionPlace}> = ({place}) => {
  const person = useVal(signedInPerson.pointer)
  const ownOnly =
    !!person && !remoteVersionsConfig.get()?.provider.accessKey?.has()
  return (
    <p className={styles.intro}>
      {place === 'computer'
        ? 'Only you see these. They are files next to your project, kept out of git.'
        : remoteVersionsConfig.get()?.provider.inBrowser
          ? 'Only you see these. They are kept in this browser.'
          : ownOnly
            ? 'Everyone who can open this site can see and preview these. You can rename and delete your own.'
            : 'Everyone who can open this site can see and preview these. With the access key, you can rename and delete any of them.'}
    </p>
  )
}

/**
 * One place's versions, project by project. With both places in the pane,
 * each gets a heading (`alone` is false) and they scroll together.
 */
const PlaceSection: React.FC<PlaceSectionProps & {alone: boolean}> = ({
  place,
  projectIds,
  lists,
  refresh,
  alone,
}) => {
  const [tab, setTab] = useState<VersionStatus>('open')
  const [undo, setUndo] = useState<PlacedVersion | undefined>()
  const closeUndo = useCallback(() => setUndo(undefined), [])
  const mode = useVal(remoteVersionsConfig.pointer)?.mode
  // Versions on this computer only exist where the project can be edited.
  const devMode = place === 'computer' || mode === 'dev'
  const tabbed = place === 'remote' && devMode

  // Dev mode compares each version's base revision with the local history.
  const localRevisions = useMemo(() => {
    const out: Record<string, string[]> = {}
    if (!tabbed) return out
    for (const id of projectIds) {
      // Read-only: createContentOfSaveFile() would add a revision.
      out[id] = currentProjectState(id)?.revisionHistory ?? []
    }
    return out
  }, [tabbed, lists])
  const savedRevisions = usePrism(() => {
    const out: Record<string, string[]> = {}
    for (const [id, project] of Object.entries(val(getStudio().projectsP))) {
      out[id] = getSavedProjectState(project)?.revisionHistory ?? []
    }
    return out
  }, [])

  const entries = projectIds.map(
    (id) => [id, lists[listKey(place, id)]] as const,
  )
  const {total, byStatus} = countVersions(entries.map(([, l]) => l))
  const count = tabbed ? byStatus[tab] : total
  const everyoneNeedsKey =
    entries.length > 0 && entries.every(([, l]) => l?.type === 'needsKey')

  const needsKey = (
    <PaneState
      icon={<KeyIcon />}
      title="Seeing versions needs this site’s access key."
    >
      <Button variant="primary" onClick={() => void refresh(place, true)}>
        Enter access key
      </Button>
    </PaneState>
  )

  const tabOptions: SegmentedOption<VersionStatus>[] = TAB_NAMES.map(
    ([value, name]) => ({
      value,
      label: `${name} · ${byStatus[value]}`,
      className: styles.tab,
    }),
  )
  const tabs = tabbed ? (
    <div className={styles.tabs}>
      <SegmentedControl
        aria-label="Version status"
        className={styles.seg}
        options={tabOptions}
        value={tab}
        onChange={(t: VersionStatus) => setTab(t)}
      />
    </div>
  ) : null

  const rows = everyoneNeedsKey
    ? needsKey
    : entries.map(([id, list]) => (
        <div key={id} className={styles.project}>
          {entries.length > 1 ? (
            <div className={styles.projectName}>{id}</div>
          ) : null}
          {undo?.projectId === id ? (
            <UndoNotice key={undo.id} version={undo} onClose={closeUndo} />
          ) : null}
          {!list || list.type === 'loading' ? (
            <Skeleton />
          ) : list.type === 'error' ? (
            <PaneState
              icon={<ErrorIcon />}
              danger
              title="Couldn’t load versions"
              role="alert"
            >
              <p>{list.message}</p>
              <Button variant="ghost" onClick={() => void refresh(place, true)}>
                Retry
              </Button>
            </PaneState>
          ) : list.type === 'needsKey' ? (
            needsKey
          ) : list.type === 'notConfigured' ? (
            <PaneState icon={<History />} title="Not set up for versions">
              <p>
                Add “{id}” to backstage.config.json to keep its versions on this
                computer.
              </p>
            </PaneState>
          ) : list.items.length === 0 ? (
            <PaneState icon={<History />} title="No versions yet">
              <p>
                {place === 'computer' ||
                remoteVersionsConfig.get()?.provider.inBrowser
                  ? 'Save one from the toolbar to come back to it later.'
                  : devMode
                    ? 'Versions saved on the remote site show up here.'
                    : 'Save one from the toolbar. Everyone who can open this site will see it here.'}
              </p>
            </PaneState>
          ) : (
            (tabbed
              ? requestedFirst(list.items.filter((v) => v.status === tab))
              : list.items
            ).map((v) => (
              <VersionRow
                key={v.id}
                version={v}
                devMode={devMode}
                canShare={!alone}
                localRevisions={localRevisions[id] ?? []}
                savedRevisions={savedRevisions[id] ?? []}
                onDeleted={setUndo}
              />
            ))
          )}
          {tabbed &&
          list?.type === 'ready' &&
          list.items.length > 0 &&
          !list.items.some((v) => v.status === tab) ? (
            <div className={styles.state}>
              <p>{EMPTY_TAB_MESSAGE[tab]}</p>
            </div>
          ) : null}
        </div>
      ))

  if (alone) {
    return (
      <>
        <PlaceIntro place={place} />
        {tabs}
        <ScrollArea grow viewportClassName={styles.list}>
          {rows}
        </ScrollArea>
      </>
    )
  }
  return (
    <section
      className={styles.place}
      aria-label={PLACE_NAMES[place]}
      data-testid={`VersionsPanel-Place-${place}`}
    >
      <h3 className={styles.placeName}>
        {PLACE_NAMES[place]}
        {count > 0 ? <span className={styles.count}>{count}</span> : null}
      </h3>
      <PlaceIntro place={place} />
      {tabs}
      {rows}
    </section>
  )
}

const VersionsPanelBody: React.FC<{docked: boolean}> = ({docked}) => {
  const pinned = useVal(getStudio().atomP.ahistoric.pinDetails) !== false
  const visible = pinned
  const projects = versionedProjects(useVal(getStudio().projectsP))
  const projectIds = Object.keys(projects).sort()
  const places = usePrism(versionPlaces, [])
  const {lists, refresh, clearRemote} = useVersionLists(places, projectIds)
  const panel = usePanel()
  const [headNode, setHeadNode] = useState<HTMLDivElement | null>(null)
  const isDraggingPane = usePaneDrag(headNode, !docked)
  const layer = useFloatingPaneLayer(floatingPaneBaseZIndex.propsPanel, !docked)
  const person = useVal(signedInPerson.pointer)
  const provider = useVal(remoteVersionsConfig.pointer)?.provider
  const hasKey = !!provider?.accessKey
  const hasSignIn = !!provider?.signIn

  // A previewed version someone else deleted gets flagged in the preview bar.
  useEffect(() => {
    for (const [key, l] of Object.entries(lists)) {
      if (l?.type !== 'ready') continue
      const slash = key.indexOf('/')
      notePreviewedVersionListed(
        key.slice(0, slash) as VersionPlace,
        key.slice(slash + 1),
        l.items.map((v) => v.id),
      )
    }
  }, [lists])

  const alone = places.length === 1
  // With two places, each heading has its own count.
  const total = alone ? countVersions(Object.values(lists)).total : 0

  return (
    <aside
      className={styles.panel}
      aria-label="Versions"
      data-testid="VersionsPanel"
      data-docked={docked ? '' : undefined}
      data-pane-card={docked ? undefined : ''}
      data-hidden={visible ? undefined : ''}
      style={{
        ...(docked
          ? {zIndex: panelZIndexes.propsPanel}
          : {
              zIndex: layer.zIndex,
              ...floatingCardStyle(panel),
            }),
      }}
      onPointerDownCapture={layer.onPointerDownCapture}
    >
      {docked ? null : <PanelResizers />}
      <div
        className={cx(styles.head, !docked && dragZoneClassName)}
        data-pane-bar={docked ? undefined : ''}
        data-dragging={isDraggingPane || undefined}
        ref={setHeadNode}
      >
        {docked ? null : <PaneGrip />}
        <h2 className={styles.title}>
          Versions
          {total > 0 ? <span className={styles.count}>{total}</span> : null}
        </h2>
        <Tooltip content="Refresh">
          <IconButton
            label="Refresh"
            size="sm"
            onClick={() => {
              for (const place of places) {
                void refresh(place, !canListQuietly(place))
              }
            }}
          >
            <ArrowClockwise />
          </IconButton>
        </Tooltip>
        <Tooltip content="Show details">
          <IconButton
            label="Show details"
            size="sm"
            data-testid="VersionsPanel-BackButton"
            onClick={() => toggleVersionsPanel(false)}
          >
            <DoubleChevronRight />
          </IconButton>
        </Tooltip>
        <CombinePanesButton />
        {docked ? null : (
          <Tooltip content="Close versions">
            <IconButton
              label="Close versions"
              size="sm"
              data-testid="VersionsPanel-CloseButton"
              onClick={() =>
                getStudio().transaction(({stateEditors}) => {
                  stateEditors.studio.ahistoric.setPinDetails(false)
                })
              }
            >
              <Close />
            </IconButton>
          </Tooltip>
        )}
      </div>
      {alone ? (
        <PlaceSection
          key={places[0]}
          place={places[0]}
          projectIds={projectIds}
          lists={lists}
          refresh={refresh}
          alone
        />
      ) : (
        <ScrollArea grow viewportClassName={styles.list}>
          {places.map((place) => (
            <PlaceSection
              key={place}
              place={place}
              projectIds={projectIds}
              lists={lists}
              refresh={refresh}
              alone={false}
            />
          ))}
        </ScrollArea>
      )}
      <div className={styles.foot}>
        Project <b>{projectIds.join(', ')}</b> (set in code) · refreshes while
        open
        {places.includes('remote') && (hasKey || hasSignIn) ? (
          <>
            {' · '}
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                if (person) void signOutOfStudio()
                else forgetAccessKey()
                clearRemote()
              }}
            >
              {person ? 'Sign out' : 'Forget key'}
            </button>
          </>
        ) : null}
      </div>
    </aside>
  )
}

/**
 * Takes the details pane's slot while open (floating and docked), so the
 * page never resizes.
 */
const VersionsPanel: React.FC = () => {
  const {fillsSlot: isDocked, detailsWidth, viewportHeight} = useLayoutMode()
  const overrideDims = isDocked
    ? {width: detailsWidth, height: viewportHeight, left: 0, top: 0}
    : undefined
  return (
    <BasePanel
      panelId={detailPanelId}
      defaultPosition={defaultPosition}
      minDims={minDims}
      overrideDims={overrideDims}
      positionUnit="px"
    >
      <VersionsPanelBody docked={isDocked} />
    </BasePanel>
  )
}

export default VersionsPanel
