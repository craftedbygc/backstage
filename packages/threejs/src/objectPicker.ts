import {pathTools} from '@unseenco/backstage/studio'
import {BoxHelper, Raycaster, Vector2, Vector3} from 'three'
import type {Camera, Object3D, Scene} from 'three'
import {
  excludeFromMaterialOverride,
  isUnderHelperObject,
  markDevtoolsObject,
} from './debugObjects'
import {
  getObject3DForSheetObject,
  getSheetObjectForObject3D,
  isRegisteredObject,
} from './objectRegistry'
import {collectPickHits} from './picking'
import {applyEmptyObjectBox} from './selectionSync'

const HIGHLIGHT_COLOR = 0x4d9fff

export type ObjectPickerConfig = {
  canvas: HTMLCanvasElement
  getActiveScene: () => Scene
  /** The camera the page shows. */
  getCamera: () => Camera
}

export type ObjectPicking = {
  getHelperObjects: () => Object3D[]
  dispose: () => void
}

/** Lets Studio ask for an object by a click in the scene, in either camera mode. */
export function setupObjectPicker({
  canvas,
  getActiveScene,
  getCamera,
}: ObjectPickerConfig): ObjectPicking {
  const raycaster = new Raycaster()
  let box: BoxHelper | undefined

  const clear = () => {
    box?.removeFromParent()
    box?.dispose()
    box = undefined
  }

  const remove = pathTools?.addObjectPicker({
    objectAt(clientX, clientY, accepts) {
      const rect = canvas.getBoundingClientRect()
      const x = ((clientX - rect.left) / rect.width) * 2 - 1
      const y = 1 - ((clientY - rect.top) / rect.height) * 2
      // Also when it has no size
      if (!(Math.abs(x) <= 1 && Math.abs(y) <= 1)) return undefined
      const camera = getCamera()
      camera.updateMatrixWorld()
      raycaster.setFromCamera(new Vector2(x, y), camera)
      const hits = collectPickHits({
        raycaster,
        scene: getActiveScene(),
        camera,
        viewportHeight: rect.height,
        focusDistance: camera.getWorldPosition(new Vector3()).length() || 1,
        isRegistered: isRegisteredObject,
      })
      for (const {object} of hits) {
        if (isUnderHelperObject(object)) continue
        for (
          let current: Object3D | null = object;
          current;
          current = current.parent
        ) {
          const found = getSheetObjectForObject3D(current)
          if (found && accepts(found)) return found
        }
      }
      return undefined
    },
    highlight(object) {
      clear()
      const object3d = object && getObject3DForSheetObject(object)
      if (!object3d) return
      box = new BoxHelper(object3d, HIGHLIGHT_COLOR)
      markDevtoolsObject(box)
      excludeFromMaterialOverride(box)
      applyEmptyObjectBox(box, object3d, getCamera())
      getActiveScene().add(box)
    },
  })

  return {
    getHelperObjects: () => (box ? [box] : []),
    dispose() {
      remove?.()
      clear()
    },
  }
}
