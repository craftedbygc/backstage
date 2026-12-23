import {SITE_KEY_PREFIX} from '@unseenco/backstage-shared/versionsProtocol'

/**
 * Site access keys in the browser. They never ship in builds: they come from
 * `?backstage=bs_site_…` / `#backstage=bs_site_…`, the Enter access key dialog, or a dev
 * env file (`devKey`), and are kept in localStorage.
 */

const STORAGE_PREFIX = 'backstage.remoteVersions.key:'

function storage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    // Some browsers throw when storage is blocked.
    return undefined
  }
}

function isSiteKey(value: string): boolean {
  return (
    value.startsWith(SITE_KEY_PREFIX) && value.length > SITE_KEY_PREFIX.length
  )
}

export function readStoredKey(storageId: string): string | undefined {
  return storage()?.getItem(STORAGE_PREFIX + storageId) ?? undefined
}

export function writeStoredKey(storageId: string, key: string | undefined) {
  const s = storage()
  if (!s) return
  try {
    if (key) s.setItem(STORAGE_PREFIX + storageId, key)
    else s.removeItem(STORAGE_PREFIX + storageId)
  } catch {
    // Quota or blocked storage: the key then lasts for this page only.
  }
}

/**
 * Takes a site key out of the page URL (any param of the query or the hash) and
 * removes it with `history.replaceState`, so it isn't bookmarked or shared. The
 * site picks the param's name (`isStudioRequested({param})`), so a key is known
 * by its prefix. Params that don't hold one stay where they are.
 */
export function takeKeyFromUrl(): string | undefined {
  if (typeof location === 'undefined' || typeof history === 'undefined')
    return undefined
  const url = new URL(location.href)
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))

  const fromQuery = takeKeyFromParams(url.searchParams)
  const fromHash = takeKeyFromParams(hash)
  if (fromHash) {
    const rest = hash.toString()
    url.hash = rest ? `#${rest}` : ''
  }

  const key = fromHash ?? fromQuery
  if (key) {
    try {
      history.replaceState(history.state, '', url.toString())
    } catch {
      // Sandboxed frames may refuse; the key still works.
    }
  }
  return key
}

function takeKeyFromParams(params: URLSearchParams): string | undefined {
  let key: string | undefined
  for (const [name, value] of Array.from(params)) {
    if (!isSiteKey(value)) continue
    key = value
    params.delete(name)
  }
  return key
}
