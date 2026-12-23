import {CameraHelper, Matrix4} from 'three'
import type {Camera, Object3D} from 'three'
import {excludeFromMaterialOverride, markDevtoolsObject} from './debugObjects'

/** CameraHelpers for scene cameras, created the first time they are shown. */
export class CameraHelperManager {
  private helpers = new Map<
    Camera,
    {helper: CameraHelper; scene: Object3D; matrix: Matrix4}
  >()
  private shown = new Set<Camera>()

  /** Show helpers for exactly `cameras` (added to `scene`); hide all others. */
  show(scene: Object3D, cameras: Camera[]): void {
    this.shown.clear()
    for (const camera of cameras) {
      let entry = this.helpers.get(camera)
      if (entry && entry.scene !== scene) {
        this.dropEntry(camera)
        entry = undefined
      }
      if (!entry) {
        const helper = new CameraHelper(camera)
        // three points the helper at `camera.matrixWorld` itself, which would
        // follow the camera while `devtools.render()` borrows it. Keep a copy.
        const matrix = new Matrix4()
        helper.matrix = matrix
        markDevtoolsObject(helper)
        excludeFromMaterialOverride(helper)
        scene.add(helper)
        entry = {helper, scene, matrix}
        this.helpers.set(camera, entry)
      }
      this.shown.add(camera)
    }
    for (const [camera, {helper}] of this.helpers) {
      helper.visible = this.shown.has(camera)
    }
  }

  hide(): void {
    this.shown.clear()
    for (const {helper} of this.helpers.values()) helper.visible = false
  }

  getHelpers(): Object3D[] {
    return [...this.helpers.values()].map((entry) => entry.helper)
  }

  update(): void {
    for (const camera of this.shown) {
      const entry = this.helpers.get(camera)
      if (!entry) continue
      camera.updateMatrixWorld(true)
      entry.helper.update()
      entry.matrix.copy(camera.matrixWorld)
    }
  }

  private dropEntry(camera: Camera): void {
    const entry = this.helpers.get(camera)
    if (!entry) return
    entry.scene.remove(entry.helper)
    entry.helper.dispose()
    this.helpers.delete(camera)
  }

  dispose(): void {
    for (const camera of [...this.helpers.keys()]) this.dropEntry(camera)
    this.shown.clear()
  }
}
