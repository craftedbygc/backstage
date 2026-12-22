import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {useVal} from '@unseenco/backstage/react'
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
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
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
import Download from '@unseenco/backstage/studio/uiComponents/icons/Download'
import Eye from '@unseenco/backstage/studio/uiComponents/icons/Eye'
import {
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
import type {
  RemoteVersionMeta,
  VersionStatus,
} from '@unseenco/backstage/studio/remoteVersions/types'
import styles from './VersionsPanel.module.css'

const REFRESH_MS = 30_000

type ProjectList =
  | {type: 'loading'}
  | {type: 'ready'; items: RemoteVersionMeta[]}
  | {type: 'error'; message: string}
  | {type: 'needsKey'}

type Lists = Record<string, ProjectList>

/**
 * Lists every project's saved versions: on open, on window focus, and every
 * 30 s while mounted.
 */
function useVersionLists(projectIds: string[]) {
  const [lists, setLists] = useState<Lists>({})
  const key = projectIds.join('\n')
  const generation = useRef(0)

  const refresh = useCallback(
    async (showLoading: boolean) => {
      const ids = key ? key.split('\n') : []
      const gen = ++generation.current
      if (showLoading) {
        setLists(Object.fromEntries(ids.map((id) => [id, {type: 'loading'}])))
      }
      // Sequential: a missing key opens one dialog, not one per project.
      for (const id of ids) {
        let next: ProjectList
        try {
          const result = await withAccess('view', (p) => p.list(id))
          next = result
            ? {type: 'ready', items: result.items}
            : {type: 'needsKey'}
        } catch (e) {
          next = {type: 'error', message: (e as Error).message}
        }
        if (gen !== generation.current) return
        setLists((l) => ({...l, [id]: next}))
      }
    },
    [key],
  )

  useEffect(() => {
    void refresh(true)
    // Background refreshes never open the access key dialog.
    const quiet = () => {
      if (hasAccessKey()) void refresh(false)
    }
    const timer = setInterval(quiet, REFRESH_MS)
    window.addEventListener('focus', quiet)
    return () => {
      generation.current++
      clearInterval(timer)
      window.removeEventListener('focus', quiet)
    }
  }, [refresh])

  // A version saved from this page shows up straight away.
  const changed = useVal(versionsChanged.pointer)
  const firstChange = useRef(changed)
  useEffect(() => {
    if (changed !== firstChange.current && hasAccessKey()) void refresh(false)
  }, [changed, refresh])

  const clear = useCallback(() => {
    generation.current++
    setLists(
      Object.fromEntries(
        (key ? key.split('\n') : []).map((id) => [id, {type: 'needsKey'}]),
      ),
    )
  }, [key])

  return {lists, refresh, clear}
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
  tone?: 'ok' | 'warn'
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
  version: RemoteVersionMeta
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
    const ok = await renameVersion(version.projectId, version.id, clean)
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
  version: RemoteVersionMeta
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
        const ok = await deleteVersion(version.projectId, version.id)
        if (ok) onDeleted()
        else setDeleting(false)
      }}
    >
      <p className={styles.cardText}>
        Delete “{version.label}” for everyone on this site?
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
  version: RemoteVersionMeta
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
const ChangesLine: React.FC<{version: RemoteVersionMeta}> = ({version}) => {
  // Subscribing to the local state recomputes the line after every edit.
  const liveLocal = useVal(
    getStudio().atomP.historic.coreByProject[version.projectId as ProjectId],
  )
  // Edits (dragging keyframes, scrubbing values) change the state many times
  // a second: compare once they settle.
  const local = useDebounced(liveLocal, COMPARE_DEBOUNCE_MS)
  const provider = useVal(remoteVersionsConfig.pointer)?.provider
  const [summary, setSummary] = useState<
    VersionChangeSummary | 'error' | undefined
  >()
  useEffect(() => {
    if (!provider || !local) return
    let live = true
    versionChangeSummary(provider, version.projectId, version.id)?.then(
      (s) => live && setSummary(s),
      () => live && setSummary('error'),
    )
    return () => {
      live = false
    }
  }, [provider, local, version.projectId, version.id, version.updatedAt])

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

const VersionRow: React.FC<{
  version: RemoteVersionMeta
  devMode: boolean
  localRevisions: string[]
  onDeleted: (version: RemoteVersionMeta) => void
}> = ({version, devMode, localRevisions, onDeleted}) => {
  const [mode, setMode] = useState<'idle' | 'renaming' | 'deleting'>('idle')
  const preview = useVal(previewState.pointer)
  const loading = useVal(previewLoading.pointer) === version.id
  const previewing =
    preview?.type === 'previewing' && preview.version.id === version.id
  const merging = useVal(mergeSession.pointer)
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

  const merged = version.status === 'merged'
  const dismissed = version.status === 'dismissed'
  const setStatus = (status: VersionStatus) =>
    void setVersionStatus(version.projectId, version.id, status)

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
        {merged ? <Pill tone="ok">Merged</Pill> : null}
        {devMode && dismissed ? <Pill>Dismissed</Pill> : null}
        <span className={styles.acts}>
          <Tooltip content={previewing ? 'Exit preview' : 'Preview'}>
            <IconButton
              label="Preview"
              size="sm"
              selected={previewing}
              disabled={loading}
              data-testid="VersionsPanel-Preview"
              onClick={() =>
                void togglePreview(version.projectId, version.id, version)
              }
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
              <MenuItem
                icon={<Download />}
                onClick={() =>
                  void downloadVersionJson(version.projectId, version.id)
                }
              >
                Download JSON
              </MenuItem>
            </Menu>
          ) : null}
        </span>
      </div>
      <div className={styles.sub}>
        <span>
          {version.author.name} · {relativeTime(version.createdAt)} ·{' '}
          {plural(version.summary.changed, 'change', 'changes')}
        </span>
      </div>
      {devMode ? (
        <>
          <BasedOnLine version={version} localRevisions={localRevisions} />
          {merged ? null : <ChangesLine version={version} />}
          {merged ? null : (
            <div className={styles.btns}>
              <Button
                className={styles.small}
                variant="primary"
                icon={<MergeIcon />}
                disabled={!!merging}
                data-testid="VersionsPanel-Merge"
                onClick={() =>
                  void openMerge(version.projectId, version.id, version)
                }
              >
                Merge…
              </Button>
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
      ) : null}
    </div>
  )
}

const UNDO_MS = 8000

const UndoNotice: React.FC<{
  version: RemoteVersionMeta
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
          await restoreVersion(version.projectId, version.id)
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

const VersionsPanelBody: React.FC<{docked: boolean}> = ({docked}) => {
  const pinned = useVal(getStudio().atomP.ahistoric.pinDetails) !== false
  const visible = pinned
  const projects = versionedProjects(useVal(getStudio().projectsP))
  const projectIds = Object.keys(projects).sort()
  const {lists, refresh, clear} = useVersionLists(projectIds)
  const panel = usePanel()
  const [headNode, setHeadNode] = useState<HTMLDivElement | null>(null)
  const isDraggingPane = usePaneDrag(headNode, !docked)
  const layer = useFloatingPaneLayer(floatingPaneBaseZIndex.propsPanel, !docked)
  const devMode = useVal(remoteVersionsConfig.pointer)?.mode === 'dev'
  const person = useVal(signedInPerson.pointer)
  const ownOnly =
    !!person && !remoteVersionsConfig.get()?.provider.accessKey?.has()
  const [tab, setTab] = useState<VersionStatus>('open')
  const [undo, setUndo] = useState<RemoteVersionMeta | undefined>()
  const closeUndo = useCallback(() => setUndo(undefined), [])

  // Dev mode compares each version's base revision with the local history.
  const localRevisions = useMemo(() => {
    const out: Record<string, string[]> = {}
    if (!devMode) return out
    for (const id of projectIds) {
      // Read-only: createContentOfSaveFile() would add a revision.
      out[id] = currentProjectState(id)?.revisionHistory ?? []
    }
    return out
  }, [devMode, lists])

  // A previewed version someone else deleted gets flagged in the preview bar.
  useEffect(() => {
    for (const [id, l] of Object.entries(lists)) {
      if (l?.type === 'ready') {
        notePreviewedVersionListed(
          id,
          l.items.map((v) => v.id),
        )
      }
    }
  }, [lists])

  const counts: Record<VersionStatus, number> = {
    open: 0,
    merged: 0,
    dismissed: 0,
  }
  let total = 0
  let anyReady = false
  for (const l of Object.values(lists)) {
    if (l?.type !== 'ready') continue
    anyReady = true
    total += l.items.length
    for (const v of l.items) counts[v.status]++
  }
  const shownCount = devMode ? counts[tab] : total

  const entries = projectIds.map((id) => [id, lists[id]] as const)
  const everyoneNeedsKey =
    entries.length > 0 && entries.every(([, l]) => l?.type === 'needsKey')

  const tabOptions: SegmentedOption<VersionStatus>[] = TAB_NAMES.map(
    ([value, name]) => ({
      value,
      label: `${name} · ${counts[value]}`,
      className: styles.tab,
    }),
  )

  const needsKey = (
    <PaneState
      icon={<KeyIcon />}
      title="Seeing versions needs this site’s access key."
    >
      <Button variant="primary" onClick={() => void refresh(true)}>
        Enter access key
      </Button>
    </PaneState>
  )

  return (
    <aside
      className={styles.panel}
      aria-label="Versions"
      data-testid="VersionsPanel"
      data-docked={docked ? '' : undefined}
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
          {anyReady && shownCount > 0 ? (
            <span className={styles.count}>{shownCount}</span>
          ) : null}
        </h2>
        <Tooltip content="Refresh">
          <IconButton
            label="Refresh"
            size="sm"
            onClick={() => void refresh(!hasAccessKey())}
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
      <p className={styles.intro}>
        {ownOnly
          ? 'Everyone who can open this site can see and preview these. You can rename and delete your own.'
          : 'Everyone who can open this site can see and preview these. With the access key, you can rename and delete any of them.'}
      </p>
      {devMode ? (
        <div className={styles.tabs}>
          <SegmentedControl
            aria-label="Version status"
            className={styles.seg}
            options={tabOptions}
            value={tab}
            onChange={(t: VersionStatus) => setTab(t)}
          />
        </div>
      ) : null}
      <ScrollArea grow viewportClassName={styles.list}>
        {everyoneNeedsKey
          ? needsKey
          : entries.map(([id, list]) => (
              <div key={id} className={styles.project}>
                {entries.length > 1 ? (
                  <div className={styles.projectName}>{id}</div>
                ) : null}
                {undo?.projectId === id ? (
                  <UndoNotice
                    key={undo.id}
                    version={undo}
                    onClose={closeUndo}
                  />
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
                    <Button variant="ghost" onClick={() => void refresh(true)}>
                      Retry
                    </Button>
                  </PaneState>
                ) : list.type === 'needsKey' ? (
                  needsKey
                ) : list.items.length === 0 ? (
                  <PaneState icon={<History />} title="No versions yet">
                    <p>
                      {devMode
                        ? 'Versions saved on the remote site show up here.'
                        : 'Save one from the toolbar. Everyone who can open this site will see it here.'}
                    </p>
                  </PaneState>
                ) : (
                  (devMode
                    ? list.items.filter((v) => v.status === tab)
                    : list.items
                  ).map((v) => (
                    <VersionRow
                      key={v.id}
                      version={v}
                      devMode={devMode}
                      localRevisions={localRevisions[id] ?? []}
                      onDeleted={setUndo}
                    />
                  ))
                )}
                {devMode &&
                list?.type === 'ready' &&
                list.items.length > 0 &&
                !list.items.some((v) => v.status === tab) ? (
                  <div className={styles.state}>
                    <p>{EMPTY_TAB_MESSAGE[tab]}</p>
                  </div>
                ) : null}
              </div>
            ))}
      </ScrollArea>
      <div className={styles.foot}>
        Project <b>{projectIds.join(', ')}</b> (set in code) · refreshes while
        open ·{' '}
        <button
          type="button"
          className={styles.link}
          onClick={() => {
            if (person) void signOutOfStudio()
            else forgetAccessKey()
            clear()
          }}
        >
          {person ? 'Sign out' : 'Forget key'}
        </button>
      </div>
    </aside>
  )
}

/**
 * Takes the details pane's slot while open (floating and docked), so the
 * page never resizes.
 */
const VersionsPanel: React.FC = () => {
  const {isDocked, detailsWidth, viewportHeight} = useLayoutMode()
  const overrideDims = isDocked
    ? {width: detailsWidth, height: viewportHeight, left: 0, top: 0}
    : undefined
  return (
    <BasePanel
      panelId={'detailPanel' as UIPanelId}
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
