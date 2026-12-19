import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import styled, {css} from 'styled-components'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import {panelZIndexes} from '@unseenco/backstage/studio/panels/BasePanel/common'
import BasePanel, {
  usePanel,
} from '@unseenco/backstage/studio/panels/BasePanel/BasePanel'
import PanelResizeHandle from '@unseenco/backstage/studio/panels/BasePanel/PanelResizeHandle'
import DockResizeHandle from '@unseenco/backstage/studio/UIRoot/DockResizeHandle'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import {
  defaultPosition,
  minDims,
} from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import useHotspot from '@unseenco/backstage/studio/uiComponents/useHotspot'
import ToolbarIconButton from '@unseenco/backstage/studio/uiComponents/toolbar/ToolbarIconButton'
import {Details} from '@unseenco/backstage/studio/uiComponents/icons'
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
  cleanVersionLabel,
  currentProjectState,
  deleteVersion,
  downloadVersionJson,
  forgetAccessKey,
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
import type {
  RemoteVersionMeta,
  VersionStatus,
} from '@unseenco/backstage/studio/remoteVersions/types'

const REFRESH_MS = 30_000

const Container = styled.div<{$docked: boolean; $visible: boolean}>`
  ${pointerEventsAutoInNormalMode};
  /* Hidden from the toolbar: the right-edge hotspot shows it while the
     pointer is there, as for the details panel. */
  display: ${({$visible}) => ($visible ? 'flex' : 'none')} !important;
  background-color: ${({$docked}) =>
    $docked ? 'transparent' : 'var(--studio-panel-bg, #282b2f)'};
  position: ${({$docked}) => ($docked ? 'relative' : 'absolute')};
  height: ${({$docked}) => ($docked ? '100%' : 'fit-content')};
  z-index: ${panelZIndexes.propsPanel};
  border: ${({$docked}) =>
    $docked ? 'none' : '1px solid var(--studio-border)'};
  border-radius: ${({$docked}) =>
    $docked ? '0' : 'var(--studio-legacy-radius)'};
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  font-family: var(--studio-font-ui);
  font-size: 12px;
  color: var(--studio-text-value);
  ${({$docked}) =>
    !$docked &&
    css`
      max-height: calc(100vh - 100px);
    `};
`

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px 4px 12px;
  flex-shrink: 0;
`

const Title = styled.h2`
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--studio-text-root);
`

const Intro = styled.p`
  margin: 0;
  padding: 0 12px 8px;
  line-height: 1.45;
  color: var(--studio-text-label);
  flex-shrink: 0;
`

const List = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  /* Scrolls without a scrollbar, like the details panel. */
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
  padding: 0 6px;
  display: flex;
  flex-direction: column;
  gap: var(--studio-legacy-row-gap, 3px);
`

const Row = styled.div<{$previewing?: boolean}>`
  padding: 8px 8px;
  border-radius: var(--studio-legacy-radius);
  background: var(--studio-surface-subtle);
  box-shadow: ${({$previewing}) =>
    $previewing ? 'inset 2px 0 0 var(--studio-legacy-accent)' : 'none'};
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
`

const RowTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-weight: 600;
  color: var(--studio-text-root);

  & > span:first-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const MergedBadge = styled.span`
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 8px;
  font-size: 10px;
  font-weight: 500;
  color: var(--studio-success);
  background: var(--studio-surface);
`

const Subline = styled.div`
  color: var(--studio-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`

const ProjectName = styled.div`
  padding: 6px 8px 2px;
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--studio-text-muted);
`

const Message = styled.div`
  padding: 10px 8px;
  line-height: 1.45;
  color: var(--studio-text-label);
`

const TextButton = styled.button`
  margin-top: 8px;
  display: block;
  padding: 5px 10px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid var(--studio-border-hover);
  background: var(--studio-surface);
  color: var(--studio-text-focus);
  font: inherit;
  cursor: pointer;

  &:hover {
    background: var(--studio-surface-hover);
  }
`

const LinkButton = styled.button`
  padding: 0;
  border: none;
  background: none;
  color: var(--studio-text-value);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
`

const Footer = styled.div`
  flex-shrink: 0;
  padding: 8px 12px 10px;
  border-top: 1px solid var(--studio-border);
  color: var(--studio-text-muted);

  & strong {
    font-weight: 600;
    color: var(--studio-text-label);
  }
`

const RowHead = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
`

const RowText = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
`

const RowActions = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 2px;
`

const RowActionButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  min-width: 24px;
  padding: 0 4px;
  border: none;
  border-radius: var(--studio-radius-sm);
  background: transparent;
  color: var(--studio-text-label);
  font: inherit;
  font-size: 11px;
  cursor: pointer;

  &:hover {
    background: var(--studio-surface-hover);
    color: var(--studio-text-focus);
  }

  &[aria-pressed='true'] {
    background: var(--studio-legacy-accent);
    color: var(--studio-text-root);
  }

  &:disabled {
    opacity: 0.5;
    cursor: progress;
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: 1px;
  }
`

const Card = styled.form<{$danger?: boolean}>`
  padding: 8px;
  border-radius: var(--studio-legacy-radius);
  background: ${({$danger}) =>
    $danger ? 'var(--studio-conflict-tint)' : 'var(--studio-surface-subtle)'};
  border: 1px solid
    ${({$danger}) =>
      $danger ? 'var(--studio-conflict)' : 'var(--studio-border-hover)'};
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
`

const CardTitle = styled.div`
  line-height: 1.45;
  color: var(--studio-text-root);

  & strong {
    font-weight: 600;
    word-break: break-word;
  }
`

const CardInput = styled.input`
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid var(--studio-border-hover);
  background: var(--studio-input-bg);
  color: var(--studio-text-focus);
  font-family: inherit;
  font-size: 12px;
  outline: none;

  &:focus {
    border-color: var(--studio-legacy-accent);
  }
`

const CardActions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 6px;
`

const CardButton = styled.button<{$variant?: 'primary' | 'danger'}>`
  padding: 5px 10px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid
    ${({$variant}) => ($variant ? 'transparent' : 'var(--studio-border-hover)')};
  background: ${({$variant}) =>
    $variant === 'danger'
      ? 'var(--studio-legacy-danger)'
      : $variant === 'primary'
      ? 'var(--studio-legacy-accent)'
      : 'var(--studio-surface)'};
  color: var(--studio-text-focus);
  font: inherit;
  font-weight: 500;
  cursor: pointer;

  &:hover:not(:disabled) {
    filter: brightness(1.12);
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: 2px;
  }
`

const UndoBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 3px;
  padding: 6px 8px;
  border-radius: var(--studio-legacy-radius);
  background: var(--studio-surface);
  color: var(--studio-text-root);

  & > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const Tabs = styled.div`
  display: flex;
  gap: 4px;
  padding: 0 12px 8px;
  flex-shrink: 0;
`

const Tab = styled.button<{$active: boolean}>`
  padding: 4px 8px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid
    ${({$active}) => ($active ? 'var(--studio-border-hover)' : 'transparent')};
  background: ${({$active}) =>
    $active ? 'var(--studio-surface-hover)' : 'transparent'};
  color: ${({$active}) =>
    $active ? 'var(--studio-text-focus)' : 'var(--studio-text-label)'};
  font: inherit;
  cursor: pointer;

  &:hover {
    color: var(--studio-text-focus);
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: 1px;
  }
`

const Mono = styled.span`
  font-family: var(--studio-font-mono, ui-monospace, monospace);
`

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
    <Card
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
      <CardTitle>Rename version</CardTitle>
      <CardInput
        ref={inputRef}
        aria-label="Version name"
        value={label}
        maxLength={MAX_LABEL_LENGTH}
        onChange={(e) => setLabel(e.target.value)}
      />
      <CardActions>
        <CardButton type="button" onClick={onDone}>
          Cancel
        </CardButton>
        <CardButton
          type="submit"
          $variant="primary"
          disabled={!clean || saving}
        >
          Save
        </CardButton>
      </CardActions>
    </Card>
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
    <Card
      $danger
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
      <CardTitle>
        Delete <strong>{version.label}</strong> for everyone on this site?
      </CardTitle>
      <CardActions>
        <CardButton type="button" onClick={onCancel}>
          Cancel
        </CardButton>
        <CardButton
          ref={deleteRef}
          type="submit"
          $variant="danger"
          disabled={deleting}
        >
          Delete
        </CardButton>
      </CardActions>
    </Card>
  )
}

const BasedOnLine: React.FC<{
  version: RemoteVersionMeta
  localRevisions: string[]
}> = ({version, localRevisions}) => {
  const based = basedOn(version.baseRevision, localRevisions)
  if (based.kind === 'unknown') return null
  return (
    <Subline data-testid="VersionsPanel-BasedOn">
      Based on <Mono>{shortRevision(based.revision)}</Mono> ·{' '}
      {based.kind === 'same' ? (
        'same as local'
      ) : based.kind === 'behind' ? (
        `${based.revisionsBehind} ${
          based.revisionsBehind === 1 ? 'rev' : 'revs'
        } behind local`
      ) : (
        <span style={{color: 'var(--studio-version-mine)'}}>older build</span>
      )}
    </Subline>
  )
}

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
    <Subline data-testid="VersionsPanel-Changes">
      Changes ·{' '}
      {summary === undefined ? (
        'comparing…'
      ) : summary === 'error' ? (
        "couldn't compare"
      ) : summary.changed === 0 ? (
        'nothing new'
      ) : summary.conflicts === 0 ? (
        <span style={{color: 'var(--studio-success)'}}>
          {summary.changed} {summary.changed === 1 ? 'prop' : 'props'} · merges
          cleanly
        </span>
      ) : (
        <>
          {summary.changed} {summary.changed === 1 ? 'prop' : 'props'} ·{' '}
          <span style={{color: 'var(--studio-conflict)'}}>
            {summary.conflicts}{' '}
            {summary.conflicts === 1 ? 'conflict' : 'conflicts'}
          </span>
        </>
      )}
    </Subline>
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

  const dismissed = version.status === 'dismissed'
  const setStatus = (status: VersionStatus) =>
    void setVersionStatus(version.projectId, version.id, status)

  return (
    <Row data-testid="VersionsPanel-Row" $previewing={previewing}>
      <RowHead>
        <RowText>
          <RowTitle>
            <span title={version.label}>{version.label}</span>
            {version.status === 'merged' ? (
              <MergedBadge>Merged</MergedBadge>
            ) : null}
            {devMode && dismissed ? <MergedBadge>Dismissed</MergedBadge> : null}
          </RowTitle>
          <Subline>
            {version.author.name} · {relativeTime(version.createdAt)} ·{' '}
            {version.summary.changed}{' '}
            {version.summary.changed === 1 ? 'change' : 'changes'}
          </Subline>
          {devMode ? (
            <>
              <BasedOnLine version={version} localRevisions={localRevisions} />
              {version.status === 'merged' ? null : (
                <ChangesLine version={version} />
              )}
            </>
          ) : null}
        </RowText>
        <RowActions>
          <Tooltip content={previewing ? 'Exit preview' : 'Preview'}>
            <RowActionButton
              type="button"
              aria-label="Preview"
              aria-pressed={previewing}
              disabled={loading}
              data-testid="VersionsPanel-Preview"
              onClick={() =>
                void togglePreview(version.projectId, version.id, version)
              }
            >
              <Eye />
            </RowActionButton>
          </Tooltip>
          <Tooltip content="Rename">
            <RowActionButton
              type="button"
              aria-label="Rename"
              onClick={() => setMode('renaming')}
            >
              <Pencil />
            </RowActionButton>
          </Tooltip>
          <Tooltip content="Delete">
            <RowActionButton
              type="button"
              aria-label="Delete"
              onClick={() => setMode('deleting')}
            >
              <Trash />
            </RowActionButton>
          </Tooltip>
        </RowActions>
      </RowHead>
      {devMode ? (
        <RowActions style={{justifyContent: 'flex-end'}}>
          <Tooltip content="Download JSON">
            <RowActionButton
              type="button"
              aria-label="Download JSON"
              onClick={() =>
                void downloadVersionJson(version.projectId, version.id)
              }
            >
              <Download />
              &nbsp;JSON
            </RowActionButton>
          </Tooltip>
          {version.status === 'merged' ? null : dismissed ? (
            <RowActionButton type="button" onClick={() => setStatus('open')}>
              Reopen
            </RowActionButton>
          ) : (
            <RowActionButton
              type="button"
              onClick={() => setStatus('dismissed')}
            >
              Dismiss
            </RowActionButton>
          )}
          {version.status === 'merged' ? null : (
            <CardButton
              type="button"
              $variant="primary"
              disabled={!!merging}
              data-testid="VersionsPanel-Merge"
              onClick={() =>
                void openMerge(version.projectId, version.id, version)
              }
            >
              Merge…
            </CardButton>
          )}
        </RowActions>
      ) : null}
    </Row>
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
    <UndoBar role="status" data-testid="VersionsPanel-UndoBar">
      <span>Deleted {version.label}</span>
      <CardButton
        type="button"
        $variant="primary"
        onClick={async () => {
          onClose()
          await restoreVersion(version.projectId, version.id)
        }}
      >
        Undo
      </CardButton>
    </UndoBar>
  )
}

const EMPTY_TAB_MESSAGE: Record<VersionStatus, string> = {
  open: 'No open versions.',
  merged: 'Nothing merged yet.',
  dismissed: 'Nothing dismissed.',
}

const VersionsPanelBody: React.FC<{docked: boolean}> = ({docked}) => {
  const pinned = useVal(getStudio().atomP.ahistoric.pinDetails) !== false
  const hotspotActive = useHotspot('right', {disabled: docked})
  const [hovered, setHovered] = useState(false)
  const visible = docked ? pinned : pinned || hotspotActive || hovered
  const projects = useVal(getStudio().projectsP)
  const projectIds = Object.keys(projects).sort()
  const {lists, refresh, clear} = useVersionLists(projectIds)
  const {dims} = usePanel()
  const devMode = useVal(remoteVersionsConfig.pointer)?.mode === 'dev'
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
  for (const l of Object.values(lists)) {
    if (l?.type === 'ready') for (const v of l.items) counts[v.status]++
  }

  const style = docked
    ? {width: '100%', height: '100%'}
    : {right: '12px', top: '52px', width: dims.width + 'px'}

  const entries = projectIds.map((id) => [id, lists[id]] as const)
  const everyoneNeedsKey =
    entries.length > 0 && entries.every(([, l]) => l?.type === 'needsKey')

  return (
    <Container
      $docked={docked}
      $visible={visible}
      style={style}
      data-testid="VersionsPanel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {docked ? (
        <DockResizeHandle edge="detailsLeft" />
      ) : (
        <PanelResizeHandle which="Left" />
      )}
      <Header>
        <Title>Versions</Title>
        <ToolbarIconButton
          title="Show details"
          aria-label="Show details"
          data-testid="VersionsPanel-BackButton"
          onClick={() => toggleVersionsPanel(false)}
        >
          <Details />
        </ToolbarIconButton>
      </Header>
      <Intro>
        Everyone who can open this site can see, preview, rename and delete
        these.
      </Intro>
      {devMode ? (
        <Tabs role="tablist" aria-label="Version status">
          {(
            [
              ['open', 'Open'],
              ['merged', 'Merged'],
              ['dismissed', 'Dismissed'],
            ] as const
          ).map(([status, name]) => (
            <Tab
              key={status}
              type="button"
              role="tab"
              aria-selected={tab === status}
              $active={tab === status}
              onClick={() => setTab(status)}
            >
              {name} · {counts[status]}
            </Tab>
          ))}
        </Tabs>
      ) : null}
      <List>
        {everyoneNeedsKey ? (
          <Message>
            Seeing versions needs this site's access key.
            <TextButton type="button" onClick={() => void refresh(true)}>
              Enter access key
            </TextButton>
          </Message>
        ) : (
          entries.map(([id, list]) => (
            <div key={id}>
              {entries.length > 1 ? <ProjectName>{id}</ProjectName> : null}
              {undo?.projectId === id ? (
                <UndoNotice key={undo.id} version={undo} onClose={closeUndo} />
              ) : null}
              {!list || list.type === 'loading' ? (
                <Message>Loading versions…</Message>
              ) : list.type === 'error' ? (
                <Message role="alert">
                  {list.message}
                  <TextButton type="button" onClick={() => void refresh(true)}>
                    Retry
                  </TextButton>
                </Message>
              ) : list.type === 'needsKey' ? (
                <Message>
                  Seeing versions needs this site's access key.
                  <TextButton type="button" onClick={() => void refresh(true)}>
                    Enter access key
                  </TextButton>
                </Message>
              ) : list.items.length === 0 ? (
                <Message>
                  {devMode
                    ? 'No versions yet. Versions saved on the remote site show up here.'
                    : 'No versions yet. Save one from the toolbar.'}
                </Message>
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
                <Message>{EMPTY_TAB_MESSAGE[tab]}</Message>
              ) : null}
            </div>
          ))
        )}
      </List>
      <Footer>
        Project <strong>{projectIds.join(', ')}</strong> (set in code) ·
        refreshes while open ·{' '}
        <LinkButton
          type="button"
          onClick={() => {
            forgetAccessKey()
            clear()
          }}
        >
          Forget key
        </LinkButton>
      </Footer>
    </Container>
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
    >
      <VersionsPanelBody docked={isDocked} />
    </BasePanel>
  )
}

export default VersionsPanel
