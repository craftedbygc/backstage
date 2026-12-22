export const speakers = [
  {name: 'Tone 1', price: '£149', x: -330, width: 158, height: 206},
  {name: 'Tone 3', price: '£249', x: -40, width: 204, height: 292},
  {name: 'Tone 5', price: '£429', x: 292, width: 268, height: 356},
]

export const tagMarkup = (name: string, price: string) =>
  `<span class="name">${name}</span><span class="price">${price}</span>`

export const speakerMarkup = `
<span class="shadow"></span>
<span class="body">
  <span class="grille"><i></i><i></i></span>
  <span class="drivers"><i></i><i></i><i></i><i></i></span>
  <span class="shade"></span>
  <span class="gloss"></span>
</span>
<span class="top"><span class="dial"></span></span>
<span class="led"></span>
`

export const backdrop = `
<div class="wall"></div>
<div class="floor"></div>
`

/**
 * A mask of holes punched in a sheet that is then rolled into a cylinder: they
 * narrow towards the sides, and the rows bow like the lid does.
 */
export function perforate(width: number, height: number, radius: number) {
  const canvas = document.createElement('canvas')
  const density = 3
  canvas.width = width * density
  canvas.height = height * density
  const ctx = canvas.getContext('2d')!
  ctx.scale(density, density)
  const half = width / 2
  const bow = width * 0.12
  const pitch = 5.2
  const columns = Math.floor((Math.PI * half) / pitch)
  for (let row = 0; row * pitch * 0.87 < height + bow; row++) {
    for (let column = 0; column < columns; column++) {
      const angle =
        ((column + (row % 2) / 2 + 0.25) / columns) * Math.PI - Math.PI / 2
      const x = half + Math.sin(angle) * half
      const y = row * pitch * 0.87 - bow * (1 - Math.cos(angle))
      ctx.beginPath()
      ctx.ellipse(x, y, radius * Math.cos(angle), radius, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return `url(${canvas.toDataURL()})`
}

/* Every surface is mixed from the one --finish colour, so the room follows. */
export const css = `
.pg-shell { background: #ddd; }
.wall {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 60% var(--wall-glow-h, 62%) at calc(50% + var(--light) * 34%) var(--wall-glow-y, 30%), color-mix(in oklab, var(--finish) calc(var(--wall-glow-mix, 24) * 1%), var(--wall-glow, #fff)), transparent 75%),
    color-mix(in oklab, var(--finish) calc(var(--wall-mix, 52) * 1%), var(--wall-base, #dcd9d4));
}
.floor {
  position: absolute;
  inset: 0;
  background: linear-gradient(transparent var(--horizon, 50%), color-mix(in oklab, var(--finish) calc(var(--floor-mix, 62) * 1%), var(--floor-base, #b9b5ae)) calc(var(--horizon, 50%) + var(--floor-fade, 26) * 1%));
  opacity: var(--floor-opacity, 0.75);
}
.site {
  position: absolute;
  inset: 0;
  padding: clamp(12px, 3.4cqh, 34px) clamp(18px, 3cqw, 48px);
  color: color-mix(in oklab, var(--finish) 22%, #0d0c0b);
  pointer-events: none;
}
.site h2 { margin: 0; font-size: calc(clamp(20px, 3.6cqw, 58px) * var(--size, 1)); }
.site p { margin: 0.5em 0 0; max-width: calc(var(--width, 26) * 1ch); font-family: var(--pg-font); font-size: calc(clamp(12px, 1.4cqw, 19px) * var(--size, 1)); }

.speaker {
  position: absolute;
  left: 50%;
  bottom: 46px;
  width: var(--w);
  height: var(--h);
  margin-left: calc(var(--w) / -2);
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
  transform: translateX(var(--x)) translateY(calc(var(--y, 0) * -1px)) rotate(calc(var(--rotate, 0) * 1deg)) scale(var(--scale));
  opacity: var(--opacity, 1);
  transform-origin: 50% 100%;
}
.speaker > * { position: absolute; pointer-events: none; }
.shadow {
  left: calc(-8% - var(--light) * 26%);
  right: calc(-8% + var(--light) * 26%);
  bottom: -20px;
  height: 44px;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(20 12 8 / var(--shadow, 0.62)), transparent);
  opacity: calc(1 - var(--lift) / 130);
  filter: blur(calc(3px + var(--lift) * 0.12px));
}
.body {
  inset: calc(var(--w) * var(--lid, 0.11)) 0 0;
  overflow: hidden;
  border-radius: 0 0 calc(var(--w) * var(--radius, 0.5)) calc(var(--w) * var(--radius, 0.5)) / 0 0 calc(var(--w) * 0.12) calc(var(--w) * 0.12);
  background: var(--finish);
  transform: translateY(calc(var(--lift) * -1px));
}
.body > * { position: absolute; inset: 0; }
/* Perforated metal. The second layer has wider holes, and comes in with the volume. */
.grille {
  bottom: 13% !important;
  overflow: hidden;
  border-radius: 0 0 50% 50% / 0 0 calc(var(--w) * 0.12) calc(var(--w) * 0.12);
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.4), 0 2px 0 rgba(255, 255, 255, 0.35);
}
.grille i {
  position: absolute;
  inset: 0;
  background: color-mix(in oklab, var(--finish) calc(var(--grille-mix, 16) * 1%), var(--grille, #000));
  mask: var(--holes) 0 0 / 100% 100%;
}
.drivers {
  top: calc(var(--w) * 0.1) !important;
  bottom: 13% !important;
  container-type: size;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: space-evenly;
}
.drivers i {
  height: min(calc(var(--driver-size, 50) * 1cqw), calc(100cqh / var(--driver-count, 1) - 4px));
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in oklab, var(--cone, #26262a) 55%, #fff) 0 14%, var(--cone, #26262a) 16% 56%, color-mix(in oklab, var(--cone, #26262a) 40%, #000) 58% 64%, var(--trim, #fff) 65% 69%, transparent 70%);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.45);
}
.grille i + i { mask-image: var(--wide-holes); opacity: calc(var(--volume) * 1.2); }
/* The turn of the cylinder, lit from wherever the light is. */
.shade {
  background: linear-gradient(90deg,
    rgba(0, 0, 0, calc((0.52 + var(--light) * 0.3) * var(--depth, 1))) 0%,
    rgba(0, 0, 0, 0.02) calc(38% + var(--light) * 24%),
    rgba(0, 0, 0, 0.02) calc(56% + var(--light) * 24%),
    rgba(0, 0, 0, calc((0.52 - var(--light) * 0.3) * var(--depth, 1))) 100%);
}
.gloss {
  opacity: var(--gloss);
  background: linear-gradient(90deg,
    transparent calc(34% + var(--light) * 27%),
    rgba(255, 255, 255, 0.85) calc(44% + var(--light) * 27%),
    rgba(255, 255, 255, 0.35) calc(48% + var(--light) * 27%),
    transparent calc(60% + var(--light) * 27%));
}
.top {
  left: 0;
  right: 0;
  top: 0;
  height: calc(var(--w) * 0.24);
  border-radius: 50%;
  background: linear-gradient(calc(90deg + var(--light) * 60deg), color-mix(in oklab, var(--finish) 70%, #000), color-mix(in oklab, var(--finish) 55%, #fff) 60%, color-mix(in oklab, var(--finish) 88%, #000));
  box-shadow: 0 1px 0 rgba(255, 255, 255, 0.5) inset, 0 -1px 1px rgba(0, 0, 0, 0.25) inset;
  transform: translateY(calc(var(--lift) * -1px));
}
.dial {
  position: absolute;
  inset: 13% 14%;
  border-radius: 50%;
  background: linear-gradient(calc(270deg + var(--light) * 60deg), color-mix(in oklab, var(--finish) 74%, #000), color-mix(in oklab, var(--finish) 66%, #fff) 62%, color-mix(in oklab, var(--finish) 90%, #000));
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.45) inset, 0 -1px 0 rgba(255, 255, 255, 0.4) inset, 0 1px 0 rgba(255, 255, 255, 0.35);
}
/* A ring of light on the lid that opens with the volume. */
.dial::after {
  content: '';
  position: absolute;
  inset: calc(40% - var(--volume) * 14%);
  border-radius: 50%;
  border: 1.5px solid var(--trim, #fff);
  opacity: calc(0.25 + var(--volume) * 0.7);
}
.led {
  left: 50%;
  bottom: calc(5% + var(--lift) * 1px);
  width: 5px;
  height: 5px;
  margin-left: -2.5px;
  border-radius: 50%;
  background: var(--led, #fff);
  box-shadow: 0 0 calc(4px + var(--volume) * 12px) 1px var(--led, #fff);
  opacity: calc(0.35 + var(--volume) * 0.65);
}
.tag {
  position: absolute;
  left: 50%;
  bottom: 0;
  display: flex;
  gap: 8px;
  color: color-mix(in oklab, var(--finish) 22%, #0d0c0b);
  font-family: var(--pg-font);
  transform: translateX(calc(var(--x) - 50%));
}
.tag .name, .tag .price { font-size: calc(14px * var(--size, 1)); }
.tag .price { opacity: 0.6; }
.speaker[data-selected] .body, .speaker[data-selected] .top { outline: 2px solid #fff; outline-offset: 3px; }
.speaker:focus-visible { outline: 2px solid #111; outline-offset: 8px; border-radius: 12px; }
`
