/**
 * Studio's bundled fonts: Geist and Geist Mono (variable, 100–900; SIL Open
 * Font License, see `fonts/OFL.txt`), from the `geist` package, v1.10.0.
 *
 * `@font-face` rules are ignored inside a shadow root, so the faces go into
 * `document.fonts` through the FontFace API instead. That adds no `<style>`
 * or `<link>` to the host page. The files are inlined into Studio's bundle
 * (esbuild's `dataurl` loader; Vite serves them as assets in the playground).
 */
import geistSans from './fonts/Geist-Variable.woff2'
import geistMono from './fonts/GeistMono-Variable.woff2'

const faces: ReadonlyArray<readonly [family: string, src: string]> = [
  ['Geist', geistSans],
  ['Geist Mono', geistMono],
]

let added = false

/** Adds the bundled faces to `document.fonts`, once. Safe to call often. */
export function loadStudioFonts(): void {
  if (added) return
  added = true
  if (
    typeof document === 'undefined' ||
    typeof FontFace === 'undefined' ||
    !document.fonts
  ) {
    return
  }
  for (const [family, url] of faces) {
    const face = new FontFace(family, `url(${url}) format('woff2')`, {
      weight: '100 900',
      style: 'normal',
      display: 'swap',
    })
    // TS 5.3's DOM lib leaves out FontFaceSet's set methods.
    ;(document.fonts as unknown as Set<FontFace>).add(face)
    // Until it loads, text falls back to system-ui / the system mono.
    face.load().catch(() => {})
  }
}
