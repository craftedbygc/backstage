import {
  formatAlphaSuffix,
  rgb2hex,
  rgba2hex,
} from '@unseenco/backstage-shared/utils/color'
import type {Rgba} from '@unseenco/backstage-shared/utils/color'
import type {ControlField} from '@unseenco/backstage/controls'
import {clamp, ControlElement, el, labelOf, makeLabel} from './ControlElement'

/** Hue, saturation and value, each from 0 to 1. */
type Hsv = {h: number; s: number; v: number}

/** A colour, with a picker that opens below it. */
export class BsColor extends ControlElement {
  protected accepts = (field: ControlField) => field.type === 'rgba'

  protected build(field: ControlField) {
    const label = labelOf(field)
    let hsv: Hsv = {h: 0, s: 0, v: 0}
    let rgba: Rgba = field.value
    const pick = (change: Partial<Hsv & {a: number}>) => {
      const {a = rgba.a, ...rest} = change
      hsv = {...hsv, ...rest}
      rgba = {...hsvToRgb(hsv), a}
      field.set(rgba)
      show()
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
    const commit = () => {
      field.set(hex.value)
      follow(field.value)
      hex.value = shortHex(rgba)
    }
    hex.onchange = commit

    const picker = el(
      'div',
      {class: 'picker', part: 'picker', hidden: '', id: 'picker'},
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
    const opener = el('button', {
      type: 'button',
      class: 'cover',
      'aria-expanded': 'false',
      'aria-controls': 'picker',
    })
    const toggle = (isOpen: boolean) => {
      picker.hidden = !isOpen
      opener.setAttribute('aria-expanded', String(isOpen))
    }
    opener.onclick = () => {
      const isOpen = picker.hidden
      // One at a time, or a panel gets long.
      const all = (this.getRootNode() as ParentNode).querySelectorAll<BsColor>(
        this.localName,
      )
      for (const other of Array.from(all)) other.close?.()
      toggle(isOpen)
    }
    this.close = () => toggle(false)
    picker.onkeydown = (event) => {
      if (event.key !== 'Escape') return
      toggle(false)
      opener.focus()
    }

    const shown = el('span', {class: 'value hex', part: 'value'})
    this.root.append(
      el(
        'div',
        {class: 'row', part: 'control'},
        opener,
        makeLabel(field),
        shown,
        el('span', {class: 'swatch', part: 'swatch'}),
        this.resetButton(field),
      ),
      picker,
    )

    const show = () => {
      const opaque = rgb2hex(rgba)
      const {h, s, v} = hsv
      this.setColors({
        color: rgba2hex(rgba),
        opaque,
        hue: `hsl(${h * 360} 100% 50%)`,
      })
      const suffix = formatAlphaSuffix(rgba.a)
      shown.textContent = suffix ? `${opaque} ${suffix}` : opaque
      opener.setAttribute('aria-label', `${label}, ${shown.textContent}`)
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
      if (this.root.activeElement !== hex) hex.value = shortHex(rgba)
    }
    const follow = (value: Rgba) => {
      // Black and greys have no hue of their own: keep the one that was picked.
      if (rgb2hex(value) !== rgb2hex(hsvToRgb(hsv))) hsv = rgbToHsv(value, hsv)
      rgba = value
      show()
    }
    return follow
  }

  private close?: () => void

  private setColors(colors: Record<string, string>) {
    for (const part of Array.from(this.root.children)) {
      if (!(part instanceof HTMLElement)) continue
      for (const [name, value] of Object.entries(colors)) {
        part.style.setProperty(`--_${name}`, value)
      }
    }
  }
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
