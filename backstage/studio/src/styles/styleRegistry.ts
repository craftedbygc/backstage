/**
 * Studio's style sheets, adopted into each Studio shadow root.
 *
 * Every compiled `.module.css` file registers its CSS here when it is first
 * imported (see `backstage/devEnv/cssModules.ts`), and so does the tokens
 * sheet. `adoptStudioStyles(root)` puts all of them, in registration order,
 * into a shadow root's `adoptedStyleSheets`, and keeps that root in step with
 * sheets registered or replaced later (lazy-loaded modules, HMR, a new
 * accent).
 *
 * Where constructable style sheets aren't supported, each sheet is a `<style>`
 * element in the root instead.
 *
 * Adopting also adds Studio's bundled fonts to the document (`./fonts`).
 */

import {loadStudioFonts} from './fonts'

type StyleRoot = ShadowRoot | Document

type Entry = {
  css: string
  sheet: CSSStyleSheet | undefined
}

const entries = new Map<string, Entry>()
const roots = new Map<StyleRoot, Map<string, HTMLStyleElement>>()
/** Several components may adopt into one root; the last one out detaches. */
const rootUsers = new Map<StyleRoot, number>()

function supportsAdoptedSheets(): boolean {
  return (
    typeof CSSStyleSheet !== 'undefined' &&
    typeof (CSSStyleSheet.prototype as any).replaceSync === 'function' &&
    typeof Document !== 'undefined' &&
    'adoptedStyleSheets' in Document.prototype
  )
}

function sheetFor(entry: Entry): CSSStyleSheet {
  if (!entry.sheet) {
    entry.sheet = new CSSStyleSheet()
    entry.sheet.replaceSync(entry.css)
  }
  return entry.sheet
}

function ownSheets(): Set<CSSStyleSheet> {
  const set = new Set<CSSStyleSheet>()
  for (const entry of entries.values()) if (entry.sheet) set.add(entry.sheet)
  return set
}

function sync(root: StyleRoot) {
  const styleEls = roots.get(root)
  if (!styleEls) return

  if (supportsAdoptedSheets()) {
    const ours = [...entries.values()].map(sheetFor)
    const mine = ownSheets()
    const others = root.adoptedStyleSheets.filter((s) => !mine.has(s))
    root.adoptedStyleSheets = [...others, ...ours]
    return
  }

  const parent: Node = root instanceof Document ? root.head : root
  for (const [id, entry] of entries) {
    let el = styleEls.get(id)
    if (!el) {
      el = (root instanceof Document ? root : root.ownerDocument).createElement(
        'style',
      )
      el.dataset.studioStyles = id
      styleEls.set(id, el)
    }
    if (el.textContent !== entry.css) el.textContent = entry.css
    // Appending moves an existing element, which keeps registration order.
    parent.appendChild(el)
  }
}

/**
 * Add or replace a sheet. Called by compiled CSS modules and the tokens sheet;
 * a second call with the same id replaces the CSS in place.
 */
export function registerStudioStyles(id: string, css: string): void {
  const existing = entries.get(id)
  if (existing) {
    if (existing.css === css) return
    existing.css = css
    existing.sheet?.replaceSync(css)
    if (!supportsAdoptedSheets()) for (const root of roots.keys()) sync(root)
    return
  }
  entries.set(id, {css, sheet: undefined})
  for (const root of roots.keys()) sync(root)
}

/**
 * Adopt every Studio sheet into `root`, now and as sheets change. Returns a
 * function that takes them out again.
 */
export function adoptStudioStyles(root: StyleRoot): () => void {
  loadStudioFonts()
  if (!roots.has(root)) roots.set(root, new Map())
  rootUsers.set(root, (rootUsers.get(root) ?? 0) + 1)
  sync(root)

  let detached = false
  return () => {
    if (detached) return
    detached = true
    const users = (rootUsers.get(root) ?? 1) - 1
    if (users > 0) {
      rootUsers.set(root, users)
      return
    }
    rootUsers.delete(root)
    const styleEls = roots.get(root)
    if (!styleEls) return
    roots.delete(root)
    if (supportsAdoptedSheets()) {
      const mine = ownSheets()
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter(
        (s) => !mine.has(s),
      )
    }
    for (const el of styleEls.values()) el.remove()
  }
}

/** The CSS registered under `id`, for tests and debugging. */
export function getStudioStyles(id: string): string | undefined {
  return entries.get(id)?.css
}
