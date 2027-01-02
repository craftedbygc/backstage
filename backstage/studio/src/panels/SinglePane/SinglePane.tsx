import React, {useMemo, useRef, useState} from 'react'
import {usePrism, useVal} from '@unseenco/backstage/react'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import baseStyles from '@unseenco/backstage/studio/panels/BasePanel/BasePanel.module.css'
import {
  floatingPaneGutter,
  paneViewportSize,
} from '@unseenco/backstage/studio/panels/BasePanel/common'
import {
  PaneGrip,
  dragZoneClassName,
  isInteractiveTarget,
} from '@unseenco/backstage/studio/panels/BasePanel/PanelDragZone'
import {
  floatingPaneBaseZIndex,
  useFloatingPaneLayer,
} from '@unseenco/backstage/studio/panels/BasePanel/paneStack'
import {DetailFilterField} from '@unseenco/backstage/studio/panels/DetailPanel/detailFilter'
import detailStyles from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel.module.css'
import rowStyles from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail/detailRows.module.css'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {
  Menu,
  MenuItem,
  MenuSeparator,
} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import type {StudioAhistoricState} from '@unseenco/backstage/studio/store/types/ahistoric'
import {getStudioRect} from '@unseenco/backstage/studio/styles/studioScale'
import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'
import {
  ArrowClockwise,
  ChevronDown,
  Close,
  Ellipsis,
} from '@unseenco/backstage/studio/uiComponents/icons'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {usePresenceListenersOnRootElement} from '@unseenco/backstage/studio/uiComponents/usePresence'
import {exportProject} from '@unseenco/backstage/studio/utils/exportProject'
import {usePaneDragActive} from '@unseenco/backstage/studio/utils/paneDragActive'
import {
  getPaneAnchor,
  isDetailsOnly,
} from '@unseenco/backstage/studio/utils/studioLayout'
import {placeOfAnchor, placeOfDrag, placeToStyle} from './anchorPane'
import {setAllFoldersOpen} from './folderState'
import {readListedObjects, readListedProjects} from './listedObjects'
import ObjectFolders from './ObjectFolders'
import {canResetAll, resetAll} from './resetAll'
import styles from './SinglePane.module.css'

const singlePaneId = 'singlePane' as UIPanelId

const minWidth = 260
const maxWidth = 640

/** Visitors get a filter once there are more objects than this. */
const maxObjectsWithoutFilter = 5

type PaneState = NonNullable<StudioAhistoricState['singlePane']>

const change = (changes: PaneState) =>
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setSinglePane(changes)
  })

/** The space at the window's top, clear of the toolbar if there is one. */
const topOf = () =>
  isDetailsOnly()
    ? floatingPaneGutter
    : 2 * floatingPaneGutter + studioTokenDefaults.toolbarHeight

/** A drag that shows its changes to the pane, and saves them at its end. */
function usePaneStateDrag(
  node: HTMLElement | null,
  cursor: 'grabbing' | 'ew-resize',
  /** Gives the changes for how far it's dragged, or false not to start. */
  start: (event: MouseEvent) => false | ((dx: number, dy: number) => PaneState),
) {
  const startRef = useRef(start)
  startRef.current = start
  const opts = useMemo((): Parameters<typeof useDrag>[1] => {
    return {
      debugName: 'SinglePane',
      onDragStart(event) {
        const changesOf = startRef.current(event)
        if (!changesOf) return false
        let transaction: CommitOrDiscard | undefined
        return {
          onDrag(dx, dy) {
            transaction?.discard()
            transaction = getStudio().tempTransaction(({stateEditors}) => {
              stateEditors.studio.ahistoric.setSinglePane(changesOf(dx, dy))
            })
          },
          onDragEnd(dragHappened) {
            if (dragHappened) transaction?.commit()
            else transaction?.discard()
          },
        }
      },
    }
  }, [])
  const [isDragging] = useDrag(node, opts)
  usePaneDragActive(isDragging)
  useCssCursorLock(isDragging, 'dragging', cursor)
  return isDragging
}

const PaneMenu: React.FC<{wasMoved: boolean}> = ({wasMoved}) => {
  const projects = usePrism(readListedProjects, [])
  return (
    <Menu
      align="end"
      tooltip="Pane options"
      trigger={
        <IconButton label="Pane options" size="sm">
          <Ellipsis />
        </IconButton>
      }
    >
      <MenuItem onClick={() => setAllFoldersOpen(true)}>
        Open all folders
      </MenuItem>
      <MenuItem onClick={() => setAllFoldersOpen(false)}>
        Close all folders
      </MenuItem>
      {wasMoved && (
        <MenuItem onClick={() => change({place: undefined})}>
          Move back to where it was
        </MenuItem>
      )}
      <MenuSeparator />
      {projects.map(({project}) => (
        <MenuItem
          key={project.address.projectId}
          onClick={() => void exportProject(project)}
        >
          Export {project.address.projectId} to JSON
        </MenuItem>
      ))}
    </Menu>
  )
}

/**
 * The pane of `layout: 'single-pane'` and `'details-only'`: every object as a
 * folder with its props in it. It's as tall as its content, and floats where
 * it's anchored or was dragged to.
 */
const SinglePane: React.FC = () => {
  const forVisitors = isDetailsOnly()
  const {ahistoric} = getStudio().atomP
  const isPinned = useVal(ahistoric.pinDetails) !== false
  const {
    place: draggedTo,
    width = studioTokenDefaults.detailsWidth,
    collapsed: isCollapsed = false,
  } = useVal(ahistoric.singlePane) ?? {}
  const place = draggedTo ?? placeOfAnchor(getPaneAnchor(), topOf())

  const title = usePrism(() => {
    const projects = readListedProjects()
    return projects.length === 1
      ? projects[0].project.address.projectId
      : 'Props'
  }, [])
  const hasFilter = usePrism(
    () => !forVisitors || readListedObjects().length > maxObjectsWithoutFilter,
    [forVisitors],
  )
  const canReset = usePrism(() => forVisitors && canResetAll(), [forVisitors])

  const [pane, setPane] = useState<HTMLElement | null>(null)
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const [handle, setHandle] = useState<HTMLElement | null>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  usePresenceListenersOnRootElement(pane)
  const layer = useFloatingPaneLayer(
    floatingPaneBaseZIndex.propsPanel,
    true,
    singlePaneId,
  )

  const isDragging = usePaneStateDrag(bar, 'grabbing', (event) => {
    if (isInteractiveTarget(event) || !pane) return false
    const rect = getStudioRect(pane)
    const viewport = viewportRef.current
    const hiddenHeight = viewport
      ? viewport.scrollHeight - viewport.clientHeight
      : 0
    const size = {width: rect.width, height: rect.height + hiddenHeight}
    return (dx, dy) => ({
      place: placeOfDrag(
        {left: rect.left + dx, top: rect.top + dy},
        size,
        paneViewportSize(),
        rect.top,
      ),
    })
  })
  usePaneStateDrag(handle, 'ew-resize', () => (dx) => ({
    width: Math.min(
      Math.max(width + (place.x.from === 'left' ? dx : -dx), minWidth),
      maxWidth,
    ),
  }))

  if (!isPinned && !forVisitors) return null

  const collapseLabel = isCollapsed ? 'Expand' : 'Collapse'

  return (
    <aside
      ref={setPane}
      className={cx(detailStyles.panel, styles.pane)}
      aria-label={title}
      data-testid="SinglePane"
      data-tour="details"
      data-pane-card=""
      data-for-visitors={forVisitors ? '' : undefined}
      style={{...placeToStyle(place, width, topOf()), zIndex: layer.zIndex}}
      onPointerDownCapture={layer.onPointerDownCapture}
    >
      <div
        ref={setHandle}
        className={cx(
          baseStyles.resize,
          place.x.from === 'left' ? baseStyles.right : baseStyles.left,
          styles.handle,
        )}
        data-testid="SinglePane-Resize"
      />
      <div
        ref={setBar}
        className={cx(styles.bar, dragZoneClassName)}
        data-collapsed={isCollapsed ? '' : undefined}
        data-dragging={isDragging || undefined}
        data-testid="SinglePane-Bar"
      >
        <PaneGrip />
        <b>{title}</b>
        {canReset && (
          <Tooltip content="Reset">
            <IconButton label="Reset" size="sm" onClick={resetAll}>
              <ArrowClockwise />
            </IconButton>
          </Tooltip>
        )}
        {!forVisitors && <PaneMenu wasMoved={draggedTo !== undefined} />}
        <Tooltip content={collapseLabel}>
          <IconButton
            className={styles.collapse}
            label={collapseLabel}
            size="sm"
            aria-expanded={!isCollapsed}
            onClick={() => change({collapsed: !isCollapsed})}
          >
            <ChevronDown />
          </IconButton>
        </Tooltip>
        {!forVisitors && (
          <Tooltip content="Close">
            <IconButton
              label="Close"
              size="sm"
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
      {!isCollapsed && (
        <ScrollArea
          grow
          viewportRef={viewportRef}
          viewportClassName={cx(detailStyles.body, styles.body)}
        >
          {hasFilter && (
            <div className={rowStyles.filter}>
              <DetailFilterField />
            </div>
          )}
          <ObjectFolders />
        </ScrollArea>
      )}
    </aside>
  )
}

export default SinglePane
