import type {ISheet} from '@unseenco/backstage'
import {types} from '@unseenco/backstage'
import type {DemoShell} from './demoShell'

/**
 * Prop groups that mean the same in every demo. An AI agent edits a demo
 * through its props alone, so a shared vocabulary lets it restyle one it has
 * never seen: `size`, `weight` and `color` always do what they did in the last.
 *
 * Every default leaves the demo as it was designed.
 */

/** A number with a range that says how far it is worth going. */
export function num(value: number, min: number, max: number, label?: string) {
  return types.number(value, {
    range: [min, max],
    ...(label && {label}),
    ...(max - min <= 20 && {nudgeMultiplier: 0.01}),
  })
}

/** `#rrggbb` as the `{r, g, b, a}` that colour props hold. */
export const hexToRgba = (hex: string, a = 1) => ({
  r: parseInt(hex.slice(1, 3), 16) / 255,
  g: parseInt(hex.slice(3, 5), 16) / 255,
  b: parseInt(hex.slice(5, 7), 16) / 255,
  a,
})

export const colour = (hex: string, alpha = 1, label?: string) =>
  types.rgba(hexToRgba(hex, alpha), {...(label && {label})})

/** The CSS behind each choice of a `font` prop. */
export const fonts = {
  sans: 'var(--pg-font)',
  serif: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  slab: "Rockwell, 'Roboto Slab', 'Courier New', serif",
  mono: 'var(--pg-mono)',
  condensed: "'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', sans-serif",
  rounded: "ui-rounded, 'Arial Rounded MT Bold', 'Varela Round', sans-serif",
  poster: "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif",
}
export type FontName = keyof typeof fonts

const fontProp = (value: FontName = 'sans') =>
  types.stringLiteral(value, {
    sans: 'Sans',
    serif: 'Serif',
    slab: 'Slab',
    mono: 'Mono',
    condensed: 'Condensed',
    rounded: 'Rounded',
    poster: 'Poster',
  })

/** Where a piece of the page is, on top of where the layout puts it. */
export const placeProps = () => ({
  x: num(0, -100, 100),
  y: num(0, -100, 100),
  scale: num(1, 0, 4),
  rotate: num(0, -180, 180),
  opacity: num(1, 0, 1),
  blur: num(0, 0, 40),
})

type PlaceValues = {
  x: number
  y: number
  rotate: number
  opacity: number
  blur: number
  scale?: number
}

/**
 * Sets the separate `translate`, `rotate` and `scale` properties, so a
 * `transform` in the demo's CSS still works. `x` and `y` are percent of the
 * stage, or pixels (`unit: 'px'`) inside `shell.addFrame()`.
 */
export function applyPlace(
  element: HTMLElement,
  v: PlaceValues,
  {unit = 'cq'}: {unit?: 'cq' | 'px'} = {},
) {
  const [w, h] = unit === 'px' ? ['px', 'px'] : ['cqw', 'cqh']
  const {style} = element
  style.translate = v.x || v.y ? `${v.x}${w} ${v.y}${h}` : ''
  style.rotate = v.rotate ? `${v.rotate}deg` : ''
  style.scale = v.scale === undefined || v.scale === 1 ? '' : String(v.scale)
  style.opacity = v.opacity === 1 ? '' : String(v.opacity)
  style.filter = v.blur ? `blur(${v.blur}px)` : ''
}

type TextDesign = {
  color: string
  /** Of `color`, for text that is a see-through white or black. */
  alpha?: number
  weight: number
  /** In em. */
  tracking?: number
  leading: number
  font?: FontName
  caps?: boolean
}

/** How text is set and where it is, for text that has its words elsewhere. */
export function textStyleProps(design: TextDesign) {
  const {scale: _, ...place} = placeProps()
  return {
    font: fontProp(design.font),
    size: num(1, 0.2, 5, 'size ×'),
    weight: types.number(design.weight, {range: [100, 900]}),
    tracking: num(design.tracking ?? 0, -0.2, 1),
    leading: num(design.leading, 0.6, 2.5),
    caps: types.boolean(design.caps ?? false),
    color: colour(design.color, design.alpha),
    ...place,
  }
}

/** A piece of text: what it says, how it is set and where it is. */
export const textProps = ({text, ...design}: TextDesign & {text: string}) => ({
  text: types.string(text),
  ...textStyleProps(design),
})

type TextStyleValues = Omit<PlaceValues, 'scale'> & {
  font: FontName
  size: number
  weight: number
  tracking: number
  leading: number
  caps: boolean
  color: {toString(): string}
}

/** Only the typeface settings, for text that is coloured and placed elsewhere. */
export const typeCss = (
  v: Pick<TextStyleValues, 'font' | 'weight' | 'tracking' | 'leading' | 'caps'>,
) => ({
  fontFamily: fonts[v.font],
  fontWeight: String(v.weight),
  letterSpacing: `${v.tracking}em`,
  lineHeight: String(v.leading),
  textTransform: v.caps ? 'uppercase' : 'none',
})

/**
 * The demo's CSS reads `--size`, usually as
 * `font-size: calc(clamp(…) * var(--size, 1))`.
 */
export function applyTextStyle(
  element: HTMLElement,
  v: TextStyleValues,
  opts?: {unit?: 'cq' | 'px'},
) {
  const {style} = element
  style.setProperty('--size', String(v.size))
  Object.assign(style, typeCss(v))
  style.color = v.color.toString()
  applyPlace(element, v, opts)
}

export function applyText(
  element: HTMLElement,
  v: TextStyleValues & {text: string},
  opts?: {unit?: 'cq' | 'px'},
) {
  if (element.textContent !== v.text) element.textContent = v.text
  applyTextStyle(element, v, opts)
}

/** Hands values to the demo's CSS. Colours print themselves. */
export function setVars(
  element: HTMLElement,
  vars: Record<`--${string}`, string | number | {toString(): string}>,
) {
  for (const [name, value] of Object.entries(vars)) {
    element.style.setProperty(name, String(value))
  }
}

const grain = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="240" height="240" filter="url(#n)"/></svg>',
)}")`

/**
 * `Page / Grade`: colour grading over the whole page, canvas and DOM alike.
 * It lies above the page and under the caption, and takes no pointer.
 */
export function addGrade(shell: DemoShell, sheet: ISheet) {
  const grade = sheet.object('Page / Grade', {
    brightness: num(1, 0, 3),
    contrast: num(1, 0, 3),
    saturation: num(1, 0, 3),
    hue: num(0, -180, 180, 'hue shift'),
    sepia: num(0, 0, 1),
    invert: num(0, 0, 1),
    blur: num(0, 0, 40),
    tint: types.compound({
      color: colour('#ff4a1c'),
      amount: num(0, 0, 1),
      blend: types.stringLiteral('color', {
        color: 'Color',
        multiply: 'Multiply',
        screen: 'Screen',
        overlay: 'Overlay',
        'soft-light': 'Soft light',
        difference: 'Difference',
        normal: 'Normal',
      }),
    }),
    vignette: num(0, 0, 1),
    grain: num(0, 0, 1),
  })

  // Each layer is only on the page while it does something: a backdrop filter
  // costs a full-screen pass even at its neutral values.
  // Any there already belong to a grade object that has been unloaded.
  shell.root.querySelectorAll('.pg-grade').forEach((old) => old.remove())
  const layer = (css: string) => {
    const element = document.createElement('div')
    element.className = 'pg-grade'
    element.style.cssText = `position:absolute;inset:0;z-index:4;pointer-events:none;${css}`
    shell.root.appendChild(element)
    return (on: boolean, values: Record<string, string>) => {
      element.style.display = on ? '' : 'none'
      if (on) Object.assign(element.style, values)
    }
  }
  const filter = layer('')
  const tint = layer('')
  const vignette = layer(
    'background:radial-gradient(ellipse at center, transparent 35%, #000 115%)',
  )
  const noise = layer(`background:${grain};mix-blend-mode:overlay`)

  grade.onValuesChange((v) => {
    const backdropFilter = [
      v.brightness !== 1 && `brightness(${v.brightness})`,
      v.contrast !== 1 && `contrast(${v.contrast})`,
      v.saturation !== 1 && `saturate(${v.saturation})`,
      v.hue !== 0 && `hue-rotate(${v.hue}deg)`,
      v.sepia !== 0 && `sepia(${v.sepia})`,
      v.invert !== 0 && `invert(${v.invert})`,
      v.blur !== 0 && `blur(${v.blur}px)`,
    ]
      .filter(Boolean)
      .join(' ')
    filter(backdropFilter !== '', {backdropFilter})
    tint(v.tint.amount > 0, {
      background: v.tint.color.toString(),
      opacity: String(v.tint.amount),
      mixBlendMode: v.tint.blend,
    })
    vignette(v.vignette > 0, {opacity: String(v.vignette)})
    noise(v.grain > 0, {opacity: String(v.grain)})
  })
  return grade
}
