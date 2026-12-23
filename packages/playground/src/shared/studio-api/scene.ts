/** Drawn in a 100-unit square, in the tile's `ink` on its `ground`. */
export const shapes = {
  quarter: '<path d="M0 0h100A100 100 0 0 1 0 100Z"/>',
  arcs: [100, 60, 20]
    .map(
      (r) =>
        `<path d="M${r} 0A${r} ${r} 0 0 1 0 ${r}V${r - 20}${
          r > 20 ? `A${r - 20} ${r - 20} 0 0 0 ${r - 20} 0` : 'H0'
        }Z"/>`,
    )
    .join(''),
  stripes: [0, 40, 80].map((y) => `<path d="M0 ${y}h100v20H0Z"/>`).join(''),
  half: '<path d="M0 0h100a50 50 0 0 1-100 0Z"/><path d="M0 50h100a50 50 0 0 1-100 0Z"/>',
  dot: '<circle cx="50" cy="50" r="50"/>',
  ring: '<path fill-rule="evenodd" d="M50 0a50 50 0 1 1 0 100A50 50 0 0 1 50 0Zm0 27a23 23 0 1 0 0 46 23 23 0 0 0 0-46Z"/>',
  wedge: '<path d="M0 0 100 100H0Z"/>',
  leaf: '<path d="M0 0a100 100 0 0 1 100 100A100 100 0 0 1 0 0Z"/>',
  bow: '<path d="M0 0 50 50 0 100ZM100 0 50 50 100 100Z"/>',
  steps: '<path d="M0 0h25v25h25v25h25v25h25v25H0Z"/>',
  petals:
    '<path d="M0 0a50 50 0 0 1 50 50A50 50 0 0 1 0 0ZM100 0a50 50 0 0 1-50 50 50 50 0 0 1 50-50ZM0 100a50 50 0 0 1 50-50A50 50 0 0 1 0 100ZM100 100a50 50 0 0 1-50-50 50 50 0 0 1 50 50Z"/>',
  dots: [16.67, 50, 83.33]
    .flatMap((x) =>
      [16.67, 50, 83.33].map((y) => `<circle cx="${x}" cy="${y}" r="11"/>`),
    )
    .join(''),
}

export type Shape = keyof typeof shapes
export const shapeNames = Object.keys(shapes) as Shape[]

/** Named as on a chessboard. Two tiles cover four cells each. */
const large = ['C2', 'F3']
const covered = ['D2', 'C3', 'D3', 'G3', 'F4', 'G4']
export const layout = [1, 2, 3, 4].flatMap((row) =>
  Array.from('ABCDEFG', (letter, i) => {
    const name = `${letter}${row}`
    return {name, column: i + 1, row, size: large.includes(name) ? 2 : 1}
  }).filter(({name}) => !covered.includes(name)),
)

/** Each shuffle takes one set, so a composition never uses every colour. */
export const inks = [
  ['#efe8da', '#141312', '#ff4420', '#ffb4c8'],
  ['#141312', '#f2f0ea', '#d4ff3a', '#6f6b64'],
  ['#0b3d2e', '#f5ecd9', '#ff5a2b', '#ffc02e'],
  ['#f2f0ea', '#1b2cff', '#141312', '#ff4420'],
  ['#ff4420', '#5a0f16', '#ffd9cf', '#141312'],
]

export const tileSvg = (shape: Shape) =>
  `<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${shapes[shape]}</svg>`

export const shuffleIcon =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5h2.2c1 0 1.9.5 2.4 1.3l2.8 4.4c.5.8 1.4 1.3 2.4 1.3H14M2 11.5h2.2c1 0 1.9-.5 2.4-1.3M9.4 5.8c.5-.8 1.4-1.3 2.4-1.3H14M12 2.5l2 2-2 2M12 9.5l2 2-2 2"/></svg>'

export const mapIcon =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="2" y="2" width="12" height="12" rx="2"/><path d="M2 6h12M2 10h12M6 2v12M10 2v12"/></svg>'

export const paletteIcon =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="5.5" r="3.2"/><circle cx="5.5" cy="10" r="3.2"/><circle cx="10.5" cy="10" r="3.2"/></svg>'

export const resizeIcon =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 3H13v3.5M13 3 9 7M6.5 13H3V9.5M3 13l4-4"/></svg>'

export const css = `
.pg-shell { background: #0a0a0a; }
.tiles {
  position: absolute;
  left: 50%;
  top: 0;
  display: grid;
  width: max(100cqw, calc(100cqh * 7 / 4));
  aspect-ratio: 7 / 4;
  grid-template: repeat(4, 1fr) / repeat(7, 1fr);
  gap: var(--gap, 0px);
  box-sizing: border-box;
  padding: var(--wall-pad, 0px);
  transform: translateX(-50%);
}
.pg-page { container-type: size; }
.cell {
  position: relative;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.tile {
  position: absolute;
  /* Overlap by a hair, or the page shows through the seams. */
  inset: -1px;
  overflow: hidden;
  border-radius: calc(var(--roundness, 0) * 1%);
  background: var(--ground);
  color: var(--ink);
}
/* A little larger than the tile, or its ground shows as a hairline. */
.tile svg { display: block; width: 101%; height: 101%; margin: -0.5%; }
.cell:focus-visible { outline: 0; }
.cell::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}
.cell:hover::after { box-shadow: inset 0 0 0 calc(var(--select-width, 6px) / 2) var(--select, #fff); }
.cell[data-selected]::after, .cell:focus-visible::after {
  box-shadow: inset 0 0 0 var(--select-width, 6px) var(--select, #fff), inset 0 0 0 calc(var(--select-width, 6px) + 2px) var(--wall, #0a0a0a);
}
.pg-stage { pointer-events: none; }
.title {
  position: absolute;
  inset: 6cqh 4cqw auto;
  z-index: 2;
  margin: 0;
  font-size: calc(clamp(32px, 9cqw, 120px) * var(--size, 1));
  text-align: center;
  pointer-events: none;
}
.calls {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 8px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1px;
  max-width: 1080px;
  margin: 0 auto;
  overflow: hidden;
  border-radius: var(--pg-r-pane);
  background: #2c2c30;
  box-shadow: var(--pg-edge), 0 8px 24px rgba(0, 0, 0, 0.35);
  pointer-events: auto;
}
.call {
  display: grid;
  gap: 3px;
  min-width: 0;
  padding: 10px 14px 11px;
  border: 0;
  background: #131315;
  color: #f4f2ee;
  font: 500 13px/17px var(--pg-font);
  text-align: left;
  cursor: pointer;
}
.pg-shell .call code {
  overflow: hidden;
  padding: 0;
  background: none;
  color: #96939c;
  font: 400 10.5px/15px var(--pg-mono);
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.call:hover { background: #f4f2ee; color: #131315; }
.pg-shell .call:hover code { color: #5d5a55; }
.call:active { background: #ff4420; color: #131315; }
.pg-shell .call:active code { color: #131315; }
.call:focus-visible { outline-offset: -3px; }
/* The Shuffler pane. It is outside the shell, inside Studio. */
.shuffler { display: grid; gap: 12px; padding: 14px; }
.sets { display: grid; gap: 4px; }
.set {
  display: flex;
  height: 34px;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 17px;
  background: none;
  cursor: pointer;
}
.set span { flex: 1; transition: flex 0.25s cubic-bezier(0.2, 0.8, 0.2, 1); }
.set:hover span:first-child { flex: 2.6; }
.go {
  padding: 10px;
  border: 0;
  border-radius: 20px;
  background: #ff4420;
  color: #131315;
  font: 600 14px/20px var(--pg-font);
  cursor: pointer;
}
.go:hover { background: #ffb4c8; }
.set:focus-visible, .go:focus-visible { outline: 2px solid #f4f2ee; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .set span { transition: none; } }
@container stage (width < 720px) and (orientation: portrait) {
  .calls { grid-template-columns: repeat(2, 1fr); }
}
/* Leaves the pattern visible between docked panels. */
@container stage (width < 720px) and (orientation: landscape) {
  .call { align-items: center; padding: 6px 12px; font-size: 12px; line-height: 15px; }
  .pg-shell .call code { display: none; }
}
`
