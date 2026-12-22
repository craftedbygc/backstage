export const speakers = [
  {name: 'Tone 1', price: '£149', x: -330, width: 158, height: 206},
  {name: 'Tone 3', price: '£249', x: -40, width: 204, height: 292},
  {name: 'Tone 5', price: '£429', x: 292, width: 268, height: 356},
]

export const speakerMarkup = `
<span class="shadow"></span>
<span class="body">
  <span class="grille"><i></i><i></i></span>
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
    radial-gradient(ellipse 60% 62% at calc(50% + var(--light) * 34%) 30%, color-mix(in oklab, var(--finish) 24%, #fff), transparent 75%),
    color-mix(in oklab, var(--finish) 52%, #dcd9d4);
}
.floor {
  position: absolute;
  inset: 0;
  background: linear-gradient(transparent var(--horizon, 50%), color-mix(in oklab, var(--finish) 62%, #b9b5ae) calc(var(--horizon, 50%) + 26%));
  opacity: 0.75;
}
.site {
  position: absolute;
  inset: 0;
  padding: clamp(12px, 3.4cqh, 34px) clamp(18px, 3cqw, 48px);
  color: color-mix(in oklab, var(--finish) 22%, #0d0c0b);
  pointer-events: none;
}
.site h2 { margin: 0; font-weight: 600; font-size: clamp(20px, 3.6cqw, 58px); line-height: 1; letter-spacing: -0.045em; }
.site p { margin: 0.5em 0 0; max-width: 26ch; font: 400 clamp(12px, 1.4cqw, 19px)/1.35 var(--pg-font); letter-spacing: -0.01em; }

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
  transform: translateX(var(--x)) scale(var(--scale));
  transform-origin: 50% 100%;
}
.speaker > * { position: absolute; pointer-events: none; }
.shadow {
  left: calc(-8% - var(--light) * 26%);
  right: calc(-8% + var(--light) * 26%);
  bottom: -20px;
  height: 44px;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(20, 12, 8, 0.62), rgba(20, 12, 8, 0));
  opacity: calc(1 - var(--lift) / 130);
  filter: blur(calc(3px + var(--lift) * 0.12px));
}
.body {
  inset: calc(var(--w) * 0.11) 0 0;
  overflow: hidden;
  border-radius: 0 0 calc(var(--w) * 0.5) calc(var(--w) * 0.5) / 0 0 calc(var(--w) * 0.12) calc(var(--w) * 0.12);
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
  background: color-mix(in oklab, var(--finish) 16%, #000);
  mask: var(--holes) 0 0 / 100% 100%;
}
.grille i + i { mask-image: var(--wide-holes); opacity: calc(var(--volume) * 1.2); }
/* The turn of the cylinder, lit from wherever the light is. */
.shade {
  background: linear-gradient(90deg,
    rgba(0, 0, 0, calc(0.52 + var(--light) * 0.3)) 0%,
    rgba(0, 0, 0, 0.02) calc(38% + var(--light) * 24%),
    rgba(0, 0, 0, 0.02) calc(56% + var(--light) * 24%),
    rgba(0, 0, 0, calc(0.52 - var(--light) * 0.3)) 100%);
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
  border: 1.5px solid #fff;
  opacity: calc(0.25 + var(--volume) * 0.7);
}
.led {
  left: 50%;
  bottom: calc(5% + var(--lift) * 1px);
  width: 5px;
  height: 5px;
  margin-left: -2.5px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 calc(4px + var(--volume) * 12px) 1px #fff;
  opacity: calc(0.35 + var(--volume) * 0.65);
}
.tag {
  position: absolute;
  left: 50%;
  bottom: 0;
  display: flex;
  gap: 8px;
  color: color-mix(in oklab, var(--finish) 22%, #0d0c0b);
  font: 500 14px/18px var(--pg-font);
  transform: translateX(calc(var(--x) - 50%));
}
.tag span { opacity: 0.6; }
.speaker[data-selected] .body, .speaker[data-selected] .top { outline: 2px solid #fff; outline-offset: 3px; }
.speaker:focus-visible { outline: 2px solid #111; outline-offset: 8px; border-radius: 12px; }
`
