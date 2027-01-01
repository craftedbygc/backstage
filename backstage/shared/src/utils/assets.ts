import type Project from '@unseenco/backstage/projects/Project'
import {val} from '@unseenco/backstage/dataverse'
import forEachPropDeep from './forEachDeep'
import {isPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import removePathFromObject from './removePathFromObject'
import type {SerializableMap} from './types'
import cloneDeep from './cloneDeep'

/** The ids of the images and files in saved values, however deep they are. */
export function collectAssetIds(
  values: unknown,
  type?: string,
  ids: Set<string> = new Set(),
): Set<string> {
  if (typeof values !== 'object' || values === null || isPathValue(values)) {
    return ids
  }
  const asset = values as Partial<Asset | File>
  if (asset.type === 'image' || asset.type === 'file') {
    if (asset.id && (!type || asset.type === type)) ids.add(asset.id)
    return ids
  }
  for (const value of Object.values(values)) collectAssetIds(value, type, ids)
  return ids
}

/**
 * Removes image asset values from ahistoric static overrides. Image props with
 * `persist: false` (and legacy transient image props) are stored in ahistoric
 * but must not survive refreshes or participate in asset retention.
 */
export function stripImageAssetsFromAhistoricStaticOverrides(
  ahistoricStaticOverridesByObject: Record<string, SerializableMap | undefined>,
): void {
  for (const objectKey of Object.keys(ahistoricStaticOverridesByObject)) {
    const overrides = ahistoricStaticOverridesByObject[objectKey]
    if (!overrides) continue

    const cloned = cloneDeep(overrides)
    forEachPropDeep(
      cloned,
      (value, path) => {
        if ((value as Asset | undefined)?.type === 'image') {
          removePathFromObject(cloned, path)
        }
      },
      [],
    )

    if (Object.keys(cloned).length === 0) {
      delete ahistoricStaticOverridesByObject[objectKey]
    } else {
      ahistoricStaticOverridesByObject[objectKey] = cloned
    }
  }
}

export function getAllPossibleAssetIDs(project: Project, type?: string) {
  const sheets = Object.values(val(project.pointers.historic.sheetsById) ?? {})
  const ahistoricSheets = Object.values(
    val(project.pointers.ahistoric.sheetsById) ?? {},
  )

  const staticValues = sheets
    .flatMap((sheet) => Object.values(sheet?.staticOverrides?.byObject ?? {}))
    .concat(
      sheets.flatMap((sheet) =>
        Object.values(sheet?.staticOverridesByVariant ?? {}).flatMap(
          (variantOverrides) => Object.values(variantOverrides?.byObject ?? {}),
        ),
      ),
    )
    .concat(
      ahistoricSheets.flatMap((sheet) =>
        Object.values(sheet?.staticOverrides?.byObject ?? {}),
      ),
    )

  const keyframeValues = sheets
    .flatMap((sheet) => [
      sheet?.sequence,
      ...Object.values(sheet?.sequencesById ?? {}),
    ])
    .flatMap((sequence) => Object.values(sequence?.tracksByObject ?? {}))
    .flatMap((tracks) => Object.values(tracks?.trackData ?? {}))
    .flatMap((track) =>
      track?.type === 'BasicKeyframedTrack' ? track.keyframes : [],
    )
    .map((keyframe) => keyframe?.value)

  return [...collectAssetIds([keyframeValues, staticValues], type)]
}

export type Asset = {type: 'image'; id: string | undefined}
export type File = {type: 'file'; id: string | undefined}

/**
 * True when an asset id is already a loadable URL (absolute or path-like),
 * rather than a Backstage-managed filename such as `texture.png`.
 *
 * Used by `getAssetUrl` so pre-existing Three.js texture URLs (and similar)
 * can be used as image prop defaults without going through `baseUrl`.
 */
export function isDirectAssetUrl(assetId: string): boolean {
  if (/^(?:https?:\/\/|blob:|data:)/i.test(assetId)) return true
  // Relative / absolute paths — Backstage-managed ids are bare filenames.
  return assetId.includes('/') || assetId.includes('\\')
}

/**
 * Where a page finds an asset: `baseUrl` and the file's name. Without a
 * `baseUrl` that is the site root, as with `''`.
 */
export function getServedAssetUrl(
  baseUrl: string | undefined,
  assetId: string,
): string {
  if (isDirectAssetUrl(assetId)) return assetId
  return `${(baseUrl ?? '').replace(/\/$/, '')}/${assetId}`
}
