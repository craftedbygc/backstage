import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useCallback, useEffect, useRef, useState} from 'react'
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
import ToolbarIconButton from '@unseenco/backstage/studio/uiComponents/toolbar/ToolbarIconButton'
import DoubleChevronRight from '@unseenco/backstage/studio/uiComponents/icons/DoubleChevronRight'
import {
  forgetAccessKey,
  hasAccessKey,
  toggleVersionsPanel,
  versionsChanged,
  withAccess,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {relativeTime} from '@unseenco/backstage/studio/remoteVersions/relativeTime'
import type {RemoteVersionMeta} from '@unseenco/backstage/studio/remoteVersions/types'

const REFRESH_MS = 30_000

const Container = styled.div<{$docked: boolean}>`
  ${pointerEventsAutoInNormalMode};
  background-color: ${({$docked}) =>
    $docked ? 'transparent' : 'var(--studio-panel-bg, #282b2f)'};
  position: ${({$docked}) => ($docked ? 'relative' : 'absolute')};
  height: ${({$docked}) => ($docked ? '100%' : 'fit-content')};
  z-index: ${panelZIndexes.propsPanel};
  border: ${({$docked}) =>
    $docked ? 'none' : '1px solid var(--studio-border)'};
  border-radius: ${({$docked}) => ($docked ? '0' : 'var(--studio-radius)')};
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
  padding: 0 6px;
  display: flex;
  flex-direction: column;
  gap: var(--studio-row-gap, 3px);
`

const Row = styled.div`
  padding: 8px 8px;
  border-radius: var(--studio-radius);
  background: var(--studio-surface-subtle);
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
  border-radius: var(--studio-radius);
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

const VersionRow: React.FC<{version: RemoteVersionMeta}> = ({version}) => (
  <Row data-testid="VersionsPanel-Row">
    <RowTitle>
      <span title={version.label}>{version.label}</span>
      {version.status === 'merged' ? <MergedBadge>Merged</MergedBadge> : null}
    </RowTitle>
    <Subline>
      {version.author.name} · {relativeTime(version.createdAt)} ·{' '}
      {version.summary.changed}{' '}
      {version.summary.changed === 1 ? 'change' : 'changes'}
    </Subline>
  </Row>
)

const VersionsPanelBody: React.FC<{docked: boolean}> = ({docked}) => {
  const projects = useVal(getStudio().projectsP)
  const projectIds = Object.keys(projects).sort()
  const {lists, refresh, clear} = useVersionLists(projectIds)
  const {dims} = usePanel()

  const style = docked
    ? {width: '100%', height: '100%'}
    : {right: '12px', top: '52px', width: dims.width + 'px'}

  const entries = projectIds.map((id) => [id, lists[id]] as const)
  const everyoneNeedsKey =
    entries.length > 0 && entries.every(([, l]) => l?.type === 'needsKey')

  return (
    <Container $docked={docked} style={style} data-testid="VersionsPanel">
      {docked ? (
        <DockResizeHandle edge="detailsLeft" />
      ) : (
        <PanelResizeHandle which="Left" />
      )}
      <Header>
        <Title>Versions</Title>
        <ToolbarIconButton
          title="Back to details"
          aria-label="Back to details"
          data-testid="VersionsPanel-BackButton"
          onClick={() => toggleVersionsPanel(false)}
        >
          <DoubleChevronRight />
        </ToolbarIconButton>
      </Header>
      <Intro>
        Everyone who can open this site can see, preview, rename and delete
        these.
      </Intro>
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
                <Message>No versions yet. Save one from the toolbar.</Message>
              ) : (
                list.items.map((v) => <VersionRow key={v.id} version={v} />)
              )}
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
