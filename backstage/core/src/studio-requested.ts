/**
 * Says whether a page should load Studio, from a URL param. An entry point of
 * its own, with neither core nor Studio in it, so that a site can ask before it
 * has downloaded either, and Lite sites can use it too.
 *
 * @packageDocumentation
 */

import {
  isPreviewWindow,
  parseRemoteEditorOpenerTabId,
} from '@unseenco/backstage-shared/remoteEditorWindow'

const DEFAULT_PARAM = 'backstage'
const STORAGE_PREFIX = 'backstage.studioRequested:'
const OFF_VALUES = ['0', 'false', 'off']

/** Options of {@link isStudioRequested}. */
export type StudioRequestedOptions = {
  /**
   * The URL param to look for.
   *
   * Default: `'backstage'`
   */
  param?: string
}

/**
 * Whether this page's URL asks for Studio, so you can decide whether to load
 * it. `?backstage` turns it on for this browser tab, through reloads and links
 * within the site; `?backstage=0` (or `false`, or `off`) turns it off again.
 * `#backstage=1` works too, but not a bare `#backstage`, which may be an
 * anchor.
 *
 * This is a convenience, not access control: anyone can add the param.
 *
 * Always `false` on a server, and always `true` in the windows Studio itself
 * opens (the remote editor, and the phone and tablet preview).
 *
 * @example
 * ```ts
 * import {isStudioRequested} from '@unseenco/backstage/studio-requested'
 *
 * if (import.meta.env.DEV || isStudioRequested()) {
 *   const {default: studio} = await import('@unseenco/backstage/studio')
 *   studio.initialize()
 * }
 * ```
 *
 * @example
 * With a param name of your own:
 * ```ts
 * isStudioRequested({param: 'review'}) // ?review
 * ```
 */
export function isStudioRequested({
  param = DEFAULT_PARAM,
}: StudioRequestedOptions = {}): boolean {
  if (typeof window === 'undefined') return false
  // Their URLs may have lost the param, but the page behind them has Studio.
  if (isPreviewWindow() || parseRemoteEditorOpenerTabId() !== undefined) {
    return true
  }

  const storageKey = STORAGE_PREFIX + param
  const value = readParam(param)
  if (value === undefined) return readFlag(storageKey)

  const requested = !OFF_VALUES.includes(value.toLowerCase())
  // Only a flag: the value may be an access key.
  writeFlag(storageKey, requested)
  return requested
}

function readParam(param: string): string | undefined {
  const {search, hash} = window.location
  const fromQuery = new URLSearchParams(search).get(param)
  if (fromQuery !== null) return fromQuery
  return new URLSearchParams(hash.slice(1)).get(param) || undefined
}

function readFlag(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1'
  } catch {
    // Some browsers throw when storage is blocked.
    return false
  }
}

function writeFlag(key: string, on: boolean) {
  try {
    if (on) window.sessionStorage.setItem(key, '1')
    else window.sessionStorage.removeItem(key)
  } catch {
    // Without storage, Studio loads only while the param is in the URL.
  }
}
