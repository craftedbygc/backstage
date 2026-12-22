export const SLICES = 12
export const ECHOES = [-3, -2, -1, 1, 2, 3]

export const backdrop = `
<div class="panel"></div>
<div class="flash"></div>
`

export const css = `
.pg-shell { background: #060607; }
.panel {
  position: absolute;
  inset: 0;
  background: var(--panel);
  clip-path: inset(calc((1 - var(--cover)) * 100%) 0 0 0);
}
.flash { position: absolute; inset: 0; background: #fff; opacity: var(--flash); }

/* White, blended by difference: white on black, and the panel's exact opposite
   where the panel covers it. */
.word { position: absolute; inset: 0; mix-blend-mode: difference; color: #fff; }
.pg-page { isolation: isolate; }
.pg-breakout { mix-blend-mode: difference; }
.word > * {
  position: absolute;
  left: 50%;
  top: 50%;
  display: flex;
  width: max-content;
  font-size: 212px;
  line-height: 0.74;
  height: 0.74em;
  margin-top: -0.37em;
  letter-spacing: calc(var(--tracking) * 1em);
  white-space: nowrap;
  will-change: transform;
}
.letter { display: block; font-variation-settings: 'wght' var(--w, 500); }

.credits {
  position: absolute;
  inset: auto clamp(16px, 3cqw, 48px) clamp(6px, 1.6cqh, 16px);
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  color: var(--credits);
  font: 500 clamp(13px, 1.7cqw, 22px)/1.2 var(--pg-font);
  letter-spacing: -0.02em;
  opacity: var(--credits-opacity);
}
.credits .counter { font: 400 0.8em/1.2 var(--pg-mono); font-variant-numeric: tabular-nums; }
`
