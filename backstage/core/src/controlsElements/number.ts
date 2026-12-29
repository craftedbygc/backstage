import type {ControlField} from '@unseenco/backstage/controls'
import {icons} from './styles'
import {clamp, ControlElement, el, labelOf, makeLabel} from './ControlElement'

const DEGREES = 180 / Math.PI

/** Room for numbers up to `12.34`, so that most of them line up. */
const MIN_CHARS = 5

/** Rounds off what adding up steps leaves behind, such as 0.30000000000000004. */
const tidy = (value: number) => Number(value.toPrecision(12))

/**
 * A number: a slider if it has a range, or else a label to drag. Both have a
 * field to type in.
 */
export class BsNumber extends ControlElement {
  protected accepts = (field: ControlField) => field.type === 'number'

  protected build(field: ControlField) {
    const {range, precision = 3} = field
    // What is shown and typed is in degrees, if the prop says so.
    const unit = field.display === 'degrees' ? DEGREES : 1
    /** The value without the visitor's change, which a slider should reach. */
    let original = (
      field.isSet && !field.isOverridden ? field.default : field.value
    ) as number

    const smallest = 10 ** -precision
    const step = tidy(field.step! * unit)
    const [min, max] = range
      ? range.map((end) => end * unit)
      : [-Infinity, Infinity]
    /** The project's own step, or else one that suits how far there is to go. */
    const stepFor = (span: number) =>
      Math.abs(step - smallest) > smallest / 100
        ? step
        : Math.max(step, 10 ** Math.floor(Math.log10(span / 100)))
    const stepNow = () =>
      stepFor(range ? max - min : 100 * smallestDrag(field.value * unit))
    // More decimals than a slider has steps for would only flicker.
    const decimals = range
      ? Math.min(precision, decimalsOf(stepNow()))
      : precision
    const format = (value: number) =>
      String(Number((value * unit).toFixed(decimals)))

    /**
     * Sets a value in the unit shown, on a step. The original value pulls in
     * what's nearer than `pull`, so that dragging can get back to it.
     */
    const setOnStep = (value: number, by: number, pull = 0) => {
      const from = range ? min : 0
      const near = tidy(from + Math.round((value - from) / by) * by)
      const isOriginal =
        Math.abs(value - original * unit) <= Math.max(by / 2, pull)
      field.set(
        isOriginal && !field.isSequenced
          ? original
          : clamp(near, min, max) / unit,
      )
    }
    const nudge = (event: KeyboardEvent) => {
      const isUp = event.key === 'ArrowUp'
      const direction = {
        ArrowRight: 1,
        ArrowUp: 1,
        ArrowLeft: -1,
        ArrowDown: -1,
      }[event.key]
      if (!direction) return
      const isInText = event.target === input
      if (isInText && !isUp && event.key !== 'ArrowDown') return
      event.preventDefault()
      if (isInText) commit()
      const by = direction * stepNow() * (event.shiftKey ? 10 : 1)
      field.set(clamp(tidy(field.value * unit + by), min, max) / unit)
      if (isInText) input.value = format(field.value)
    }

    const input = el('input', {
      type: 'text',
      part: 'number',
      // The decimal keypad of a phone may have no minus.
      inputmode: range && range[0] >= 0 ? 'decimal' : 'text',
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-label': range ? `${labelOf(field)}, number` : labelOf(field),
    })
    const isTyping = () => this.root.activeElement === input && isEdited
    let isEdited = false
    const commit = () => {
      if (isEdited && input.value.trim() !== '') {
        field.set(Number(input.value.replace(',', '.')) / unit)
      }
      isEdited = false
      input.value = format(field.value)
    }
    input.onfocus = () => input.select()
    input.oninput = () => (isEdited = true)
    input.onblur = commit
    input.onkeydown = (event) => {
      if (event.key === 'Enter') {
        commit()
        input.select()
      } else if (event.key === 'Escape' && isEdited) {
        isEdited = false
        input.value = format(field.value)
        input.select()
      } else nudge(event)
    }

    const row = el('div', {class: 'row', part: 'control'})
    const number = el(
      'label',
      {class: 'number', part: 'value'},
      input,
      ...(unit === DEGREES ? [el('span', {class: 'unit'}, '°')] : []),
      this.resetButton(field),
    )
    this.root.append(el('div', {class: 'numbers'}, row, number))

    const slider = el('input', {
      type: 'range',
      class: 'cover',
      step: 'any',
      'aria-label': labelOf(field),
    })
    slider.oninput = () => setOnStep(slider.valueAsNumber, stepNow())
    slider.onkeydown = nudge

    // The slider itself would take a touch that means to scroll the panel.
    const grip = el('div', {class: 'cover grip'})
    grip.onpointerdown = (down) => {
      if (down.button !== 0) return
      const isTouch = down.pointerType === 'touch'
      const isRtl = getComputedStyle(grip).direction === 'rtl'
      const box = grip.getBoundingClientRect()
      const by = stepNow()
      const {isSet, value} = field
      const perPixel = range ? (max - min) / box.width : by
      const jumpTo = ({clientX}: PointerEvent) => {
        const part = (clientX - box.left) / box.width
        setOnStep(
          min + (isRtl ? 1 - part : part) * (max - min),
          by,
          2 * perPixel,
        )
      }
      if (range && !isTouch) {
        jumpTo(down)
        // `focusVisible` is newer than TypeScript's own types.
        const quietly = {preventScroll: true, focusVisible: false}
        slider.focus(quietly)
        down.preventDefault()
      }

      let hasMoved = false
      grip.setPointerCapture(down.pointerId)
      grip.onpointermove = (move) => {
        const pixels = (move.clientX - down.clientX) * (isRtl ? -1 : 1)
        hasMoved ||= Math.abs(pixels) > 3
        if (range && !isTouch) jumpTo(move)
        else if (hasMoved) {
          const faster = !range && move.shiftKey ? 10 : 1
          setOnStep(value * unit + pixels * perPixel * faster, by, perPixel)
        }
      }
      grip.onpointerup = (up) => {
        if (hasMoved) return
        if (!range) input.focus()
        else if (isTouch) jumpTo(up)
      }
      // It was a scroll after all.
      grip.onpointercancel = () => {
        if (isSet) field.set(value)
        else field.reset()
      }
      grip.onlostpointercapture = () => {
        grip.onpointermove = grip.onpointerup = grip.onpointercancel = null
      }
    }

    if (range) {
      slider.min = String(min)
      slider.max = String(max)
      row.append(el('div', {class: 'fill', part: 'fill'}), slider, grip)
      row.append(makeLabel(field))
    } else {
      const drag = el('span', {class: 'drag'})
      drag.innerHTML = icons.drag
      row.append(grip, makeLabel(field), drag)
    }
    const longest = range
      ? Math.max(...[min, max].map((end) => end.toFixed(decimals).length))
      : 0

    return (value: number) => {
      if (!field.isSet) original = value
      slider.value = String(value * unit)
      slider.setAttribute('aria-valuetext', format(value))
      const part = range && max > min ? (value * unit - min) / (max - min) : 0
      row.style.setProperty('--_fill', String(clamp(part, 0, 1)))
      if (!isTyping()) input.value = format(value)
      const chars = Math.max(MIN_CHARS, longest, input.value.length)
      number.style.setProperty('--_chars', String(chars))
    }
  }
}

const decimalsOf = (step: number) => {
  let decimals = 0
  while (Math.abs(step - Number(step.toFixed(decimals))) > 1e-9) decimals++
  return decimals
}

/** How far a pixel drags a number without a range: about 1% of its size. */
const smallestDrag = (value: number) =>
  10 ** Math.floor(Math.log10(Math.max(1, Math.abs(value))) - 2)
