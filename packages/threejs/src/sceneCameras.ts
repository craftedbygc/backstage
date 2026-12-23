import type {Camera} from 'three'

export type SceneCameraEntry = Camera | {name?: string; camera: Camera}

export type NamedCamera = {name: string; camera: Camera}

function toEntry(entry: SceneCameraEntry): {name?: string; camera: Camera} {
  if ((entry as Camera).isCamera === true) return {camera: entry as Camera}
  return entry as {name?: string; camera: Camera}
}

/**
 * Normalise a list of cameras: de-duplicated (a later name fills in a missing
 * one), every camera with a unique name (given name, `camera.name`, else
 * "Camera", "Camera 2", ...). `reservedNames` are never handed out.
 */
export function normalizeCameraList(
  cameras: readonly SceneCameraEntry[],
  reservedNames: readonly string[] = [],
): NamedCamera[] {
  const order: Array<{name?: string; camera: Camera}> = []
  const indexByCamera = new Map<Camera, number>()

  for (const raw of cameras) {
    const entry = toEntry(raw)
    if (!entry?.camera) continue
    const existing = indexByCamera.get(entry.camera)
    if (existing !== undefined) {
      if (!order[existing].name?.trim() && entry.name?.trim()) {
        order[existing].name = entry.name
      }
      continue
    }
    indexByCamera.set(entry.camera, order.length)
    order.push({name: entry.name, camera: entry.camera})
  }

  const used = new Set<string>(reservedNames)
  let unnamed = 0
  const nextUnnamed = () => {
    do {
      unnamed += 1
    } while (used.has(unnamed === 1 ? 'Camera' : `Camera ${unnamed}`))
    return unnamed === 1 ? 'Camera' : `Camera ${unnamed}`
  }

  // Claim explicit names first so generated ones never steal them.
  const explicit = order.map((entry) => {
    const name = (entry.name?.trim() || entry.camera.name?.trim()) ?? ''
    if (!name || used.has(name)) return ''
    used.add(name)
    return name
  })

  return order.map((entry, index) => ({
    name: explicit[index] || nextUnnamed(),
    camera: entry.camera,
  }))
}

/**
 * Normalise a scene's camera list: the default camera first, de-duplicated,
 * every camera with a unique name.
 */
export function normalizeSceneCameras(
  defaultCamera: Camera,
  cameras?: SceneCameraEntry[],
): NamedCamera[] {
  return normalizeCameraList([defaultCamera, ...(cameras ?? [])])
}

/** Name of the camera-switcher entry that follows the timeline's cuts. */
export const TIMELINE_CAMERA_NAME = 'Timeline'

/** What `autoAddCameraSwitcher()` returns, as far as the devtools need it. */
export type CameraSwitcherLike = {
  cameras: NamedCamera[]
  getCamera(): Camera
  onChange(callback: (camera: Camera, name: string) => void): () => void
}

/**
 * A scene's camera list. With a switcher, the first entry is `Timeline`: its
 * `camera` is a getter that follows the switcher's cuts. The switcher's
 * cameras come next, then `camera` and any extra `cameras`.
 */
export function buildSceneCameraList(options: {
  camera?: Camera
  cameras?: SceneCameraEntry[]
  cameraSwitcher?: CameraSwitcherLike
}): NamedCamera[] {
  const {camera, cameras, cameraSwitcher} = options
  if (!cameraSwitcher) {
    if (!camera) {
      throw new Error(
        'A scene needs a `camera` (or a `cameraSwitcher`) in its config.',
      )
    }
    return normalizeSceneCameras(camera, cameras)
  }
  const rest = normalizeCameraList(
    [
      ...cameraSwitcher.cameras,
      ...(camera ? [camera] : []),
      ...(cameras ?? []),
    ],
    [TIMELINE_CAMERA_NAME],
  )
  return [
    {
      name: TIMELINE_CAMERA_NAME,
      get camera() {
        return cameraSwitcher.getCamera()
      },
    },
    ...rest,
  ]
}

/** Resolve a name, index or camera to an index in `list`, or -1. */
export function findCameraIndex(
  list: NamedCamera[],
  target: string | number | Camera,
): number {
  if (typeof target === 'number') {
    return Number.isInteger(target) && target >= 0 && target < list.length
      ? target
      : -1
  }
  if (typeof target === 'string') {
    return list.findIndex((entry) => entry.name === target)
  }
  return list.findIndex((entry) => entry.camera === target)
}
