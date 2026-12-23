/** Canonical URL hash for the Studio remote editor popup. */
export const REMOTE_EDITOR_HASH = '#backstage-editor'

/** Legacy hash kept for backwards compatibility. */
export const LEGACY_REMOTE_EDITOR_HASH = '#editor'

/**
 * Start of the `window.name` of a frame that only shows the page while Studio
 * runs in another window. A name rather than a hash: it outlives navigation
 * inside the frame, and routers that use the hash never see it.
 */
export const PREVIEW_WINDOW_NAME = 'backstage-preview'

/** `backstage-preview=<tab id of the window Studio runs in>` */
export function formatPreviewWindowName(editorTabId: string): string {
  return `${PREVIEW_WINDOW_NAME}=${editorTabId}`
}

/** Tab id of the window this preview belongs to, if this window is one. */
export function parsePreviewEditorTabId(
  name: string = typeof window === 'undefined' ? '' : window.name,
): string | undefined {
  const prefix = `${PREVIEW_WINDOW_NAME}=`
  return name.startsWith(prefix)
    ? name.slice(prefix.length) || undefined
    : undefined
}

/**
 * True when this window only previews the page: Studio applies what the editor
 * sends, but shows no UI, saves nothing and doesn't connect to the dev server.
 */
export function isPreviewWindow(): boolean {
  return parsePreviewEditorTabId() !== undefined
}

const REMOTE_EDITOR_HASH_WITH_OPENER_PREFIX = `${REMOTE_EDITOR_HASH}=`

function hashMatchesEditorToken(hash: string, token: string): boolean {
  return (
    hash === token ||
    hash.startsWith(`${token}?`) ||
    hash.startsWith(`${token}&`) ||
    hash.startsWith(`${token}=`)
  )
}

/** Hash for opening the remote editor from a specific listener tab. */
export function formatRemoteEditorHash(openerTabId: string): string {
  return `${REMOTE_EDITOR_HASH}=${openerTabId}`
}

/**
 * Opener tab id from `#backstage-editor=<id>`. Undefined for legacy `#backstage-editor`
 * or `#editor` hashes without an id.
 */
export function parseRemoteEditorOpenerTabId(
  hash: string = typeof document !== 'undefined' ? document.location.hash : '',
): string | undefined {
  if (!hash.startsWith(REMOTE_EDITOR_HASH_WITH_OPENER_PREFIX)) {
    return undefined
  }
  const rest = hash.slice(REMOTE_EDITOR_HASH_WITH_OPENER_PREFIX.length)
  const id = rest.split(/[?&#]/)[0]
  return id.length > 0 ? id : undefined
}

/**
 * True when this window is the cross-window Studio remote editor (popup).
 * Matches `#backstage-editor` and legacy `#editor`, but not unrelated hashes
 * like `#editorial`.
 */
export function isRemoteEditorWindow(): boolean {
  if (typeof document === 'undefined' || isPreviewWindow()) return false
  const hash = document.location.hash
  if (hashMatchesEditorToken(hash, REMOTE_EDITOR_HASH)) return true
  if (hashMatchesEditorToken(hash, LEGACY_REMOTE_EDITOR_HASH)) return true
  return false
}
