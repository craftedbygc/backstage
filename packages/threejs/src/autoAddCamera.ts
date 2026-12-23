import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Camera, Scene} from 'three'
import {buildCameraProps} from './buildCameraProps'
import {buildTransformProps} from './buildTransformProps'
import type {PropPathInput, SharedOption} from './config'
import {getBackstageThreejsConfig} from './config'
import {getObjectTypeLabel} from './objectTypes'
import {
  buildSheetObjectPathOptions,
  mergeTopLevelPropPaths,
} from './propPathOptions'
import {
  createHelperSheetObject,
  findExistingRegistration,
} from './registrationGuard'
import {registerObjectLink, unregisterObjectLink} from './objectRegistry'
import {buildFromOriginalValues, connectWriter} from './sceneWriters'

/** Per-category keys excluded when auto-adding a camera. */
export type AutoAddCameraExcludeConfig = {
  transform?: readonly string[]
  camera?: readonly string[]
}

/** Flat list or category map of props to skip when auto-adding a camera. */
export type AutoAddCameraExcludeInput =
  readonly string[] | AutoAddCameraExcludeConfig

/** Options for {@link autoAddCamera}. */
export type AutoAddCameraOptions = {
  objectKey?: string
  namespace?: string
  exclude?: AutoAddCameraExcludeInput
  additionalConfig?: Record<string, unknown>
  /**
   * When set, the camera is added to this scene if it isn't already part of a
   * scene graph. Required for transform controls in orbit mode.
   */
  scene?: Scene
  /** Sensor height in mm for focal length ↔ FOV conversion. Default: 24. */
  sensorHeight?: number
  /**
   * Prop paths excluded from exported project state (merged with
   * `configureBackstageThreejs` defaults): `'near'`, `'transform.position'`.
   */
  transient?: PropPathInput
  /**
   * Prop paths saved to state but not sequenced (merged with
   * `configureBackstageThreejs` defaults).
   */
  static?: PropPathInput
  /** Shares the values with other sheets. See {@link SharedOption}. */
  shared?: SharedOption
}

const CAMERA_PROP_KEYS = new Set(['focalLength', 'near', 'far', 'zoom'])

function dedupe(values: string[]): string[] {
  return [...new Set(values)]
}

function resolveAutoAddCameraExcludes(exclude?: AutoAddCameraExcludeInput): {
  transform: string[]
  camera: string[]
} {
  const transform = ['scale']
  const camera: string[] = []

  if (!exclude) {
    return {transform, camera}
  }

  if (Array.isArray(exclude)) {
    for (const key of exclude) {
      if (CAMERA_PROP_KEYS.has(key)) {
        camera.push(key)
      } else {
        transform.push(key)
      }
    }
    return {transform: dedupe(transform), camera: dedupe(camera)}
  }

  const excludeConfig = exclude as AutoAddCameraExcludeConfig

  return {
    transform: dedupe(['scale', ...(excludeConfig.transform ?? [])]),
    camera: dedupe([...(excludeConfig.camera ?? [])]),
  }
}

function resolveObjectKey(
  camera: Camera,
  options: AutoAddCameraOptions,
): string {
  const baseKey = options.objectKey ?? (camera.name.trim() || 'Camera')
  return `${options.namespace ?? ''}${baseKey}`
}

function ensureCameraInScene(camera: Camera, scene?: Scene): void {
  if (!scene || camera.parent) return
  scene.add(camera)
}

/**
 * Registers a Three.js `Camera` on a Backstage sheet with transform and lens props.
 * Calling it again for the same camera and key returns the existing object.
 *
 * @param camera - Camera to bind
 * @param sheet - Backstage sheet that owns the new object
 * @param options - Object key, scene attachment, excludes, etc.
 * @returns The Backstage sheet object handle
 *
 * @example
 * ```ts
 * autoAddCamera(camera, sheet, {objectKey: 'Main Camera', exclude: ['zoom']})
 * ```
 */
export function autoAddCamera(
  camera: Camera,
  sheet: ISheet,
  options: AutoAddCameraOptions = {},
): ISheetObject {
  if (!camera) {
    throw new Error('autoAddCamera() requires a Three.js Camera.')
  }

  if (!sheet) {
    throw new Error('autoAddCamera() requires a Backstage sheet.')
  }

  const objectKey = resolveObjectKey(camera, options)
  const existing = findExistingRegistration(camera, sheet, objectKey)
  if (existing) return existing

  ensureCameraInScene(camera, options.scene)
  const resolvedExclude = resolveAutoAddCameraExcludes(options.exclude)

  const {config, applyTransform, applyCamera} = buildFromOriginalValues(
    camera,
    () => {
      const transform = buildTransformProps(camera, {
        exclude: resolvedExclude.transform,
      })
      const lens = buildCameraProps(camera, {
        sensorHeight: options.sensorHeight,
        exclude: resolvedExclude.camera,
      })
      const props: Record<string, unknown> = {
        ...transform.config,
        ...lens.config,
        ...options.additionalConfig,
      }
      return {
        config: props,
        applyTransform: transform.applier,
        applyCamera: lens.applier,
      }
    },
  )

  const defaults = getBackstageThreejsConfig().autoAddObject ?? {}
  const pathOptions = buildSheetObjectPathOptions(config, {
    transient: mergeTopLevelPropPaths(defaults.transient, options.transient),
    static: mergeTopLevelPropPaths(defaults.static, options.static),
    typeLabel: getObjectTypeLabel(camera),
    shared: options.shared,
  })

  const sheetObject = createHelperSheetObject(
    sheet,
    objectKey,
    config,
    pathOptions,
  )

  registerObjectLink(camera, sheetObject)
  connectWriter(camera, sheetObject, {
    config,
    write(changes) {
      applyTransform(camera, changes as Parameters<typeof applyTransform>[1])
      applyCamera(camera, changes as Parameters<typeof applyCamera>[1])
    },
  })
  sheetObject.onDetach(() => unregisterObjectLink(camera, sheetObject))

  return sheetObject
}
