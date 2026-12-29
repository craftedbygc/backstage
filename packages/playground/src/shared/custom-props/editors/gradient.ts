import {definePropEditor} from '@unseenco/backstage/studio'
import {mixHex} from '../props'
import type {Stop} from '../props'
import {addStyle, onDrag} from './drag'

const css = `
.stops-bar { height: 28px; border-radius: var(--studio-r-sm); cursor: copy; touch-action: none; }
.stops-handles { position: relative; height: 0; margin: 0 7px; }
.stops-handle { position: absolute; top: -21px; width: 14px; height: 14px; margin-left: -7px; padding: 0; border: 2px solid #fff; border-radius: 50%; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45); cursor: grab; touch-action: none; }
.stops-handle[aria-pressed='true'] { top: -23px; width: 18px; height: 18px; margin-left: -9px; }
.stops-handle:focus-visible { outline: 2px solid var(--studio-accent); outline-offset: 2px; }
.stops-row { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.stops-row input { width: 34px; height: 24px; padding: 0; border: 0; border-radius: var(--studio-r-sm); background: none; cursor: pointer; }
.stops-row output { flex: 1; color: var(--studio-text-2); font: var(--studio-fs-mono) var(--studio-mono); }
`

/** The colour a gradient has at a point of it. */
function colourAt(stops: Stop[], at: number): string {
  const next = stops.findIndex((stop) => stop.at >= at)
  if (next === -1) return stops[stops.length - 1].color
  if (next === 0) return stops[0].color
  const [a, b] = [stops[next - 1], stops[next]]
  return mixHex(a.color, b.color, (at - a.at) / (b.at - a.at || 1))
}

/** Drag a stop to move it, click the bar to add one. */
export const gradientEditor = definePropEditor<Stop[]>({
  type: 'demo/gradient',
  layout: 'block',
  mount({node, prop, signal}) {
    addStyle(node, css)
    node.insertAdjacentHTML(
      'beforeend',
      `<div class="stops">
        <div class="stops-bar" title="Click to add a stop"></div>
        <div class="stops-handles"></div>
        <div class="stops-row">
          <input type="color" aria-label="Colour of the stop">
          <output></output>
          <button type="button" class="bs-button" data-variant="quiet">Remove</button>
        </div>
      </div>`,
    )
    const bar = node.querySelector<HTMLElement>('.stops-bar')!
    const track = node.querySelector<HTMLElement>('.stops-handles')!
    const colour = node.querySelector('input')!
    const text = node.querySelector('output')!
    const remove = node.querySelector('button')!

    let selected = 0
    let edited = prop.value

    /** `stop` among `others`, in order. It stays the selected one. */
    const withStop = (others: Stop[], stop: Stop) => {
      edited = [...others, stop].sort((a, b) => a.at - b.at)
      selected = edited.indexOf(stop)
      return edited
    }

    const dragStop = (element: HTMLElement, pick: () => Stop) => {
      let others: Stop[] | undefined
      let color = ''
      onDrag(element, track, signal, {
        move(x) {
          if (!others) {
            const stop = pick()
            color = stop.color
            others = prop.value.filter((other) => other !== stop)
          }
          prop.scrub(withStop(others, {color, at: Math.round(x * 100) / 100}))
        },
        end() {
          others = undefined
          prop.set(edited)
        },
        cancel() {
          others = undefined
          prop.discard()
        },
      })
    }

    let pointerAt = 0
    bar.addEventListener(
      'pointerdown',
      (event) => {
        const {left, width} = track.getBoundingClientRect()
        pointerAt = Math.min(1, Math.max(0, (event.clientX - left) / width))
      },
      {signal, capture: true},
    )
    dragStop(bar, () => ({
      color: colourAt(prop.value, pointerAt),
      at: pointerAt,
    }))

    const addHandle = (index: number) => {
      const handle = document.createElement('button')
      handle.type = 'button'
      handle.className = 'stops-handle'
      handle.addEventListener('focus', () => select(index), {signal})
      handle.addEventListener(
        'keydown',
        (event) => {
          const direction = {ArrowLeft: -1, ArrowRight: 1}[event.key]
          if (direction) {
            event.preventDefault()
            const stop = prop.value[selected]
            const at = Math.min(1, Math.max(0, stop.at + direction / 100))
            const others = prop.value.filter((other) => other !== stop)
            prop.set(withStop(others, {...stop, at}))
            track.querySelectorAll('button')[selected]?.focus()
          } else if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault()
            removeSelected()
          }
        },
        {signal},
      )
      dragStop(handle, () => prop.value[(selected = index)])
      track.append(handle)
    }

    const select = (index: number) => {
      selected = index
      show()
    }
    const removeSelected = () => {
      if (prop.value.length <= 2) return
      const rest = prop.value.filter((_, i) => i !== selected)
      selected = Math.min(selected, rest.length - 1)
      prop.set(rest)
    }
    remove.onclick = removeSelected

    const recolour = () =>
      prop.value.map((stop, i) =>
        i === selected ? {...stop, color: colour.value} : stop,
      )
    colour.oninput = () => prop.scrub(recolour())
    colour.onchange = () => prop.set(recolour())

    const show = () => {
      const {value, mixed} = prop
      selected = Math.min(selected, value.length - 1)
      while (track.children.length > value.length) track.lastChild!.remove()
      while (track.children.length < value.length) {
        addHandle(track.children.length)
      }
      Array.from(track.children).forEach((handle, i) => {
        const {color, at} = value[i]
        const {style} = handle as HTMLElement
        style.left = `${at * 100}%`
        style.background = color
        handle.ariaLabel = `Stop at ${Math.round(at * 100)}%`
        handle.setAttribute('aria-pressed', String(i === selected))
      })
      // The ends are inset by half a handle
      const colours = value.map(
        ({color, at}) => `${color} calc(7px + (100% - 14px) * ${at})`,
      )
      bar.style.background = `linear-gradient(90deg, ${colours.join(', ')})`
      const stop = value[selected]
      colour.value = stop.color
      text.textContent = mixed
        ? 'Mixed'
        : `${stop.color} at ${Math.round(stop.at * 100)}%`
      remove.disabled = value.length <= 2
    }
    prop.onChange(show, {signal})
  },
})
