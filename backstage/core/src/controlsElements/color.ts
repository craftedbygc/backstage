import {
  decorateRgba,
  formatAlphaSuffix,
  parseHexKeepingAlpha,
  rgb2hex,
  rgba2hex,
} from '@unseenco/backstage-shared/utils/color'
import type {Rgba} from '@unseenco/backstage-shared/utils/color'
import type {ControlField} from '@unseenco/backstage/controls'
import {clamp, ControlElement, el, labelOf, makeLabel} from './ControlElement'

/** Hue, saturation and value, each from 0 to 1. */
type Hsv = {h: number; s: number; v: number}

/** A control whose row opens more controls below it. */
export abstract class OpeningElement extends ControlElement {
  private close?: () => void

  /** The row, which shows and hides `content`. `shown` is what's in it. */
  protected buildRow(
    field: ControlField,
    content: HTMLElement,
    ...shown: HTMLElement[]
  ): {row: HTMLElement; opener: HTMLElement} {
    content.id = 'picker'
    const opener = el('button', {
      type: 'button',
      class: 'cover',
      'aria-controls': 'picker',
    })
    const toggle = (isOpen: boolean) => {
      content.hidden = !isOpen
      opener.setAttribute('aria-expanded', String(isOpen))
    }
    toggle(false)
    opener.onclick = () => {
      const isOpen = content.hidden
      // One at a time, or a panel gets long.
      const all = (this.getRootNode() as ParentNode).querySelectorAll('*')
      for (const other of Array.from(all)) {
        if (other instanceof OpeningElement) other.close?.()
      }
      toggle(isOpen)
    }
    this.close = () => toggle(false)
    content.onkeydown = (event) => {
      if (event.key !== 'Escape') return
      toggle(false)
      opener.focus()
    }
    const row = el(
      'div',
      {class: 'row', part: 'control'},
      opener,
      makeLabel(field),
      ...shown,
      this.resetButton(field),
    )
    return {row, opener}
  }
}

/** A colour, with a picker that opens below it. */
export class BsColor extends OpeningElement {
  protected accepts = (field: ControlField) => field.type === 'rgba'

  protected build(field: ControlField) {
    const label = labelOf(field)
    const picker = buildPicker(label, (rgba) => {
      field.set(rgba)
      show(rgba)
    })
    picker.element.setAttribute('part', 'picker')
    const text = el('span', {class: 'value hex', part: 'value'})
    const {row, opener} = this.buildRow(
      field,
      picker.element,
      text,
      el('span', {class: 'swatch', part: 'swatch'}),
    )
    this.root.append(row, picker.element)

    const show = (rgba: Rgba) => {
      row.style.setProperty('--_color', rgba2hex(rgba))
      const suffix = formatAlphaSuffix(rgba.a)
      const opaque = rgb2hex(rgba)
      text.textContent = suffix ? `${opaque} ${suffix}` : opaque
      opener.setAttribute('aria-label', `${label}, ${text.textContent}`)
    }
    return (rgba: Rgba) => {
      picker.show(rgba)
      show(rgba)
    }
  }
}

/** The square and the bars to pick a colour with. `onPick` gets each colour. */
export function buildPicker(label: string, onPick: (rgba: Rgba) => void) {
  let hsv: Hsv = {h: 0, s: 0, v: 0}
  let rgba: Rgba = {r: 0, g: 0, b: 0, a: 1}
  const pick = (change: Partial<Hsv & {a: number}>) => {
    const {a = rgba.a, ...rest} = change
    hsv = {...hsv, ...rest}
    rgba = decorateRgba({...hsvToRgb(hsv), a})
    onPick(rgba)
    update()
  }

  const thumb = el('span', {class: 'thumb'})
  const area = el(
    'div',
    {
      class: 'area',
      part: 'area',
      role: 'slider',
      tabindex: 0,
      'aria-label': `${label}, saturation and brightness`,
      'aria-valuemin': 0,
      'aria-valuemax': 100,
    },
    thumb,
  )
  area.onpointerdown = (event) => {
    if (event.button !== 0) return
    const pickAt = ({clientX, clientY}: PointerEvent) => {
      const box = area.getBoundingClientRect()
      pick({
        s: clamp((clientX - box.left) / box.width, 0, 1),
        v: 1 - clamp((clientY - box.top) / box.height, 0, 1),
      })
    }
    area.setPointerCapture(event.pointerId)
    area.onpointermove = pickAt
    area.onlostpointercapture = () => (area.onpointermove = null)
    pickAt(event)
  }
  area.onkeydown = (event) => {
    const by = event.shiftKey ? 0.1 : 0.01
    const [s, v] =
      {
        ArrowLeft: [-by, 0],
        ArrowRight: [by, 0],
        ArrowUp: [0, by],
        ArrowDown: [0, -by],
      }[event.key] ?? []
    if (s === undefined) return
    event.preventDefault()
    pick({s: step(hsv.s, s), v: step(hsv.v, v)})
  }

  const strip = (name: 'hue' | 'alpha', max: number, what: string) =>
    el('input', {
      type: 'range',
      class: `strip ${name}`,
      part: name,
      min: 0,
      max,
      step: 1,
      'aria-label': `${label}, ${what}`,
    })
  const hue = strip('hue', 360, 'hue')
  hue.oninput = () => pick({h: hue.valueAsNumber / 360})
  const alpha = strip('alpha', 100, 'opacity')
  alpha.oninput = () => pick({a: alpha.valueAsNumber / 100})

  const hex = el('input', {
    type: 'text',
    id: 'hex',
    class: 'hex',
    part: 'hex',
    autocomplete: 'off',
    spellcheck: 'false',
  })
  hex.onfocus = () => hex.select()
  hex.onchange = () => {
    const typed = parseHexKeepingAlpha(hex.value, rgba.a)
    if (typed) {
      show(decorateRgba(typed))
      onPick(typed)
    }
    hex.value = shortHex(rgba)
  }

  const element = el(
    'div',
    {class: 'picker'},
    area,
    hue,
    alpha,
    el(
      'div',
      {class: 'row text'},
      el('label', {class: 'label', for: 'hex'}, 'Hex'),
      hex,
    ),
  )

  const update = () => {
    const {h, s, v} = hsv
    element.style.setProperty('--_opaque', rgb2hex(rgba))
    element.style.setProperty('--_hue', `hsl(${h * 360} 100% 50%)`)
    thumb.style.left = `${s * 100}%`
    thumb.style.top = `${(1 - v) * 100}%`
    const [saturation, brightness] = [s, v].map((n) => Math.round(n * 100))
    area.setAttribute('aria-valuenow', String(saturation))
    area.setAttribute(
      'aria-valuetext',
      `Saturation ${saturation}%, brightness ${brightness}%`,
    )
    hue.value = String(h * 360)
    alpha.value = String(rgba.a * 100)
    alpha.setAttribute('aria-valuetext', `${Math.round(rgba.a * 100)}%`)
    const {activeElement} = element.getRootNode() as ShadowRoot
    if (activeElement !== hex) hex.value = shortHex(rgba)
  }
  const show = (color: Rgba) => {
    // Black and greys have no hue of their own: keep the one that was picked.
    if (rgb2hex(color) !== rgb2hex(hsvToRgb(hsv))) hsv = rgbToHsv(color, hsv)
    rgba = color
    update()
  }
  return {element, show}
}

/** Rounded, so that steps down end at 0 and not a hair above it. */
const step = (from: number, by: number) =>
  clamp(Number((from + by).toFixed(4)), 0, 1)

const shortHex = (rgba: Rgba) => rgba2hex(rgba, {removeAlphaIfOpaque: true})

export function hsvToRgb({h, s, v}: Hsv): Rgba {
  const channel = (n: number) => {
    const k = (n + h * 6) % 6
    return v - v * s * clamp(Math.min(k, 4 - k), 0, 1)
  }
  return {r: channel(5), g: channel(3), b: channel(1), a: 1}
}

/** `previous` has the hue of a grey, and the saturation of black. */
export function rgbToHsv({r, g, b}: Rgba, previous: Hsv): Hsv {
  const v = Math.max(r, g, b)
  const chroma = v - Math.min(r, g, b)
  if (v === 0) return {...previous, v}
  if (chroma === 0) return {...previous, s: 0, v}
  const sector =
    v === r
      ? (g - b) / chroma
      : v === g
        ? 2 + (b - r) / chroma
        : 4 + (r - g) / chroma
  return {h: ((sector + 6) % 6) / 6, s: chroma / v, v}
}
