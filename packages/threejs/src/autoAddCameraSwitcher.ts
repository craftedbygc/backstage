import {types} from '@unseenco/backstage'
import type {ISheet, ISheetObject} from '@unseenco/backstage'
import type {Camera} from 'three'
import {buildSheetObjectPathOptions} from './propPathOptions'
import {createHelperSheetObject} from './registrationGuard'
import {normalizeCameraList} from './sceneCameras'
import type {NamedCamera, SceneCameraEntry} from './sceneCameras'

/** Options for {@link autoAddCameraSwitcher}. */
export type AutoAddCameraSwitcherOptions = {
  /** Default: `'Camera switcher'`. */
  objectKey?: string
  namespace?: string
}

/** Returned by {@link autoAddCameraSwitcher}. */
export type CameraSwitcher = {
  sheetObject: ISheetObject
  /** The cameras, in order, with their unique names. */
  cameras: NamedCamera[]
  /** The camera the sequence has cut to. */
  getCamera(): Camera
  getCameraName(): string
  /** Called on every cut, not with the initial camera. Returns an unsubscribe. */
  onChange(callback: (camera: Camera, name: string) => void): () => void
  /** Detach the sheet object and drop all listeners. */
  dispose(): void
}

/**
 * Cut between cameras from the sequence. Registers one animatable menu prop,
 * `camera`, on a Backstage sheet; keyframe it to switch cameras over time and
 * render with `getCamera()`.
 *
 * Pass the switcher to `buildExtension()` (`cameraSwitcher` in a scene) and
 * the devtools list a `Timeline` camera that follows the cuts, next to the
 * individual cameras for previewing.
 *
 * @example
 * ```ts
 * const switcher = autoAddCameraSwitcher(sheet, [
 *   {name: 'Wide', camera: wideCamera},
 *   {name: 'Close-up', camera: closeCamera},
 * ])
 * renderer.render(scene, switcher.getCamera())
 * ```
 */
export function autoAddCameraSwitcher(
  sheet: ISheet,
  cameras: SceneCameraEntry[],
  options: AutoAddCameraSwitcherOptions = {},
): CameraSwitcher {
  if (!sheet) {
    throw new Error('autoAddCameraSwitcher() requires a Backstage sheet.')
  }

  const named = normalizeCameraList(Array.isArray(cameras) ? cameras : [])
  if (named.length === 0) {
    throw new Error(
      'autoAddCameraSwitcher() requires at least one camera to switch between.',
    )
  }

  const objectKey = `${options.namespace ?? ''}${
    options.objectKey ?? 'Camera switcher'
  }`
  const labels = Object.fromEntries(named.map(({name}) => [name, name]))
  const config = {
    camera: types.stringLiteral(named[0].name, labels, {as: 'menu'}),
  }

  const sheetObject = createHelperSheetObject(
    sheet,
    objectKey,
    config,
    buildSheetObjectPathOptions(config, {typeLabel: 'Camera switcher'}),
  )

  let current = named[0]
  const listeners = new Set<(camera: Camera, name: string) => void>()

  const unsubscribe = sheetObject.onValuesChange((values) => {
    const name = (values as {camera?: string}).camera
    const next = named.find((entry) => entry.name === name) ?? named[0]
    if (next === current) return
    current = next
    for (const listener of [...listeners]) listener(next.camera, next.name)
  })

  let disposed = false
  const cleanup = () => {
    if (disposed) return
    disposed = true
    unsubscribe()
    listeners.clear()
  }
  sheetObject.onDetach(cleanup)

  return {
    sheetObject,
    cameras: named,
    getCamera: () => current.camera,
    getCameraName: () => current.name,
    onChange(callback) {
      listeners.add(callback)
      return () => {
        listeners.delete(callback)
      }
    },
    dispose() {
      if (disposed) return
      cleanup()
      sheet.detachObject(objectKey)
    },
  }
}
