/**
 * @packageDocumentation
 *
 * React Three Fiber bindings for `@unseenco/backstage/threejs`: hooks that
 * register objects, and a component that adds the Studio devtools to a
 * `<Canvas>`. Needs `@react-three/fiber` 8 or later.
 */

import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {useFrame, useThree} from '@react-three/fiber'
import {useEffect, useLayoutEffect, useRef} from 'react'
import type {Camera, Object3D, Scene} from 'three'
// By package name, not by path: this file is a bundle of its own, and must share
// the package's `configureBackstageThreejs()` settings and registries.
import {
  autoAddCamera,
  autoAddObject,
  autoAddObjects,
  detachAutoAdded,
} from '@unseenco/backstage/threejs'
import type {
  AutoAddObjectOptions,
  AutoAddObjectsOptions,
} from '@unseenco/backstage/threejs'
import type {
  CameraSwitcherLike,
  SceneCameraEntry,
  ThreejsDevtools,
  ThreejsDevtoolsConfig,
} from '@unseenco/backstage/threejs/extension'
import type {ThreejsRenderer} from './types'

/** An object, or a ref to the one a component renders. */
export type ObjectOrRef = Object3D | {readonly current: Object3D | null}

function resolveObject(target: ObjectOrRef): Object3D | null {
  return 'current' in target ? target.current : target
}

/** Draws a frame when a value changes, for `<Canvas frameloop="demand">`. */
function invalidateOnChange(
  objects: Iterable<ISheetObject>,
  invalidate: () => void,
): () => void {
  const unsubscribes = Array.from(objects, (object) =>
    object.onValuesChange(() => invalidate()),
  )
  return () => unsubscribes.forEach((unsubscribe) => unsubscribe())
}

/**
 * Registers the object behind a ref while the component is mounted: a camera
 * like `autoAddCamera()`, anything else like `autoAddObject()`. Options are
 * read when it mounts, and again when `sheet` or `options.objectKey` changes.
 *
 * @example
 * ```tsx
 * function Box() {
 *   const ref = useRef<Mesh>(null)
 *   useAutoAdd(ref, sheet, {objectKey: 'Box'})
 *   return (
 *     <mesh ref={ref}>
 *       <boxGeometry />
 *       <meshStandardMaterial />
 *     </mesh>
 *   )
 * }
 * ```
 */
export function useAutoAdd(
  target: ObjectOrRef,
  sheet: ISheet,
  options: AutoAddObjectOptions = {},
): void {
  const invalidate = useThree((state) => state.invalidate)
  const latestOptions = useRef(options)
  latestOptions.current = options

  useLayoutEffect(() => {
    const object = resolveObject(target)
    if (!object) return
    const sheetObject =
      (object as Partial<Camera>).isCamera === true
        ? autoAddCamera(object as Camera, sheet, latestOptions.current)
        : autoAddObject(object, sheet, latestOptions.current)
    const unsubscribe = invalidateOnChange([sheetObject], invalidate)
    return () => {
      unsubscribe()
      detachAutoAdded(sheetObject)
    }
  }, [target, sheet, options.objectKey, invalidate])
}

/**
 * Registers everything below an object while the component is mounted, like
 * `autoAddObjects()`: a loaded model, or the whole scene. Objects added later
 * are not picked up.
 *
 * @example
 * ```tsx
 * function Car() {
 *   const {scene} = useGLTF('/car.glb')
 *   useAutoAddObjects(scene, sheet, {namespace: 'Car / '})
 *   return <primitive object={scene} />
 * }
 * ```
 */
export function useAutoAddObjects(
  target: ObjectOrRef,
  sheet: ISheet,
  options: AutoAddObjectsOptions = {},
): void {
  const invalidate = useThree((state) => state.invalidate)
  const latestOptions = useRef(options)
  latestOptions.current = options

  useLayoutEffect(() => {
    const root = resolveObject(target)
    if (!root) return
    const {objects, detach} = autoAddObjects(root, sheet, latestOptions.current)
    const unsubscribe = invalidateOnChange(objects.values(), invalidate)
    return () => {
      unsubscribe()
      detach()
    }
  }, [target, sheet, options.namespace, invalidate])
}

/** Props of {@link BackstageDevtools}: the options of `buildExtension()`. */
export type BackstageDevtoolsProps = Omit<
  ThreejsDevtoolsConfig,
  'renderer' | 'studio' | 'scenes'
> & {
  /** The scene's name in the toolbar. Default: `'Scene'`. */
  name?: string
  /** Further cameras for the camera menu, next to the canvas's own. */
  cameras?: SceneCameraEntry[]
  /** From `autoAddCameraSwitcher()`. */
  cameraSwitcher?: CameraSwitcherLike
  /** Called with the devtools once they are there. */
  onReady?: (devtools: ThreejsDevtools) => void
}

type RenderFunction = (this: unknown, ...args: unknown[]) => unknown

/**
 * Makes everything that renders `camera` render what the devtools show: R3F's
 * own loop, and effect composers that hold the camera.
 */
function renderThroughDevtools(
  renderer: ThreejsRenderer,
  camera: Camera,
  devtools: ThreejsDevtools,
  isPageCovered: () => boolean,
): () => void {
  const target = renderer as unknown as {render: RenderFunction}
  const own = Object.prototype.hasOwnProperty.call(target, 'render')
  const original = target.render

  const patched: RenderFunction = function (scene, renderCamera, ...rest) {
    if (renderCamera !== camera) {
      return original.call(target, scene, renderCamera, ...rest)
    }
    // Studio's device preview shows another copy of the page over this one.
    if (isPageCovered()) return
    return devtools.render((active) =>
      original.call(target, scene, active, ...rest),
    )
  }
  target.render = patched

  return () => {
    // Something else may have wrapped it since; then it stays underneath.
    if (target.render !== patched) return
    if (own) target.render = original
    else delete (target as Partial<typeof target>).render
  }
}

/**
 * Adds the Three.js devtools to Studio for the `<Canvas>` it is in: orbit
 * camera, gizmos, picking and the scene inspector. It loads Studio and the
 * extension itself, and starts Studio when the app hasn't. Your rendering
 * needs no changes, with or without an effect composer.
 *
 * Render it in development only, so neither ends up in your production bundle.
 *
 * @example
 * ```tsx
 * <Canvas>
 *   {import.meta.env.DEV && <BackstageDevtools />}
 *   <Experience />
 * </Canvas>
 * ```
 */
export function BackstageDevtools(props: BackstageDevtoolsProps): null {
  const renderer = useThree((state) => state.gl) as unknown as ThreejsRenderer
  const scene = useThree((state) => state.scene) as Scene
  const camera = useThree((state) => state.camera) as Camera
  const frameloop = useThree((state) => state.frameloop)
  const invalidate = useThree((state) => state.invalidate)
  const devtoolsRef = useRef<ThreejsDevtools | undefined>(undefined)
  const latestProps = useRef(props)
  latestProps.current = props

  useEffect(() => {
    let cancelled = false
    let devtools: ThreejsDevtools | undefined
    let stopRendering: (() => void) | undefined

    void Promise.all([
      import('@unseenco/backstage/studio'),
      import('@unseenco/backstage/threejs/extension'),
    ])
      .then(async ([{default: studio}, {buildExtension}]) => {
        if (cancelled) return
        // Typed as void, but it resolves once Studio's store is there.
        await (studio.initialize() as unknown as Promise<void>)
        if (cancelled) return

        const {name, cameras, cameraSwitcher, onReady, ...config} =
          latestProps.current
        devtools = buildExtension({
          ...config,
          renderer,
          studio,
          scenes: [{name, scene, camera, cameras, cameraSwitcher}],
          onSceneSwitch: (...args) =>
            latestProps.current.onSceneSwitch?.(...args),
          onOrbitModeSwitch: (...args) =>
            latestProps.current.onOrbitModeSwitch?.(...args),
          onCameraSwitch: (...args) =>
            latestProps.current.onCameraSwitch?.(...args),
          onViewportResize: (...args) =>
            latestProps.current.onViewportResize?.(...args),
        })
        studio.extend(devtools.extension, {reconfigure: true})
        stopRendering = renderThroughDevtools(
          renderer,
          camera,
          devtools,
          () => studio.ui.isPageCovered,
        )
        devtoolsRef.current = devtools
        onReady?.(devtools)
        invalidate()
      })
      .catch((error) => {
        console.error('[backstage-threejs] BackstageDevtools failed.', error)
      })

    return () => {
      cancelled = true
      stopRendering?.()
      devtools?.dispose()
      devtoolsRef.current = undefined
    }
  }, [renderer, scene, camera, props.cameraSwitcher, invalidate])

  useFrame(() => {
    if (!devtoolsRef.current) return
    devtoolsRef.current.update()
    // Orbiting and gizmos need a running loop.
    if (frameloop === 'demand') invalidate()
  })

  return null
}
