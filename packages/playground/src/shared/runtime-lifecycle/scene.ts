export type SheetId = 'Mercury' | 'Ember'

type Droplet = {
  x: number
  y: number
  z: number
  size: number
  color: {r: number; g: number; b: number; a: number}
  glow: number
}

const silver = {r: 0.86, g: 0.9, b: 0.97, a: 1}
const steel = {r: 0.5, g: 0.6, b: 0.78, a: 1}
const orange = {r: 1, g: 0.23, b: 0.035, a: 1}
const red = {r: 0.95, g: 0.07, b: 0.05, a: 1}

/** Where every droplet starts. The loops are in state.json. */
export const droplets: Record<SheetId, Record<string, Droplet>> = {
  Mercury: {
    Body: {x: -1.35, y: 0.1, z: 0, size: 0.78, color: silver, glow: 0},
    Arc: {x: -2.35, y: 0.55, z: -0.2, size: 0.4, color: silver, glow: 0},
    Swell: {x: -0.4, y: -0.3, z: 0.2, size: 0.48, color: steel, glow: 0},
    Bead: {x: -1.9, y: -0.75, z: 0.5, size: 0.24, color: silver, glow: 0},
  },
  Ember: {
    Core: {x: 1.4, y: 0.05, z: 0, size: 0.72, color: orange, glow: 1},
    Flare: {x: 2.3, y: 0.6, z: -0.2, size: 0.38, color: red, glow: 0.8},
    Slag: {x: 0.55, y: 0.4, z: 0.1, size: 0.4, color: orange, glow: 0.7},
    Spark: {x: 2.1, y: -0.7, z: 0.5, size: 0.2, color: orange, glow: 1.2},
  },
}

export const markup = `
<ol class="calls" aria-live="polite" aria-label="Calls"></ol>
<div class="sheets"></div>
`

export const css = `
.pg-shell { background: #08080b; }
.pg-page > canvas { cursor: pointer; }
.calls {
  position: absolute;
  left: 20px;
  top: 16px;
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
  color: #dfe3ec;
  font: 400 12px/19px var(--pg-mono);
}
.calls li { animation: call-in 260ms cubic-bezier(0.2, 0, 0, 1); }
.calls li:nth-last-child(2) { opacity: 0.62; }
.calls li:nth-last-child(3) { opacity: 0.4; }
.calls li:nth-last-child(n + 4) { opacity: 0.24; }
@keyframes call-in { from { opacity: 0; transform: translateY(8px); } }
.calls, .sheets { pointer-events: none !important; }
.sheets {
  position: absolute;
  inset: auto 20px 14px;
  display: flex;
  justify-content: space-between;
  gap: 16px;
}
.sheet { display: grid; gap: 8px; pointer-events: auto; }
.sheet:last-child { justify-items: end; }
.sheet h2 {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font: 500 clamp(18px, 6cqh, 34px)/1.1 var(--pg-font);
  letter-spacing: -0.04em;
  transition: opacity 200ms;
}
.sheet:not([data-loaded]) h2 span { opacity: 0.35; }
.sheet:last-child h2 { flex-direction: row-reverse; }
.drops { display: flex; gap: 6px; }
.drops button {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 11px 0 9px;
  border: 1px solid rgba(223, 227, 236, 0.16);
  border-radius: 99px;
  background: rgba(12, 12, 16, 0.6);
  color: rgba(223, 227, 236, 0.55);
  font: 500 12px/1 var(--pg-font);
  cursor: pointer;
  transition: color 160ms, border-color 160ms;
}
.drops button::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid currentColor;
}
.drops button[aria-pressed='true'] { color: #f4f6fb; border-color: rgba(223, 227, 236, 0.34); }
.drops button[aria-pressed='true']::before { border-color: transparent; background: var(--drop); }
@container stage (width < 720px) and (orientation: portrait) {
  .sheets { flex-direction: column; }
  .sheet:last-child { justify-items: start; }
  .sheet:last-child h2 { flex-direction: row; }
}
/* No room for both rows of names next to docked panels: dots only. */
@container stage (width < 720px) and (orientation: landscape) {
  .drops button { gap: 0; padding: 0 9px; font-size: 0; }
}
@media (prefers-reduced-motion: reduce) { .calls li { animation: none; } }
`
