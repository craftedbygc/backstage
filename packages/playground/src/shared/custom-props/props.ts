import {types} from '@unseenco/backstage'
import {hexToRgba} from '../../kit/props'

/**
 * The prop types of this demo. This half says what the values are, and runs on
 * the published page. The controls are in `editors/`, which only Studio needs.
 */

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const isFraction = (n: unknown): n is number =>
  typeof n === 'number' && n >= 0 && n <= 1

/** The part of a picture that every crop keeps in view. Fractions of its size. */
export type Point = {x: number; y: number}

export const focalPoint = (value: Point, image: Picture) =>
  types.custom<Point>('demo/focal-point', {
    default: value,
    sanitize: (json: any) =>
      isFraction(json?.x) && isFraction(json?.y)
        ? {x: json.x, y: json.y}
        : undefined,
    interpolate: (a, b, t) => ({x: mix(a.x, b.x, t), y: mix(a.y, b.y, t)}),
    format: '{x, y}, from 0 to 1. {x: 0, y: 0} is the top left of the photo',
    // The control shows the photo.
    editorOptions: image,
  })

export type Stop = {
  /** `#rrggbb` */
  color: string
  /** Where it is, from 0 to 1. */
  at: number
}

export const gradient = (value: Stop[]) =>
  types.custom<Stop[]>('demo/gradient', {
    default: value,
    sanitize: (json) =>
      Array.isArray(json) && json.length >= 2 && json.every(isStop)
        ? json.map(({color, at}) => ({color, at}))
        : undefined,
    // Stops blend one by one. With another number of them, it holds.
    interpolate: (a, b, t) =>
      a.length !== b.length
        ? a
        : a.map((stop, i) => ({
            color: mixHex(stop.color, b[i].color, t),
            at: mix(stop.at, b[i].at, t),
          })),
    format: '[{color: "#rrggbb", at: 0 to 1}, …], 2 or more, in order',
  })

const isStop = (json: any): json is Stop =>
  isFraction(json?.at) && /^#[0-9a-f]{6}$/i.test(json?.color)

export function mixHex(a: string, b: string, t: number): string {
  const channel = (hex: string, i: number) =>
    parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(mix(channel(a, i), channel(b, i), t))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

export const gradientCss = (stops: Stop[], angle: number) =>
  `linear-gradient(${angle}deg, ${stops
    .map(({color, at}) => `${color} ${at * 100}%`)
    .join(', ')})`

/** The fonts of the campaign, by the name people pick. */
export const campaignFonts = {
  Grotesk: "'Helvetica Neue', 'Segoe UI', Arial, sans-serif",
  Serif: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  Poster: "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif",
  Slab: "Rockwell, 'Roboto Slab', 'Courier New', serif",
  Mono: "ui-monospace, 'Cascadia Mono', Consolas, monospace",
  Script: "'Segoe Script', 'Snell Roundhand', cursive",
}
export type CampaignFont = keyof typeof campaignFonts

/** Text, with a menu of the campaign's fonts as its control. */
export const fontName = (value: CampaignFont) =>
  types.custom('demo/font', {
    extends: types.string(value),
    sanitize: (name) => (name in campaignFonts ? name : undefined),
    format: `one of ${Object.keys(campaignFonts).join(', ')}`,
    editorOptions: {fonts: campaignFonts},
  })

export const brand = {
  Paper: '#f4f1ea',
  Flare: '#ff5b2e',
  Corona: '#ffd3a1',
  Dusk: '#8f86ff',
  Night: '#0b0a0d',
}
export type BrandColour = keyof typeof brand

/** A colour that can only be one of the brand's. */
export const brandColour = (name: BrandColour) =>
  types.custom('demo/brand-colour', {
    extends: types.rgba(hexToRgba(brand[name])),
    sanitize: (value) =>
      Object.values(brand).some((hex) => isSameColour(value, hexToRgba(hex)))
        ? value
        : undefined,
    format: `{r, g, b, a} of one of ${Object.values(brand).join(', ')}`,
    editorOptions: {colours: brand},
  })

type Colour = {r: number; g: number; b: number; a: number}
export const isSameColour = (a: Colour, b: Colour) =>
  (['r', 'g', 'b', 'a'] as const).every((c) => Math.abs(a[c] - b[c]) < 0.003)

export type Picture = {
  src: string
  /** Width over height. */
  ratio: number
}

/**
 * CSS that fills a box with a picture and puts `focus` at `anchor` in it, or as
 * near as it can without leaving a gap.
 */
export function cropCss(
  picture: Picture,
  focus: Point,
  boxRatio: number,
  zoom = 1,
  anchor: Point = {x: 0.5, y: 0.5},
) {
  // In widths and heights of the box
  const width = Math.max(1, picture.ratio / boxRatio) * zoom
  const height = (width * boxRatio) / picture.ratio
  const place = (size: number, at: number, to: number) => {
    const start = Math.min(0, Math.max(1 - size, to - at * size))
    return size === 1 ? 0 : (start / (1 - size)) * 100
  }
  return {
    backgroundImage: `url("${picture.src}")`,
    backgroundSize: `${width * 100}% ${height * 100}%`,
    backgroundPosition: `${place(width, focus.x, anchor.x)}% ${place(height, focus.y, anchor.y)}%`,
  }
}
