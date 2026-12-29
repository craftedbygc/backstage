import type {ISheet} from '@unseenco/backstage'
import type {Scene, Texture} from 'three'
import {loadHdr} from './hdrFile'

/** The value of a file prop. */
export type FileValue = {type: 'file'; id: string | undefined}

type State = {
  id: string
  /** What the scene had before Backstage gave it a file. */
  original: Texture | null
  /** The one Backstage loaded, while it is in use. */
  loaded: Texture | null
}

const states = new WeakMap<object, State>()

/**
 * Makes the file the scene's environment map, once it has loaded. Without a
 * file the scene keeps, or goes back to, the environment the app gave it.
 */
export async function applyEnvironmentFile(
  scene: Pick<Scene, 'environment'>,
  file: FileValue,
  project: ISheet['project'],
): Promise<void> {
  let state = states.get(scene)
  if (!state) {
    state = {id: '', original: null, loaded: null}
    states.set(scene, state)
  }
  const current = state
  const id = file.id ?? ''
  if (id === current.id) return
  current.id = id

  const next = id ? await load(file, project) : null
  // Another file was picked while this one loaded
  if (current.id !== id) {
    next?.dispose()
    return
  }

  const {loaded} = current
  // Not if the app has since given the scene another one
  const isOurs = loaded !== null && scene.environment === loaded
  if (next) {
    if (!isOurs) current.original = scene.environment
    scene.environment = next
  } else if (isOurs) {
    scene.environment = current.original
  }
  current.loaded = next
  loaded?.dispose()
}

/** `null` if there is no such file, or it can't be read. */
async function load(
  file: FileValue,
  project: ISheet['project'],
): Promise<Texture | null> {
  try {
    await project.ready
    const url = project.getAssetUrl(file)
    return url ? await loadHdr(url) : null
  } catch (error) {
    console.error(`Couldn't load the environment map "${file.id}".`, error)
    return null
  }
}
