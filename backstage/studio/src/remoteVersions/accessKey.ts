import {SITE_KEY_PREFIX} from '@unseenco/backstage-shared/versionsProtocol'

/**
 * Site access keys in the browser. They never ship in builds: they come from
 * `?gui=bs_site_…` / `#gui=bs_site_…`, the Enter access key dialog, or a dev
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

export function isSiteKey(value: string): boolean {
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
 * Takes a site key out of the page URL (`gui` in the query or the hash) and
 * removes it with `history.replaceState`, so it isn't bookmarked or shared.
 * `?gui` and `?gui=1` aren't keys and stay where they are.
 */
export function takeKeyFromUrl(): string | undefined {
  if (typeof location === 'undefined' || typeof history === 'undefined')
    return undefined
  const url = new URL(location.href)
  let key: string | undefined

  const fromQuery = url.searchParams.get('gui')
  if (fromQuery && isSiteKey(fromQuery)) {
    key = fromQuery
    url.searchParams.delete('gui')
  }

  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const fromHash = hash.get('gui')
  if (fromHash && isSiteKey(fromHash)) {
    key = fromHash
    hash.delete('gui')
    const rest = hash.toString()
    url.hash = rest ? `#${rest}` : ''
  }

  if (key) {
    try {
      history.replaceState(history.state, '', url.toString())
    } catch {
      // Sandboxed frames may refuse; the key still works.
    }
  }
  return key
}
