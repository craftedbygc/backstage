import {definePropEditor} from '@unseenco/backstage/studio'
import {cropCss} from '../props'
import type {Picture, Point} from '../props'
import {addStyle, onDrag} from './drag'

const css = `
.focal { display: flex; gap: 8px; align-items: flex-start; }
.focal-photo { position: relative; flex: none; width: 116px; overflow: hidden; border-radius: var(--studio-r-sm); background-size: cover; cursor: crosshair; touch-action: none; }
.focal-photo:focus-visible { outline: 1.5px solid var(--studio-accent-line); outline-offset: 1px; }
.focal-dot { position: absolute; width: 22px; height: 22px; margin: -11px; border: 1.5px solid #fff; border-radius: 50%; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(0, 0, 0, 0.35); pointer-events: none; }
.focal-dot::after { content: ''; position: absolute; inset: 8px; border-radius: 50%; background: #fff; }
.focal-crops { display: flex; flex: 1; flex-direction: column; gap: 6px; min-width: 0; }
.focal-crop { border-radius: var(--studio-r-sm); }
.focal-text { color: var(--studio-text-3); font: var(--studio-fs-mono) var(--studio-mono); }
`

/** The photo with a dot to drag, and what two crops then show of it. */
export const focalPointEditor = definePropEditor<Point, Picture>({
  type: 'demo/focal-point',
  layout: 'block',
  mount({node, prop, options, signal}) {
    const picture = {src: '', ratio: 1, ...options}
    addStyle(node, css)
    node.insertAdjacentHTML(
      'beforeend',
      `<div class="focal">
        <div class="focal-photo" tabindex="0" role="application" aria-label="Focal point: drag, or use the arrow keys"><div class="focal-dot"></div></div>
        <div class="focal-crops">
          <div class="focal-crop" style="aspect-ratio: 16 / 9"></div>
          <div class="focal-crop" style="aspect-ratio: 16 / 5"></div>
          <div class="focal-text"></div>
        </div>
      </div>`,
    )
    const photo = node.querySelector<HTMLElement>('.focal-photo')!
    const dot = node.querySelector<HTMLElement>('.focal-dot')!
    const text = node.querySelector<HTMLElement>('.focal-text')!
    const crops = node.querySelectorAll<HTMLElement>('.focal-crop')
    photo.style.aspectRatio = String(picture.ratio)
    photo.style.backgroundImage = `url("${picture.src}")`

    let point = prop.value
    onDrag(photo, photo, signal, {
      move: (x, y) => prop.scrub((point = {x, y})),
      end: () => prop.set(point),
      cancel: () => prop.discard(),
    })
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    photo.addEventListener(
      'keydown',
      (event) => {
        const arrow = arrows[event.key]
        if (!arrow) return
        event.preventDefault() // Studio leaves the key alone too
        const step = event.shiftKey ? 0.1 : 0.01
        const [x, y] = [prop.value.x, prop.value.y].map((n, i) =>
          Math.min(1, Math.max(0, n + arrow[i] * step)),
        )
        prop.set({x, y})
      },
      {signal},
    )

    prop.onChange(
      ({value, mixed}) => {
        dot.style.left = `${value.x * 100}%`
        dot.style.top = `${value.y * 100}%`
        dot.style.opacity = mixed ? '0.4' : ''
        text.textContent = mixed
          ? 'Mixed'
          : [value.x, value.y].map((n) => `${Math.round(n * 100)}%`).join(' ')
        const ratios = [16 / 9, 16 / 5]
        crops.forEach((crop, i) =>
          Object.assign(crop.style, cropCss(picture, value, ratios[i])),
        )
      },
      {signal},
    )
  },
})
