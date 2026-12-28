import {Object3D, Plane, Raycaster, Vector2, Vector3} from 'three'
import type {Camera, Scene} from 'three'
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import type {PathEdit, PathInView, PathTools} from '@unseenco/backstage/studio'
import {excludeFromMaterialOverride, markDevtoolsObject} from './debugObjects'
import {PathOverlay, isPathOfScene, pathToWorld, pickPath} from './pathOverlay'
import type {PathHit} from './pathOverlay'
import {isTypingEvent} from './viewportShortcuts'

type PathValue = PathInView['path']
type Vec3 = [number, number, number]

export type PathHandlesConfig = {
  tools: PathTools
  canvas: HTMLCanvasElement
  /** Element that gets the pointer events. */
  element: HTMLElement
  getActiveScene: () => Scene
  getCamera: () => Camera
  getSceneCamera: () => Camera
  isOrbitMode: () => boolean
  setOrbitControlsEnabled: (enabled: boolean) => void
}

export type PathHandles = {
  setViews: (views: PathInView[]) => void
  refresh: () => void
  /** Call it on every frame. */
  update: () => void
  isGizmoActive: () => boolean
  getHelperObjects: () => Object3D[]
  dispose: () => void
}

/** Where the pointer has to go before a press becomes a drag. */
const DRAG_THRESHOLD_PX = 3

/** Where a path is when one of its handles is moved to a place, in its own space. */
function moveOnPath(
  maths: PathTools['maths'],
  path: PathValue,
  handle: PathHit['handle'],
  to: Vec3,
  alone: boolean,
): PathValue {
  switch (handle.type) {
    case 'point':
      return maths.movePoint(path, handle.id, to)
    case 'look':
      return maths.updateLookKey(path, handle.id, {
        to: {
          type: 'point',
          pos: to.map((v) => Math.round(v * 1e4) / 1e4) as Vec3,
        },
      })
    case 'line':
      return maths.bendPath(path, handle, to)
    case 'handle': {
      const {pos} = path.points.find((p) => p.id === handle.id)!
      return maths.moveHandle(
        path,
        handle.id,
        handle.side,
        [to[0] - pos[0], to[1] - pos[1], to[2] - pos[2]],
        alone,
      )
    }
  }
}

/**
 * Editing paths in orbit mode. Drag a point, a handle, a place to look at or the
 * line itself, over the plane that faces the camera. A gizmo on the selected
 * one moves it along an axis.
 */
export function setupPathHandles(config: PathHandlesConfig): PathHandles {
  const {tools, canvas, element, getCamera, isOrbitMode} = config
  const {maths} = tools
  const overlay = new PathOverlay(maths)
  const raycaster = new Raycaster()
  let allViews: PathInView[] = []
  let views: PathInView[] = []
  let drag: {end: (commit: boolean) => void; pointerId: number} | undefined
  let isPointerOver = false

  // --- The gizmo ---------------------------------------------------------

  const gizmo = new TransformControls(getCamera(), element)
  gizmo.setSize(0.7)
  const gizmoHelper: Object3D =
    typeof (gizmo as {getHelper?: unknown}).getHelper === 'function'
      ? gizmo.getHelper()
      : (gizmo as unknown as Object3D)
  markDevtoolsObject(gizmoHelper)
  excludeFromMaterialOverride(gizmoHelper)
  const proxy = markDevtoolsObject(new Object3D())
  let gizmoEdit:
    {edit: PathEdit; view: PathInView; hasChanged: boolean} | undefined

  const selectedHandle = () => {
    for (const view of views) {
      const {selected} = view
      const handle =
        selected &&
        overlay.handles
          .get(view.id)
          ?.find((h) => h.type === selected.type && h.id === selected.id)
      if (handle) return {view, handle}
    }
    return undefined
  }

  const syncGizmo = () => {
    if (gizmoEdit) return
    const selected = isOrbitMode() ? selectedHandle() : undefined
    gizmo.camera = getCamera()
    gizmo.enabled = !!selected
    if (selected) {
      proxy.position.copy(selected.handle.at)
      if (gizmo.object !== proxy) gizmo.attach(proxy)
    } else if (gizmo.object) {
      gizmo.detach()
    }
  }

  const onGizmoDown = () => {
    const selected = selectedHandle()
    if (!selected) return
    config.setOrbitControlsEnabled(false)
    gizmoEdit = {
      edit: tools.edit(selected.view),
      view: selected.view,
      hasChanged: false,
    }
  }
  const onGizmoChange = () => {
    if (!gizmoEdit) return
    const {view, edit} = gizmoEdit
    const {selected} = view
    if (!selected) return
    const to = proxy.position
      .clone()
      .applyMatrix4(pathToWorld(view).invert())
      .toArray() as Vec3
    gizmoEdit.hasChanged = true
    edit.set(
      moveOnPath(
        maths,
        view.path,
        {...selected, at: proxy.position},
        to,
        false,
      ),
    )
  }
  const onGizmoUp = () => {
    config.setOrbitControlsEnabled(true)
    gizmoEdit?.edit.end(gizmoEdit.hasChanged)
    gizmoEdit = undefined
  }
  gizmo.addEventListener('mouseDown', onGizmoDown)
  gizmo.addEventListener('objectChange', onGizmoChange)
  gizmo.addEventListener('mouseUp', onGizmoUp)

  // --- Drawing -----------------------------------------------------------

  const redraw = () => {
    const scene = config.getActiveScene()
    views = isOrbitMode()
      ? allViews.filter((v) => isPathOfScene(v, scene, config.getSceneCamera()))
      : []
    if (views.length === 0) {
      overlay.draw([])
      overlay.group.removeFromParent()
      gizmoHelper.removeFromParent()
      proxy.removeFromParent()
    } else {
      if (overlay.group.parent !== scene) {
        scene.add(overlay.group, proxy, gizmoHelper)
      }
      overlay.draw(views)
    }
    syncGizmo()
  }

  // --- The pointer -------------------------------------------------------

  const placeOf = (event: PointerEvent | MouseEvent) => {
    const rect = canvas.getBoundingClientRect()
    return {x: event.clientX - rect.left, y: event.clientY - rect.top, rect}
  }

  const pick = (event: PointerEvent | MouseEvent) => {
    if (views.length === 0 || !isOrbitMode()) return undefined
    const {x, y, rect} = placeOf(event)
    if (rect.width <= 0 || rect.height <= 0) return undefined
    const camera = getCamera()
    camera.updateMatrixWorld()
    const hit = pickPath(overlay, camera, rect, x, y)
    // The arrows of the gizmo are on top of the line
    return hit?.handle.type === 'line' && gizmo.axis ? undefined : hit
  }

  const rayAt = (event: PointerEvent) => {
    const {x, y, rect} = placeOf(event)
    raycaster.setFromCamera(
      new Vector2((x / rect.width) * 2 - 1, 1 - (y / rect.height) * 2),
      getCamera(),
    )
    return raycaster.ray
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || drag || gizmoEdit) return
    const hit = pick(event)
    const view = hit && views.find((v) => v.id === hit.viewId)
    if (!view) return
    const {handle} = hit
    // Not for the orbit controls, the gizmo or picking
    event.stopImmediatePropagation()
    event.preventDefault()
    if (handle.type === 'point' || handle.type === 'look') {
      tools.select(view, {type: handle.type, id: handle.id})
    }

    const {at} = handle
    const plane = new Plane().setFromNormalAndCoplanarPoint(
      getCamera().getWorldDirection(new Vector3()),
      at,
    )
    // The pointer is rarely right on it
    const grabbed = rayAt(event).intersectPlane(plane, new Vector3()) ?? at
    const offset = at.clone().sub(grabbed)
    const toPath = pathToWorld(view).invert()
    const [startX, startY] = [event.clientX, event.clientY]
    let edit: PathEdit | undefined

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return
      e.stopImmediatePropagation()
      const moved = Math.hypot(e.clientX - startX, e.clientY - startY)
      if (!edit && moved < DRAG_THRESHOLD_PX) return
      const to = rayAt(e).intersectPlane(plane, new Vector3())
      if (!to) return
      edit ??= tools.edit(view)
      edit.set(
        moveOnPath(
          maths,
          view.path,
          handle,
          to.add(offset).applyMatrix4(toPath).toArray() as Vec3,
          e.altKey,
        ),
      )
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return
      e.stopImmediatePropagation()
      drag?.end(e.type === 'pointerup')
    }
    element.setPointerCapture?.(event.pointerId)
    element.addEventListener('pointermove', onMove, true)
    element.addEventListener('pointerup', onUp, true)
    element.addEventListener('pointercancel', onUp, true)
    drag = {
      pointerId: event.pointerId,
      end(commit) {
        element.removeEventListener('pointermove', onMove, true)
        element.removeEventListener('pointerup', onUp, true)
        element.removeEventListener('pointercancel', onUp, true)
        if (element.hasPointerCapture?.(event.pointerId)) {
          element.releasePointerCapture(event.pointerId)
        }
        drag = undefined
        edit?.end(commit)
      },
    }
  }

  const onDoubleClick = (event: MouseEvent) => {
    const hit = pick(event)
    const view = hit && views.find((v) => v.id === hit.viewId)
    if (!view || hit.handle.type !== 'line') return
    event.stopImmediatePropagation()
    const {segment, k} = hit.handle
    const {curve} = maths.getPathSampler(view.path)
    const added = maths.addPointAt(view.path, curve.distanceOf({segment, k}))
    tools.change(view, added.path)
    tools.select(view, {type: 'point', id: added.id})
  }

  let cursorBefore: string | undefined
  const setCursor = (cursor: string | undefined) => {
    if (cursor === undefined) {
      if (cursorBefore !== undefined) element.style.cursor = cursorBefore
      cursorBefore = undefined
    } else {
      cursorBefore ??= element.style.cursor
      element.style.cursor = cursor
    }
  }
  const onHover = (event: PointerEvent) => {
    isPointerOver = true
    if (drag || event.buttons !== 0) return
    setCursor(pick(event) ? 'grab' : undefined)
  }
  const onLeave = () => {
    isPointerOver = false
    setCursor(undefined)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || isTypingEvent(event)) return
    if (event.key === 'Escape' && drag) {
      drag.end(false)
    } else {
      if (!isPointerOver || !isOrbitMode() || drag || gizmoEdit) return
      const selected = selectedHandle()
      if (!selected) return
      const {view, handle} = selected
      if (event.key === 'Escape') {
        tools.deselect()
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        tools.change(
          view,
          handle.type === 'look'
            ? maths.removeLookKey(view.path, handle.id)
            : maths.removePoint(view.path, handle.id),
        )
      } else {
        return
      }
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  element.addEventListener('pointerdown', onPointerDown, true)
  element.addEventListener('dblclick', onDoubleClick, true)
  element.addEventListener('pointermove', onHover)
  element.addEventListener('pointerleave', onLeave)
  window.addEventListener('keydown', onKeyDown, true)

  return {
    setViews(next) {
      allViews = next
      redraw()
    },
    refresh: redraw,
    update() {
      if (views.length === 0) return
      overlay.update(getCamera(), canvas.clientHeight)
    },
    isGizmoActive: () => gizmoEdit !== undefined,
    getHelperObjects: () =>
      views.length > 0 ? [overlay.group, gizmoHelper] : [],
    dispose() {
      drag?.end(false)
      gizmoEdit?.edit.end(false)
      setCursor(undefined)
      element.removeEventListener('pointerdown', onPointerDown, true)
      element.removeEventListener('dblclick', onDoubleClick, true)
      element.removeEventListener('pointermove', onHover)
      element.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('keydown', onKeyDown, true)
      gizmo.removeEventListener('mouseDown', onGizmoDown)
      gizmo.removeEventListener('objectChange', onGizmoChange)
      gizmo.removeEventListener('mouseUp', onGizmoUp)
      gizmo.detach()
      gizmoHelper.removeFromParent()
      proxy.removeFromParent()
      gizmo.dispose()
      overlay.dispose()
    },
  }
}
