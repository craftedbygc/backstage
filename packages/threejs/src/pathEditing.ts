import {pathTools} from '@unseenco/backstage/studio'
import type {PathInView, ToolConfig} from '@unseenco/backstage/studio'
import type {Object3D} from 'three'
import {setupCameraDrag} from './cameraDrag'
import type {CameraDragMode} from './cameraDrag'
import {findPathOfCamera, startCameraEdit} from './cameraEdit'
import {
  addPointIcon,
  aimViewIcon,
  extendPathIcon,
  moveViewIcon,
  removePointIcon,
  smoothPointIcon,
} from './icons'
import {setupPathHandles} from './pathHandles'
import type {PathHandlesConfig} from './pathHandles'
import type {StudioLike} from './persistence'

export type PathEditingConfig = Omit<PathHandlesConfig, 'tools'> & {
  studio: StudioLike
  onToolbarUpdateNeeded: () => void
}

export type PathEditing = {
  /** The tools for the path that is being worked on, if there is one. */
  getToolbar: () => ToolConfig[]
  refresh: () => void
  update: () => void
  isGizmoActive: () => boolean
  getHelperObjects: () => Object3D[]
  dispose: () => void
}

const NOTHING: PathEditing = {
  getToolbar: () => [],
  refresh() {},
  update() {},
  isGizmoActive: () => false,
  getHelperObjects: () => [],
  dispose() {},
}

/** Editing the paths of `types.path()` in the viewport. Lite has none. */
export function setupPathEditing(config: PathEditingConfig): PathEditing {
  if (!pathTools) return NOTHING
  const tools = pathTools
  const {maths} = tools
  const {studio, canvas, element, getSceneCamera, isOrbitMode} = config
  const {onToolbarUpdateNeeded} = config
  const handles = setupPathHandles({...config, tools})
  let views: PathInView[] = []

  /** Whether the camera is on a path that is shown, which dragging its view bends. */
  const isCameraOnPath = () => !!findPathOfCamera(views, getSceneCamera())
  let dragMode: CameraDragMode = 'off'
  const cameraDrag = setupCameraDrag({
    element,
    picture: canvas,
    getScene: config.getActiveScene,
    getCamera: getSceneCamera,
    getMode: () => (isOrbitMode() || !isCameraOnPath() ? 'off' : dragMode),
    startEdit: (camera) => startCameraEdit(camera, studio),
  })

  /** What the toolbar depends on. The playhead changes the paths all the time. */
  const toolbarKey = () => {
    const view = views[0]
    const point = selectedPoint(view)
    return JSON.stringify([
      view?.id,
      view?.time === undefined,
      isCameraOnPath(),
      point?.id,
      !!point?.in,
      view && view.path.points.length > 2,
      view?.path.closed,
    ])
  }
  let lastToolbarKey = ''

  const unsubscribe = tools.onPathsInView((next) => {
    views = next
    handles.setViews(next)
    const key = toolbarKey()
    if (key === lastToolbarKey) return
    lastToolbarKey = key
    onToolbarUpdateNeeded()
  })

  const toggleDrag = (mode: CameraDragMode) => {
    dragMode = dragMode === mode ? 'off' : mode
    onToolbarUpdateNeeded()
  }

  /** Buttons get the path as it is when they are clicked. */
  const change = (
    edit: (view: PathInView) => PathInView['path'] | undefined,
  ) => {
    const view = views[0]
    const path = view && edit(view)
    if (path) tools.change(view, path)
  }
  const add = (
    edit: (view: PathInView) => {path: PathInView['path']; id: string},
  ) =>
    change((view) => {
      const added = edit(view)
      tools.select(view, {type: 'point', id: added.id})
      return added.path
    })

  const orbitTools = (): ToolConfig[] => {
    const view = views[0]
    if (!view) return []
    const point = selectedPoint(view)
    const items: ToolConfig[] = []
    if (view.time !== undefined) {
      items.push({
        type: 'Icon',
        svgSource: addPointIcon,
        title: 'Add a path point at the playhead',
        onClick: () =>
          add(({path, time = 0}) => maths.addPointAtTime(path, time)),
      })
    }
    if (!view.path.closed) {
      const isFirst = point && view.path.points[0].id === point.id
      items.push({
        type: 'Icon',
        svgSource: extendPathIcon,
        title: isFirst
          ? 'Add a point before the start of the path'
          : 'Add a point after the end of the path',
        onClick: () =>
          add(({path}) => maths.extendPath(path, isFirst ? 'start' : 'end')),
      })
    }
    if (point?.in) {
      items.push({
        type: 'Icon',
        svgSource: smoothPointIcon,
        title: 'Smooth this point automatically',
        onClick: () => change(({path}) => maths.smoothPoint(path, point.id)),
      })
    }
    if (point && view.path.points.length > 2) {
      items.push({
        type: 'Icon',
        svgSource: removePointIcon,
        title: 'Delete this point (Delete)',
        onClick: () => change(({path}) => maths.removePoint(path, point.id)),
      })
    }
    return items
  }

  const sceneTools = (): ToolConfig[] =>
    isCameraOnPath()
      ? [
          {
            type: 'Icon',
            svgSource: moveViewIcon,
            title:
              'Drag the view to move the camera, and bend its path (scroll to go nearer)',
            selected: dragMode === 'move',
            onClick: () => toggleDrag('move'),
          },
          {
            type: 'Icon',
            svgSource: aimViewIcon,
            title: 'Drag the view to turn the camera, with a look key',
            selected: dragMode === 'aim',
            onClick: () => toggleDrag('aim'),
          },
        ]
      : []

  return {
    getToolbar: () => (isOrbitMode() ? orbitTools() : sceneTools()),
    refresh: () => {
      handles.refresh()
      lastToolbarKey = toolbarKey()
    },
    update: handles.update,
    isGizmoActive: handles.isGizmoActive,
    getHelperObjects: handles.getHelperObjects,
    dispose() {
      unsubscribe()
      handles.dispose()
      cameraDrag.dispose()
    },
  }
}

const selectedPoint = (view: PathInView | undefined) =>
  view?.selected?.type === 'point'
    ? view.path.points.find((p) => p.id === view.selected!.id)
    : undefined
