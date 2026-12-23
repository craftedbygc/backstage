import {
  CameraHelper,
  DirectionalLightHelper,
  HemisphereLightHelper,
  PointLightHelper,
  SpotLightHelper,
} from 'three'
import type {Camera, Object3D} from 'three'
import {RectAreaLightHelper} from 'three/examples/jsm/helpers/RectAreaLightHelper.js'
import {
  excludeFromMaterialOverride,
  isUnderHelperObject,
  markDevtoolsObject,
} from './debugObjects'

/** Helper size as a fraction of the camera-to-target distance. */
const HELPER_SIZE_FRACTION = 0.04

type LightFlags = Object3D & {
  isDirectionalLight?: boolean
  isPointLight?: boolean
  isSpotLight?: boolean
  isHemisphereLight?: boolean
  isRectAreaLight?: boolean
}

type ShadowLight = LightFlags & {
  castShadow?: boolean
  shadow?: {
    camera?: Camera
    updateMatrices?: (light: Object3D) => void
  }
}

type LightHelper = Object3D & {update?: () => void; dispose?: () => void}

function createHelper(light: LightFlags, size: number): LightHelper | null {
  // Cast: the helper classes want the concrete light types.
  const l = light as never
  if (light.isDirectionalLight) return new DirectionalLightHelper(l, size)
  if (light.isPointLight) return new PointLightHelper(l, size * 0.5)
  if (light.isSpotLight) return new SpotLightHelper(l)
  if (light.isHemisphereLight) return new HemisphereLightHelper(l, size)
  if (light.isRectAreaLight) return new RectAreaLightHelper(l)
  return null
}

/** Directional and spot lights that cast shadows (point lights are skipped). */
function getShadowCamera(light: ShadowLight): Camera | undefined {
  if (light.castShadow !== true) return undefined
  if (!light.isDirectionalLight && !light.isSpotLight) return undefined
  return light.shadow?.camera
}

/**
 * Draws three's light helpers for the lights in one scene, plus a
 * CameraHelper for the shadow camera of every light that casts a shadow.
 */
export class LightHelperManager {
  private helpers: LightHelper[] = []
  private shadowHelpers: Array<{light: ShadowLight; helper: CameraHelper}> = []

  /** Rebuild for `scene`; each light gets one helper. Pass null to clear. */
  rebuild(scene: Object3D | null, cameraToTargetDistance: number): void {
    this.clear()
    if (!scene) return
    const size = Math.max(cameraToTargetDistance * HELPER_SIZE_FRACTION, 1e-3)

    const lights: ShadowLight[] = []
    scene.traverse((object) => {
      if (
        (object as {isLight?: boolean}).isLight &&
        !isUnderHelperObject(object)
      ) {
        lights.push(object)
      }
    })

    for (const light of lights) {
      const helper = createHelper(light, size)
      if (!helper) continue
      markDevtoolsObject(helper)
      excludeFromMaterialOverride(helper)
      // RectAreaLightHelper must be a child of its light; the rest live in the scene.
      ;(light.isRectAreaLight ? light : scene).add(helper)
      this.helpers.push(helper)

      const shadowCamera = getShadowCamera(light)
      if (shadowCamera) {
        const shadowHelper = new CameraHelper(shadowCamera)
        markDevtoolsObject(shadowHelper)
        excludeFromMaterialOverride(shadowHelper)
        scene.add(shadowHelper)
        this.shadowHelpers.push({light, helper: shadowHelper})
      }
    }
  }

  getHelpers(): readonly Object3D[] {
    return [...this.helpers, ...this.shadowHelpers.map((s) => s.helper)]
  }

  update(): void {
    for (const helper of this.helpers) helper.update?.()
    for (const {light, helper} of this.shadowHelpers) {
      // The renderer only places the shadow camera while it renders shadows.
      light.shadow?.updateMatrices?.(light)
      helper.update()
    }
  }

  clear(): void {
    for (const {helper} of this.shadowHelpers) {
      helper.parent?.remove(helper)
      helper.dispose()
    }
    this.shadowHelpers = []
    for (const helper of this.helpers) {
      helper.parent?.remove(helper)
      helper.dispose?.()
    }
    this.helpers = []
  }
}
