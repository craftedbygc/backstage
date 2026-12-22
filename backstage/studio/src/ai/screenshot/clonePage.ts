/**
 * Copies the visible part of the page's HTML into a standalone tree that can
 * be drawn as an image: every element with its computed style written inline,
 * nothing referenced from outside. No browser API photographs a page without
 * asking the person, so this redraws it; what can't be redrawn is reported in
 * `missing`, never left out silently.
 *
 * The copy is made synchronously, so it is one moment of the page. Images and
 * fonts are inlined after that, in `finish()`.
 */

const XHTML = 'http://www.w3.org/1999/xhtml'
const SVG = 'http://www.w3.org/2000/svg'
const XLINK = 'http://www.w3.org/1999/xlink'

/** Above this the copy would block the page for too long. */
const MAX_ELEMENTS = 4000
const MAX_IMAGE_SIDE = 1600

const SKIPPED = new Set([
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'TITLE',
  'HEAD',
  'BASE',
  'NOSCRIPT',
  'TEMPLATE',
])

const COPIED_ATTRIBUTES = [
  'colspan',
  'rowspan',
  'span',
  'start',
  'reversed',
  'type',
  'placeholder',
  'open',
  'disabled',
  'multiple',
  'rows',
  'cols',
  'size',
  'min',
  'max',
  'step',
  'dir',
  'lang',
  'label',
]

/** Logical twins of physical properties, and what a still has no use for. */
const IGNORED_PROPERTY =
  /(^|-)(inline|block)(-|$)|^(transition|animation|view-transition|will-change|cursor|pointer-events|app-region|-webkit-locale|-webkit-user)/

/** A part of the window, in CSS px. */
export type Region = {x: number; y: number; width: number; height: number}

export type PageClone = {
  /** Inlines images and fonts, and returns the finished SVG document. */
  finish(output: {width: number; height: number}): Promise<string>
  /** What the picture won't show, in words. Complete once finished. */
  missing: Set<string>
  /** What the picture shows but may have wrong, in words. */
  doubtful: Set<string>
}

export class PageTooLargeError extends Error {}

export type CloneOptions = {
  region: Region
  /** Elements to leave out: Studio's own. */
  isExcluded: (el: Element) => boolean
  /** Stills of the page's canvases, taken in this same frame. */
  canvasStill: (canvas: HTMLCanvasElement) => string | undefined
  /** Fetches a resource of the page as a data URL; undefined if it can't. */
  fetchDataUrl: (url: string) => Promise<string | undefined>
}

type Styles = Map<string, string>

const isSvg = (el: Element): el is SVGElement => el.namespaceURI === SVG

/** Characters XML doesn't allow would break the whole picture. */
export const xmlSafe = (s: string) =>
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')

const xmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const shortUrl = (url: string) => {
  const path = url.split(/[?#]/)[0]
  return path.slice(path.lastIndexOf('/') + 1).slice(0, 80) || 'unnamed'
}

const unquoted = (s: string) => s.trim().replace(/^["']|["']$/g, '')

function stylesOf(cs: CSSStyleDeclaration): Styles {
  const out: Styles = new Map()
  for (let i = 0; i < cs.length; i++) {
    const name = cs[i]
    if (!IGNORED_PROPERTY.test(name)) out.set(name, cs.getPropertyValue(name))
  }
  return out
}

/** The browser's own style per tag, read where the page's CSS can't reach. */
class DefaultStyles {
  private readonly host = document.createElement('div')
  private readonly root: ShadowRoot
  private readonly byTag = new Map<string, Styles>()
  private followers: Set<string> | undefined
  private readonly inherited = new Map<string, boolean>()

  constructor() {
    this.host.style.cssText = 'all: initial; display: none'
    this.root = this.host.attachShadow({mode: 'closed'})
    document.documentElement.appendChild(this.host)
  }

  of(el: Element, colorScheme: string): Styles {
    const type = el.localName === 'input' ? el.getAttribute('type') ?? '' : ''
    const key = `${el.namespaceURI} ${el.localName} ${type} ${colorScheme}`
    let styles = this.byTag.get(key)
    if (!styles) {
      const probe = document.createElementNS(el.namespaceURI, el.localName)
      if (type) probe.setAttribute('type', type)
      probe.setAttribute('style', `color-scheme:${colorScheme}`)
      this.root.appendChild(probe)
      styles = stylesOf(getComputedStyle(probe))
      probe.remove()
      this.byTag.set(key, styles)
    }
    return styles
  }

  /** Whether `name` is the text colour unless set, e.g. a border's colour. */
  followsColour(name: string): boolean {
    if (!this.followers) {
      const colour = 'rgb(1, 2, 3)'
      const probe = document.createElement('span')
      probe.style.color = colour
      this.root.appendChild(probe)
      this.followers = new Set()
      for (const [key, value] of stylesOf(getComputedStyle(probe))) {
        if (key !== 'color' && value === colour) this.followers.add(key)
      }
      probe.remove()
    }
    return this.followers.has(name)
  }

  /** Whether children take `name` from their parent, tried with a value. */
  isInherited(name: string, parentValue: string): boolean {
    let inherited = this.inherited.get(name)
    if (inherited === undefined) {
      const parent = document.createElement('div')
      const child = document.createElement('div')
      parent.appendChild(child)
      parent.style.setProperty(name, parentValue)
      this.root.appendChild(parent)
      inherited = getComputedStyle(child).getPropertyValue(name) === parentValue
      parent.remove()
      this.inherited.set(name, inherited)
    }
    return inherited
  }

  remove() {
    this.host.remove()
  }
}

/** Children as drawn: a shadow root's instead of the element's own. */
const childrenOf = (el: Element): Node[] => {
  if (el.shadowRoot) return Array.from(el.shadowRoot.childNodes)
  if (el instanceof HTMLSlotElement) {
    const assigned = el.assignedNodes({flatten: true})
    if (assigned.length > 0) return assigned
  }
  return Array.from(el.childNodes)
}

const isText = (n: Node) => n.nodeType === Node.TEXT_NODE
const isElement = (n: Node): n is Element => n.nodeType === Node.ELEMENT_NODE

export function clonePage(opts: CloneOptions): PageClone {
  const {region} = opts
  const missing = new Set<string>()
  const doubtful = new Set<string>()
  // Its own document: no custom element constructors run, nothing loads.
  const doc = document.implementation.createHTMLDocument('')
  const pending: Array<() => Promise<void>> = []
  const families = new Set<string>()
  const pseudoRules: string[] = []

  const isLeftOut = (el: Element) =>
    SKIPPED.has(el.tagName) || opts.isExcluded(el)

  // Which subtrees reach into the region.
  let count = 0
  const inView = new Set<Element>()
  const mark = (el: Element): boolean => {
    if (isLeftOut(el)) return false
    if (++count > MAX_ELEMENTS) {
      throw new PageTooLargeError(
        `The page has more than ${MAX_ELEMENTS} elements`,
      )
    }
    const r = el.getBoundingClientRect()
    const hasBox = r.width > 0 || r.height > 0
    let visible =
      r.right > region.x &&
      r.bottom > region.y &&
      r.left < region.x + region.width &&
      r.top < region.y + region.height
    for (const child of childrenOf(el)) {
      if (isElement(child)) {
        if (mark(child)) visible = true
      } else if (!hasBox && isText(child) && child.nodeValue?.trim()) {
        // Text in a `display: contents` element has no box to measure.
        visible = true
      }
    }
    if (visible) inView.add(el)
    return visible
  }

  const inlineUrls = (styles: Styles, target: Element) => {
    for (const [name, value] of styles) {
      if (!value.includes('url(')) continue
      const urls = [...value.matchAll(/url\("([^"]+)"\)/g)]
        .map((m) => m[1])
        .filter((u) => !u.startsWith('data:') && !u.startsWith('#'))
      if (urls.length === 0) continue
      pending.push(async () => {
        let next = value
        for (const url of urls) {
          const data = await opts.fetchDataUrl(url)
          if (!data) missing.add(`the image ${shortUrl(url)} (${name})`)
          next = next.replace(`url("${url}")`, () =>
            data ? `url("${data}")` : 'none',
          )
        }
        const style = target.getAttribute('style') ?? ''
        target.setAttribute('style', `${style}${name}:${next};`)
      })
    }
  }

  const defaults = new DefaultStyles()

  /** Writes the styles the clone wouldn't have by itself. */
  const applyStyles = (
    target: Element,
    styles: Styles,
    parent: Styles | undefined,
    extra: string,
  ) => {
    const scheme = styles.get('color-scheme') || 'normal'
    const base = defaults.of(target, scheme)
    const plain = defaults.of(doc.createElementNS(XHTML, 'span'), scheme)
    const colour = styles.get('color')
    const fontSize = styles.get('font-size')
    // Writing only what's needed also keeps the native look of form controls,
    // which any border or background of their own turns off.
    const isNeeded = (name: string, value: string) => {
      if (defaults.followsColour(name)) {
        if (value === colour) {
          return !!parent && parent.get(name) !== parent.get('color')
        }
        if (base.get(name) === base.get('color')) return true
      }
      if (!parent || name === 'color-scheme' || value !== base.get(name)) {
        return true
      }
      const above = parent.get(name)
      if (above !== undefined && above !== value) {
        // The browser's own rules for a tag win over inheriting, but those can
        // be relative to the font size.
        if (name === 'font-size') return true
        if (value === plain.get(name) && defaults.isInherited(name, above)) {
          return true
        }
      }
      if (name.startsWith('margin') && fontSize !== base.get('font-size')) {
        return true
      }
      return false
    }
    let css = ''
    for (const [name, value] of styles) {
      if (isNeeded(name, value)) css += `${name}:${value};`
    }
    target.setAttribute('style', xmlSafe(css + extra))
    inlineUrls(styles, target)
    for (const f of (styles.get('font-family') ?? '').split(',')) {
      families.add(unquoted(f))
    }
  }

  const pseudo = (
    el: Element,
    which: '::before' | '::after',
    parent: Styles,
  ) => {
    const cs = getComputedStyle(el, which)
    const {content} = cs
    if (!content || content === 'none' || content === 'normal') return []
    if (cs.display === 'none') return []
    const span = doc.createElementNS(XHTML, 'span')
    const styles = stylesOf(cs)
    styles.delete('content')
    applyStyles(span, styles, parent, '')
    const literal = /^"((?:[^"\\]|\\.)*)"$/.exec(content)
    if (literal) {
      span.textContent = xmlSafe(literal[1].replace(/\\(.)/g, '$1'))
    } else {
      missing.add(`generated content (${content.slice(0, 40)})`)
    }
    return [span]
  }

  /** Styles of a part of an element that inline styles can't reach. */
  const stylePart = (
    el: Element,
    out: Element,
    which: '::marker' | '::placeholder',
  ) => {
    const cs = getComputedStyle(el, which)
    const css = ['color', 'opacity', 'font-size', 'font-weight', 'font-style']
      .map((name) => [name, cs.getPropertyValue(name)])
      .filter(([, value]) => value)
      .map(([name, value]) => `${name}:${value};`)
    if (css.length === 0) return
    const id = `part${pseudoRules.length}`
    out.setAttribute('class', id)
    pseudoRules.push(`.${id}${which}{${css.join('')}}`)
  }

  /** An image or video frame as a data URL, unless it can't be read. */
  const still = (
    source: HTMLImageElement | HTMLVideoElement,
    width: number,
    height: number,
  ): string | undefined => {
    if (!width || !height) return undefined
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    try {
      canvas
        .getContext('2d')!
        .drawImage(source, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL()
    } catch {
      return undefined // From another origin that doesn't allow reading it.
    }
  }

  /** The clone of an element drawn from pixels; undefined for the rest. */
  const cloneFromPixels = (el: Element): Element | undefined => {
    if (/^(IFRAME|OBJECT|EMBED)$/.test(el.tagName)) {
      if (inView.has(el)) {
        missing.add(`an embedded page (${el.localName})`)
      }
      return doc.createElementNS(XHTML, 'div')
    }
    const out = doc.createElementNS(XHTML, 'img')
    if (el instanceof HTMLCanvasElement) {
      // `capture` reports the ones it couldn't read.
      const src = opts.canvasStill(el)
      if (src) out.setAttribute('src', src)
      return out
    }
    if (el instanceof HTMLImageElement) {
      if (!inView.has(el)) return out
      const src = el.complete
        ? still(el, el.naturalWidth, el.naturalHeight)
        : undefined
      const url = el.currentSrc || el.src
      if (src) out.setAttribute('src', src)
      else if (url) {
        pending.push(async () => {
          const data = await opts.fetchDataUrl(url)
          if (data) out.setAttribute('src', data)
          else missing.add(`the image ${shortUrl(url)}`)
        })
      }
      return out
    }
    if (el instanceof HTMLVideoElement) {
      if (!inView.has(el)) return out
      const src = still(el, el.videoWidth, el.videoHeight)
      if (src) out.setAttribute('src', src)
      else missing.add('a video (no frame of it could be read)')
      return out
    }
    return undefined
  }

  const copySvgAttributes = (el: SVGElement, out: Element) => {
    for (const {name, value} of Array.from(el.attributes)) {
      if (/^(style|class|on.*)$/i.test(name)) continue
      if (name === 'xlink:href') out.setAttributeNS(XLINK, name, value)
      else if (/^[a-z_][\w.-]*$/i.test(name)) {
        out.setAttribute(name, xmlSafe(value))
      }
    }
    const href = el.getAttribute('href') ?? el.getAttribute('xlink:href')
    if (el.localName === 'image' && href && !href.startsWith('data:')) {
      const url = new URL(href, document.baseURI).href
      pending.push(async () => {
        const data = await opts.fetchDataUrl(url)
        if (data) out.setAttribute('href', data)
        else missing.add(`the image ${shortUrl(url)}`)
      })
    }
  }

  const copyAttributes = (el: Element, out: Element) => {
    if (isSvg(el)) return copySvgAttributes(el, out)
    for (const name of COPIED_ATTRIBUTES) {
      const value = el.getAttribute(name)
      if (value !== null) out.setAttribute(name, xmlSafe(value))
    }
    if (/^(PROGRESS|METER|LI)$/.test(el.tagName)) {
      const value = el.getAttribute('value')
      if (value !== null) out.setAttribute('value', value)
    }
    if (el.hasAttribute('placeholder')) stylePart(el, out, '::placeholder')
    if (el instanceof HTMLInputElement) {
      if (el.type === 'password') {
        out.setAttribute('type', 'text')
        // Always as many, so the picture doesn't tell its length.
        out.setAttribute('value', el.value && '•'.repeat(8))
      } else if (el.type !== 'file') {
        out.setAttribute('value', xmlSafe(el.value))
      }
      if (el.checked) out.setAttribute('checked', '')
    } else if (el instanceof HTMLOptionElement && el.selected) {
      out.setAttribute('selected', '')
    }
  }

  /** The picture has no depth: overlapping 3D layers are drawn in order. */
  const noteDepth = (el: Element) => {
    const layers = childrenOf(el).filter((child): child is Element => {
      if (!isElement(child) || !inView.has(child)) return false
      const cs = getComputedStyle(child)
      return !(cs.backfaceVisibility === 'hidden' && facesAway(child))
    })
    const in3d = layers.some((l) => !transformOf(getComputedStyle(l)).is2D)
    if (layers.length > 1 && in3d) {
      doubtful.add(
        'Elements placed in 3D (transform-style: preserve-3d) are drawn in page order, so which one is in front may be wrong',
      )
    }
  }

  /** `shift` is how far the element's scroller has scrolled it. */
  const clone = (
    el: Element,
    parent: Styles | undefined,
    shift?: [number, number],
  ): Element[] => {
    if (isLeftOut(el)) return []
    const cs = getComputedStyle(el)
    if (cs.display === 'none' && !isSvg(el)) return []

    if (cs.backfaceVisibility === 'hidden' && facesAway(el)) return []
    if (cs.transformStyle === 'preserve-3d') noteDepth(el)

    const isRoot = el === document.documentElement
    const isBody = el === document.body
    const pixels = cloneFromPixels(el)
    let out = pixels
    if (!out) {
      const tag =
        isRoot || isBody
          ? 'div'
          : el.localName.includes('-') && !isSvg(el)
          ? 'span'
          : el.localName
      out = doc.createElementNS(el.namespaceURI, tag)
      copyAttributes(el, out)
    }
    const styles = stylesOf(cs)
    const wanted = isSvg(el) || inView.has(el)
    const nodes = !pixels && wanted ? childrenOf(el) : []

    let extra = ''
    if (isRoot) {
      extra += `position:absolute;left:${-window.scrollX}px;top:${-window.scrollY}px;`
    }
    if (isRoot || isBody) extra += 'overflow:visible;'
    else if (/auto|scroll/.test(cs.overflow)) {
      extra += 'overflow:hidden;'
      if (el instanceof HTMLElement) {
        // Keep the room its scrollbars took.
        const px = (name: string) => parseFloat(cs.getPropertyValue(name)) || 0
        const right =
          el.offsetWidth -
          el.clientWidth -
          px('border-left-width') -
          px('border-right-width')
        const bottom =
          el.offsetHeight -
          el.clientHeight -
          px('border-top-width') -
          px('border-bottom-width')
        if (right >= 1)
          extra += `padding-right:${px('padding-right') + right}px;`
        if (bottom >= 1) {
          extra += `padding-bottom:${px('padding-bottom') + bottom}px;`
        }
      }
    }
    if (cs.display === 'list-item') stylePart(el, out, '::marker')
    if (shift) {
      const [x = 0, y = 0] =
        !cs.translate || cs.translate === 'none'
          ? []
          : cs.translate.split(' ').map(parseFloat)
      extra += `translate:${x + shift[0]}px ${y + shift[1]}px;`
    }

    const result: Element[] = []
    if (cs.position === 'sticky' && el instanceof HTMLElement) {
      // Nothing scrolls in the picture: put it where it is now, and keep its
      // place in the flow.
      const gap = doc.createElementNS(XHTML, 'div')
      gap.setAttribute(
        'style',
        `visibility:hidden;flex:none;width:${el.offsetWidth}px;height:${el.offsetHeight}px;margin:${cs.margin};float:${cs.float}`,
      )
      result.push(gap)
      // Above the scrolled content, which the shift puts in layers of its own.
      if (shift && cs.zIndex === 'auto') extra += 'z-index:1;'
      extra += `position:absolute;margin:0;right:auto;bottom:auto;left:${el.offsetLeft}px;top:${el.offsetTop}px;`
    }

    if (
      cs.whiteSpace === 'normal' &&
      cs.display !== 'inline' &&
      nodes.some((n) => isText(n) && n.nodeValue!.trim())
    ) {
      // A rounded width must not wrap a line that fits.
      const range = document.createRange()
      range.selectNodeContents(el)
      const lines = new Set(
        Array.from(range.getClientRects(), (r) => Math.round(r.bottom)),
      )
      if (lines.size === 1) extra += 'white-space:nowrap;'
    }
    applyStyles(out, styles, parent, extra)
    result.push(out)

    if (el instanceof HTMLTextAreaElement) {
      out.textContent = xmlSafe(el.value)
      return result
    }
    if (pixels || !wanted) return result

    const scrolled: [number, number] | undefined =
      !isRoot && !isBody && (el.scrollLeft !== 0 || el.scrollTop !== 0)
        ? [-el.scrollLeft, -el.scrollTop]
        : undefined
    if (!isSvg(el)) out.append(...pseudo(el, '::before', styles))
    for (const node of nodes) {
      if (isText(node)) out.append(xmlSafe(node.nodeValue ?? ''))
      else if (isElement(node)) out.append(...clone(node, styles, scrolled))
    }
    if (!isSvg(el)) out.append(...pseudo(el, '::after', styles))
    return result
  }

  let root: Element
  try {
    mark(document.documentElement)
    root = clone(document.documentElement, undefined)[0]
  } finally {
    defaults.remove()
  }
  const background = pageBackground()
  const viewport = viewportSize()

  return {
    missing,
    doubtful,
    async finish(output) {
      const [fonts] = await Promise.all([
        inlineFonts(families, opts.fetchDataUrl, missing),
        ...pending.map((run) => run()),
      ])
      const body = new XMLSerializer().serializeToString(root)
      return (
        `<svg xmlns="${SVG}" width="${output.width}" height="${output.height}" ` +
        `viewBox="${region.x} ${region.y} ${region.width} ${region.height}" preserveAspectRatio="none">` +
        `<style>${xmlText(fonts + pseudoRules.join(''))}</style>` +
        `<foreignObject x="0" y="0" width="${viewport.width}" height="${viewport.height}">` +
        `<div xmlns="${XHTML}" style="position:relative;width:100%;height:100%;overflow:hidden;background:${background}">` +
        `${body}</div></foreignObject></svg>`
      )
    },
  }
}

/** The element's own transforms as one matrix. */
export function transformOf(
  cs: Pick<CSSStyleDeclaration, 'rotate' | 'scale' | 'transform'>,
): DOMMatrix {
  const parts: string[] = []
  if (cs.rotate && cs.rotate !== 'none') {
    const words = cs.rotate.split(' ')
    const angle = words.pop()!
    const axis =
      words.length === 3
        ? words.join()
        : {x: '1,0,0', y: '0,1,0'}[words[0]] ?? '0,0,1'
    parts.push(`rotate3d(${axis},${angle})`)
  }
  if (cs.scale && cs.scale !== 'none') {
    const [x, y = x, z = '1'] = cs.scale.split(' ')
    parts.push(`scale3d(${x},${y},${z})`)
  }
  if (cs.transform && cs.transform !== 'none') parts.push(cs.transform)
  return new DOMMatrix(parts.join(' '))
}

/**
 * Whether the element is turned away from the viewer. A redrawn image ignores
 * `backface-visibility`, so those are left out by hand.
 */
function facesAway(el: Element): boolean {
  let matrix = transformOf(getComputedStyle(el))
  for (let up = parentOf(el); up; up = parentOf(up)) {
    const cs = getComputedStyle(up)
    if (cs.transformStyle !== 'preserve-3d') break
    matrix = transformOf(cs).multiply(matrix)
  }
  return matrix.inverse().m33 < 0
}

/** The parent as drawn, out of shadow roots. */
export function parentOf(el: Element): Element | null {
  if (el.parentElement) return el.parentElement
  const root = el.getRootNode()
  return root instanceof ShadowRoot ? root.host : null
}

/** The window without its scrollbars. */
export function viewportSize(): {width: number; height: number} {
  const {clientWidth, clientHeight} = document.documentElement
  return {
    width: Math.min(window.innerWidth, clientWidth || Infinity),
    height: Math.min(window.innerHeight, clientHeight || Infinity),
  }
}

/** The colour behind everything: the root's or body's, which fill the window. */
export function pageBackground(): string {
  for (const el of [document.documentElement, document.body]) {
    const colour = el && getComputedStyle(el).backgroundColor
    if (colour && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(colour)) {
      return colour
    }
  }
  const scheme = getComputedStyle(document.documentElement).colorScheme ?? ''
  return scheme.includes('dark') && !scheme.includes('light')
    ? '#121212'
    : '#fff'
}

type FontFaceSource = {rule: CSSFontFaceRule; base: string}

function fontFaceRules(): FontFaceSource[] {
  const out: FontFaceSource[] = []
  const fromSheet = (sheet: CSSStyleSheet) => {
    try {
      fromRules(sheet.cssRules, sheet.href ?? document.baseURI)
    } catch {
      // A stylesheet from another origin can't be read.
    }
  }
  const fromRules = (rules: CSSRuleList, base: string) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSFontFaceRule) out.push({rule, base})
      else if (rule instanceof CSSImportRule) {
        if (rule.styleSheet) fromSheet(rule.styleSheet)
      } else if (rule instanceof CSSGroupingRule) {
        fromRules(rule.cssRules, base)
      }
    }
  }
  for (const sheet of Array.from(document.styleSheets)) fromSheet(sheet)
  for (const sheet of document.adoptedStyleSheets ?? []) fromSheet(sheet)
  return out
}

/** `@font-face` rules, with their files inlined, for the loaded fonts in use. */
async function inlineFonts(
  families: Set<string>,
  fetchDataUrl: CloneOptions['fetchDataUrl'],
  missing: Set<string>,
): Promise<string> {
  const fontFaces: FontFace[] = []
  document.fonts.forEach((face) => fontFaces.push(face))
  const loaded = fontFaces.filter(
    (f) => f.status === 'loaded' && families.has(unquoted(f.family)),
  )
  if (loaded.length === 0) return ''
  const rules = fontFaceRules()
  const css = await Promise.all(
    loaded.map(async (face) => {
      const family = unquoted(face.family)
      const match = rules.find(({rule: {style}}) => {
        const get = (name: string, fallback: string) =>
          (style.getPropertyValue(name).trim() || fallback).toLowerCase()
        return (
          unquoted(style.getPropertyValue('font-family')) === family &&
          sameWeight(get('font-weight', 'normal'), face.weight) &&
          get('font-style', 'normal') === face.style.toLowerCase() &&
          get('unicode-range', 'U+0-10FFFF') === face.unicodeRange.toLowerCase()
        )
      })
      const src = match?.rule.style.getPropertyValue('src') ?? ''
      const url = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(src)?.[1]
      const data = url && (await fetchDataUrl(new URL(url, match!.base).href))
      if (!data) {
        missing.add(`the font "${family}" (another one is shown)`)
        return ''
      }
      return (
        `@font-face{font-family:"${family}";font-weight:${face.weight};` +
        `font-style:${face.style};unicode-range:${face.unicodeRange};src:url("${data}")}`
      )
    }),
  )
  return css.join('')
}

function sameWeight(a: string, b: string): boolean {
  const number = (s: string) =>
    s.toLowerCase().replace('normal', '400').replace('bold', '700')
  return number(a) === number(b)
}
