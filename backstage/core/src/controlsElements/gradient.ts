import {
  addStop,
  addStopBeside,
  changeStop,
  placeAfterKey,
  removeStop,
} from '@unseenco/backstage-shared/gradients/editGradient'
import type {GradientSelection} from '@unseenco/backstage-shared/gradients/editGradient'
import type {Gradient} from '@unseenco/backstage-shared/gradients/gradient'
import type {ControlField} from '@unseenco/backstage/controls'
import {buildPicker, OpeningElement} from './color'
import {el, labelOf} from './ControlElement'

/** A gradient, with a bar of stops to drag and a picker that open below it. */
export class BsGradient extends OpeningElement {
  protected accepts = (field: ControlField) => field.type === 'gradient'

  protected build(field: ControlField) {
    const label = labelOf(field)
    let now: GradientSelection = {stops: field.value, index: 0}

    const edit = (next: GradientSelection) => {
      now = next
      field.set(now.stops)
      show()
    }

    const bar = el('div', {class: 'stops', part: 'stops'})
    const handles = () => Array.from(bar.children) as HTMLElement[]
    const makeHandle = () => {
      const handle = el('div', {
        class: 'stop',
        part: 'stop',
        role: 'slider',
        tabindex: 0,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
      })
      handle.onfocus = () => {
        now.index = handles().indexOf(handle)
        show()
      }
      return handle
    }
    bar.onpointerdown = (event) => {
      if (event.button !== 0) return
      const {left, width} = bar.getBoundingClientRect()
      const pressed = handles().indexOf(event.target as HTMLElement)
      if (pressed === -1) {
        edit(addStop(now.stops, (event.clientX - left) / width))
      } else {
        now.index = pressed
      }
      // The browser would give the focus to what was pressed.
      event.preventDefault()
      handles()[now.index].focus()

      // From where it started, so that the others go back when it has passed.
      const start = now
      const startAt = start.stops[start.index].at
      bar.setPointerCapture(event.pointerId)
      bar.onpointermove = ({clientX}) => {
        const at = startAt + (clientX - event.clientX) / width
        edit(changeStop(start, {at}))
        handles()[now.index].focus()
      }
      bar.onlostpointercapture = () => (bar.onpointermove = null)
    }
    bar.onkeydown = (event) => {
      const at = placeAfterKey(event, now.stops[now.index].at)
      if (at !== undefined) edit(changeStop(now, {at}))
      else if (event.key === 'Delete' || event.key === 'Backspace') {
        edit(removeStop(now))
      } else return
      event.preventDefault()
      handles()[now.index].focus()
    }

    const button = (name: string, change: () => GradientSelection) => {
      const element = el(
        'button',
        {type: 'button', class: 'action', part: name.toLowerCase()},
        name,
      )
      element.setAttribute('aria-label', `${name} a colour of ${label}`)
      element.onclick = () => edit(change())
      return element
    }
    const add = button('Add', () => addStopBeside(now))
    const remove = button('Remove', () => removeStop(now))

    const picker = buildPicker(label, (color) => edit(changeStop(now, {color})))
    const content = el(
      'div',
      {class: 'gradient', part: 'picker'},
      bar,
      el('div', {class: 'actions'}, add, remove),
      picker.element,
    )
    const {row, opener} = this.buildRow(
      field,
      content,
      el('span', {class: 'swatch wide', part: 'swatch'}),
    )
    this.root.append(row, content)

    const show = () => {
      const {stops, index} = now
      const css = `linear-gradient(90deg, ${stops})`
      row.style.setProperty('--_color', css)
      bar.style.setProperty('--_color', css)
      opener.setAttribute('aria-label', `${label}, ${stops.length} colours`)
      while (bar.children.length > stops.length) bar.lastChild!.remove()
      while (bar.children.length < stops.length) bar.append(makeHandle())
      handles().forEach((handle, i) => {
        const {color, at} = stops[i]
        const percent = `${Math.round(at * 100)}%`
        handle.style.left = `${at * 100}%`
        handle.style.setProperty('--_color', `${color}`)
        handle.toggleAttribute('data-selected', i === index)
        const name = `${label}, colour ${i + 1} of ${stops.length}`
        handle.setAttribute('aria-label', name)
        handle.setAttribute('aria-valuenow', String(Math.round(at * 100)))
        handle.setAttribute('aria-valuetext', `${color} at ${percent}`)
      })
      remove.disabled = stops.length <= 2
      picker.show(stops[index].color)
    }
    return (stops: Gradient) => {
      now = {stops, index: Math.min(now.index, stops.length - 1)}
      show()
    }
  }
}
