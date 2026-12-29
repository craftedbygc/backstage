import {types} from '@unseenco/backstage'
import type {DataTexture} from 'three'
import {EquirectangularReflectionMapping} from 'three'

/** The custom prop type that `buildExtension()` has an editor for. */
export const HDR_FILE_TYPE = 'threejs/hdr'

/**
 * A prop that holds an `.hdr` file. With the extension from `buildExtension()`
 * in Studio, it shows a preview of the file. It is a `types.file()` in every
 * other way, except that it can't have keyframes: a file takes time to load.
 *
 * Scenes registered with `autoAddObject()` have one, `scene.environment`, that
 * needs no more code. Use this for a file of your own.
 *
 * @example
 * ```ts
 * import {hdrFile, loadHdr} from '@unseenco/backstage/threejs'
 *
 * const look = sheet.object('Look', {sky: hdrFile('studio.hdr')})
 * await project.ready
 * look.onValuesChange(async ({sky}) => {
 *   const url = project.getAssetUrl(sky)
 *   scene.environment = url ? await loadHdr(url) : null
 * })
 * ```
 *
 * @param defaultValue - The file's name in the project's assets, or its URL. Default: no file.
 */
export function hdrFile(
  defaultValue: string = '',
  {label}: {label?: string} = {},
): ReturnType<typeof types.file> {
  return types.custom(HDR_FILE_TYPE, {
    extends: types.file(defaultValue, {accept: ['.hdr']}),
    label,
    keyframes: false,
  })
}

/**
 * Loads an `.hdr` file as an environment map, ready for `scene.environment` or
 * `scene.background`. Three's `HDRLoader` is only fetched when this is called.
 */
export async function loadHdr(url: string): Promise<DataTexture> {
  const {HDRLoader} = await import('three/examples/jsm/loaders/HDRLoader.js')
  const texture = await new HDRLoader().loadAsync(url)
  texture.mapping = EquirectangularReflectionMapping
  return texture
}
