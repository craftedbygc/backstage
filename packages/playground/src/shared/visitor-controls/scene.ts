export const markup = `
<h2 class="name"></h2>
<section class="panel" aria-label="Your flower">
  <div class="rows"></div>
  <footer>
    <button class="surprise">Surprise me</button>
    <button class="share">Copy link</button>
    <button class="start-over">Start over</button>
  </footer>
</section>
`

/** The panel looks like the page, not like Studio: every rule is in here. */
export const css = `
.pg-page { background: var(--ground); }
.name {
  position: absolute;
  left: clamp(18px, 4cqw, 64px);
  bottom: clamp(14px, 4cqh, 48px);
  margin: 0;
  max-width: 62cqw;
  overflow-wrap: anywhere;
  font-size: calc(min(13cqw, 26cqh) * var(--size, 1));
  mix-blend-mode: plus-lighter;
}
.panel {
  position: absolute;
  right: clamp(18px, 4cqw, 64px);
  top: 50%;
  translate: 0 -50%;
  width: clamp(276px, 27cqw, 310px);
  max-height: calc(100cqh - 24px);
  overflow-y: auto;
  scrollbar-width: none;
  color: #fff;
  font: 400 13px/18px var(--pg-font);
}
.row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 24px max(56%, 164px);
  align-items: center;
  gap: 6px;
  min-height: 38px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.16);
}
.row > :last-child { justify-self: end; }
.undo {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: rgba(255, 255, 255, 0.7);
  cursor: pointer;
}
.undo:hover { background: rgba(255, 255, 255, 0.14); color: #fff; }

.panel input { margin: 0; font: inherit; color: inherit; }
.panel input[type='text'] {
  width: 100%;
  height: 30px;
  padding: 0;
  border: 0;
  background: none;
  text-align: right;
  font-weight: 500;
}
.panel input[type='range'] {
  appearance: none;
  width: 100%;
  height: 30px;
  background:
    linear-gradient(90deg, var(--petal) calc(var(--fill, 0) * 100%), rgba(255, 255, 255, 0.28) 0)
    center / 100% 2px no-repeat;
  cursor: grab;
}
.panel input[type='range']:active { cursor: grabbing; }
.panel input[type='range']::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border: 0;
  border-radius: 50%;
  background: #fff;
}
.panel input[type='range']::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border: 0;
  border-radius: 50%;
  background: #fff;
}
.panel input[type='color'] {
  appearance: none;
  width: 44px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 99px;
  overflow: hidden;
  background: none;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.4);
  cursor: pointer;
}
.panel input[type='color']::-webkit-color-swatch-wrapper { padding: 0; }
.panel input[type='color']::-webkit-color-swatch { border: 0; }
.panel input[type='color']::-moz-color-swatch { border: 0; }
.panel input[type='checkbox'] {
  appearance: none;
  position: relative;
  width: 44px;
  height: 22px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.24);
  cursor: pointer;
}
.panel input[type='checkbox']::after {
  content: '';
  position: absolute;
  inset: 3px auto 3px 3px;
  width: 16px;
  border-radius: 50%;
  background: #fff;
  transition: translate 140ms;
}
.panel input[type='checkbox']:checked { background: var(--petal); }
.panel input[type='checkbox']:checked::after { translate: 22px 0; }

.choice { display: flex; gap: 12px; }
.choice label {
  position: relative;
  color: rgba(255, 255, 255, 0.62);
  cursor: pointer;
}
.choice label:hover { color: #fff; }
.choice label:has(:checked) {
  color: #fff;
  box-shadow: 0 2px 0 var(--petal);
}
.choice input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }

.panel footer { display: flex; gap: 14px; align-items: center; padding: 14px 0 2px; }
.panel footer button {
  padding: 0;
  border: 0;
  background: none;
  color: rgba(255, 255, 255, 0.78);
  font: 500 13px/18px var(--pg-font);
  white-space: nowrap;
  cursor: pointer;
}
.panel footer button:hover { color: #fff; }
.panel footer .surprise {
  margin-right: auto;
  height: 32px;
  padding: 0 14px;
  border-radius: 99px;
  background: #fff;
  color: #111;
}
.panel footer .surprise:hover { color: #111; background: var(--petal); }
.panel :is(input, button):focus-visible,
.choice label:has(:focus-visible) {
  outline: 2px solid #fff;
  outline-offset: 3px;
}

/* Too narrow for both: the flower keeps the top, and the panel takes the rest. */
@container stage (max-width: 640px) {
  .panel {
    top: auto;
    bottom: 12px;
    left: 18px;
    right: 18px;
    translate: none;
    width: auto;
    max-height: 56cqh;
  }
  .name { top: 14px; bottom: auto; max-width: none; font-size: calc(min(15cqw, 12cqh) * var(--size, 1)); }
}
/* Docked with the sequencer open, or a phone on its side. */
@container stage (max-height: 470px) {
  .row { min-height: 31px; }
  .panel footer { padding-top: 9px; }
}
`
