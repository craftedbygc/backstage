import {colorCss} from './theme'

const undoIcon =
  '<path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M3 6.5l3-3M3 6.5l3 3"/>'
const chevronIcon = '<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>'
const svg = (path: string) =>
  `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`

export const icons = {
  undo: svg(undoIcon),
  chevron: svg(chevronIcon),
  drag: svg('<path d="M5.5 5 2.5 8l3 3M10.5 5l3 3-3 3"/>'),
}

const css = `
${colorCss}
:host {
  --_radius: var(--controls-radius, 8px);
  --_row: var(--controls-row-height, 36px);
  --_time: calc(140ms * var(--controls-duration-scale, 1));
  --_line: color-mix(in oklab, var(--_text) 12%, transparent);
  --_dim: color-mix(in oklab, var(--_text) 72%, transparent);
  display: block;
  color: var(--_text);
  font-family: var(--controls-font, inherit);
  font-size: var(--controls-text-size, 13px);
  font-weight: 450;
  line-height: 1.35;
  text-align: start;
  -webkit-tap-highlight-color: transparent;
}
@media (prefers-reduced-motion: reduce) {
  :host { --_time: 0ms; }
}
:host([hidden]) { display: none; }
*, ::before, ::after { box-sizing: border-box; }
button, input, select {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
}
button, select { cursor: pointer; }
@media (pointer: coarse) {
  :host {
    --_row: var(--controls-row-height, 44px);
    font-size: var(--controls-text-size, 15px);
  }
  /* iOS zooms in on a field with smaller text. */
  input { font-size: max(16px, 1em); }
}
:focus { outline: none; }

/* A control: its label at the start, its value at the end. */
.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--_row);
  padding: 0 10px;
  border-radius: var(--_radius);
  background: var(--_control);
  user-select: none;
  -webkit-user-select: none;
}
.row:has(.cover:hover) { background: color-mix(in oklab, var(--_text) 4%, var(--_control)); }
.row:has(.cover:focus-visible), .text:focus-within, .number:focus-within,
.area:focus-visible, .strip:focus-visible, .options label:has(:focus-visible),
button:focus-visible {
  outline: 2px solid var(--_accent);
  outline-offset: 1px;
}
.label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-inline-end: auto;
}
.value { color: var(--_dim); }
.row > *, .number > * { position: relative; }
/* What takes the pointer and the keys lies over the row, unseen. The rest is
   for the eye. */
.row > .label, .row > .value { pointer-events: none; }
.row > .cover {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}
.reset {
  z-index: 1;
  flex: none;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: calc(var(--_radius) * 0.75);
  color: var(--_dim);
}
.reset:hover { background: var(--_line); color: var(--_text); }
.reset:not([data-shown]) { visibility: hidden; }

/* The reset button is last for the keyboard, and before the value for the eye. */
.reset { order: 1; }
.value, .switch, .options, .chevron, .swatch, .text input, .number input { order: 2; }
.unit { order: 3; }

/* Numbers: a slider with the label in it, and a field to type in. */
.numbers { display: flex; gap: 2px; }
.numbers > .row {
  flex: 1;
  min-width: 0;
  overflow: clip;
  border-start-end-radius: 2px;
  border-end-end-radius: 2px;
}
.numbers > .row:has(.cover:focus-visible) { z-index: 1; }
.fill {
  position: absolute !important;
  inset-block: 0;
  inset-inline-start: 0;
  width: calc(var(--_fill, 0) * 100%);
  background: color-mix(in oklab, var(--_accent) 26%, transparent);
  border-inline-end: 2px solid var(--_accent);
  pointer-events: none;
}
.row > .grip { cursor: ew-resize; touch-action: pan-y; }
.number {
  display: flex;
  align-items: center;
  padding: 0 10px 0 4px;
  border-radius: 2px;
  border-start-end-radius: var(--_radius);
  border-end-end-radius: var(--_radius);
  background: var(--_control);
  font-family: var(--controls-number-font, inherit);
  font-variant-numeric: tabular-nums;
  cursor: text;
}
.number input { width: calc(var(--_chars) * 1ch + 2px); text-align: end; }

/* Text */
.text { cursor: text; }
.text .label { pointer-events: auto; margin: 0; flex: none; max-width: 50%; cursor: inherit; }
.text input {
  flex: 1;
  min-width: 0;
  height: var(--_row);
  text-align: end;
  text-overflow: ellipsis;
  user-select: text;
  -webkit-user-select: text;
}

/* On or off */
.switch {
  flex: none;
  width: 32px;
  height: 18px;
  padding: 3px;
  border-radius: 9px;
  background: color-mix(in oklab, var(--_text) 26%, var(--_control));
  pointer-events: none;
  transition: background var(--_time);
}
.switch::before {
  content: '';
  display: block;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--_panel);
  transition: margin var(--_time);
}
:checked ~ .switch { background: var(--_accent); }
:checked ~ .switch::before { margin-inline-start: 14px; }

/* One of a few */
.choice { flex-wrap: wrap; padding-inline-end: 4px; }
.options {
  flex: 0 1 auto;
  display: flex;
  min-width: 0;
  margin-block: 4px;
  padding: 2px;
  border-radius: calc(var(--_radius) * 0.75);
  background: var(--_field);
}
.options label {
  position: relative;
  flex: 1;
  padding: calc((var(--_row) - 12px - 1.35em) / 2) 9px;
  border-radius: calc(var(--_radius) * 0.75 - 2px);
  color: var(--_dim);
  text-align: center;
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--_time), color var(--_time);
}
.options label:hover { color: var(--_text); }
.options label:has(:checked) {
  background: color-mix(in oklab, var(--_text) 14%, var(--_control));
  color: var(--_text);
}
.options input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
.chevron, .drag { display: grid; pointer-events: none; color: var(--_dim); transition: rotate var(--_time); }
.menu .value { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
option { color: CanvasText; background: Canvas; }

/* Colour */
.swatch {
  flex: none;
  width: 32px;
  height: 18px;
  border-radius: calc(var(--_radius) * 0.6);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--_text) 24%, transparent);
  pointer-events: none;
}
.swatch, .alpha, .stops {
  --_checks: repeating-conic-gradient(#999 0 25%, #fff 0 50%) 0 0 / 8px 8px;
}
.swatch { background: linear-gradient(var(--_color) 0 0), var(--_checks); }
.hex { font-family: var(--controls-number-font, inherit); font-variant-numeric: tabular-nums; }
.picker { display: grid; gap: 10px; padding: 8px 0 10px; }
.picker[hidden] { display: none; }
.area {
  position: relative;
  height: 132px;
  border-radius: var(--_radius);
  background:
    linear-gradient(to top, #000, transparent),
    linear-gradient(to right, #fff, transparent),
    var(--_hue);
  cursor: crosshair;
  touch-action: none;
}
.thumb {
  position: absolute;
  width: 16px;
  height: 16px;
  margin: -8px;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35), inset 0 0 0 1px rgb(0 0 0 / 0.35);
  background: var(--_opaque);
  pointer-events: none;
}

/* Gradient */
.wide { width: 72px; }
.wide, .stops { background: var(--_color), var(--_checks); }
.gradient { display: grid; gap: 10px; padding: 8px 0 10px; }
.gradient[hidden] { display: none; }
.gradient .picker { padding: 0; }
.stops {
  position: relative;
  height: 28px;
  margin-inline: 8px;
  border-radius: calc(var(--_radius) * 0.6);
  cursor: copy;
  touch-action: none;
}
.stop {
  position: absolute;
  top: 50%;
  width: 16px;
  height: 16px;
  margin: -8px;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35), inset 0 0 0 1px rgb(0 0 0 / 0.35);
  background: linear-gradient(var(--_color) 0 0), #888;
  cursor: ew-resize;
}
/* Easier to press than it looks. */
.stop::before { content: ''; position: absolute; inset: -8px -4px; }
.stop[data-selected] { z-index: 1; scale: 1.3; }
.stop:focus-visible { outline: 2px solid var(--_accent); outline-offset: 1px; }
.actions { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.action { min-height: calc(var(--_row) - 6px); border-radius: var(--_radius); background: var(--_control); }
.action:hover { background: color-mix(in oklab, var(--_text) 14%, var(--_control)); }
.action:disabled { opacity: 0.4; pointer-events: none; }

.strip {
  appearance: none;
  display: block;
  width: 100%;
  height: 16px;
  border-radius: 8px;
  cursor: ew-resize;
  touch-action: none;
}
.hue { background: linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
.alpha { background: linear-gradient(90deg, transparent, var(--_opaque)), var(--_checks); }
:host(:dir(rtl)) .strip { direction: ltr; }
.strip::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35), inset 0 0 0 1px rgb(0 0 0 / 0.35);
}
.strip::-moz-range-thumb {
  box-sizing: border-box;
  width: 16px;
  height: 16px;
  border: 2px solid #fff;
  border-radius: 50%;
  background: none;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35), inset 0 0 0 1px rgb(0 0 0 / 0.35);
}

/* The panel */
:host(bs-panel) {
  display: flex;
  flex-direction: column;
  width: 280px;
  max-width: 100%;
  overflow: hidden;
  border-radius: calc(var(--_radius) * 1.5);
  background: var(--_panel);
  box-shadow: inset 0 0 0 1px var(--_line);
}
header { flex: none; display: flex; align-items: center; min-height: calc(var(--_row) + 8px); padding-inline-end: 8px; }
.heading {
  flex: 1;
  align-self: stretch;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding-inline: 14px 8px;
  border-radius: calc(var(--_radius) * 1.5);
  font-weight: 600;
  text-align: start;
}
.heading:focus-visible { outline-offset: -3px; }
.heading[aria-expanded='false'] .chevron { rotate: -90deg; }
.reset-all { padding: 4px 8px; border-radius: calc(var(--_radius) * 0.75); color: var(--_dim); }
.reset-all:hover { background: var(--_control); color: var(--_text); }
.reset-all:not([data-shown]) { visibility: hidden; }
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 4px;
  padding: 8px;
  overflow: hidden auto;
  overscroll-behavior: contain;
  /* A page's own is inherited, and would turn off the styles below. */
  scrollbar-color: auto;
}
/* The scrollbar goes in the padding, so the rows stay where they are. */
@media (hover: hover) and (pointer: fine) {
  @supports selector(::-webkit-scrollbar) {
    .body { overflow-y: scroll; padding-inline-end: 0; }
    .body::-webkit-scrollbar { width: 8px; }
    .body::-webkit-scrollbar-thumb {
      border: 2px solid transparent;
      border-radius: 4px;
      background: var(--_line) padding-box;
    }
  }
  @supports not selector(::-webkit-scrollbar) {
    .body { scrollbar-width: thin; scrollbar-color: var(--_line) transparent; }
  }
}
header + .body { padding-top: 0; }
.body[hidden] { display: none; }
.group { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; }
.group-heading { padding: 12px 10px 4px; color: var(--_dim); }
.group:first-child .group-heading { padding-top: 4px; }
.body > slot { display: flex; flex-wrap: wrap; gap: 4px; }
.group + slot { padding-top: 4px; }
::slotted(button) {
  flex: 1;
  min-height: var(--_row);
  padding: 0 12px;
  border: 0;
  border-radius: var(--_radius);
  background: var(--_control);
  color: inherit;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
::slotted(button:hover) { background: color-mix(in oklab, var(--_text) 14%, var(--_control)); }
::slotted(button:focus-visible) { outline: 2px solid var(--_accent); outline-offset: 1px; }

@media (forced-colors: active) {
  .row, .number, .options, .swatch, .switch { border: 1px solid; }
  .fill { background: Highlight; opacity: 0.4; }
  :checked ~ .switch, .options label:has(:checked) { background: Highlight; forced-color-adjust: none; }
  .swatch, .area, .strip, .stops { forced-color-adjust: none; }
}
`

let sheet: CSSStyleSheet | undefined

/** Adds the styles to an element's shadow root. */
export function addStyles(root: ShadowRoot): void {
  if ('adoptedStyleSheets' in root) {
    if (!sheet) {
      sheet = new CSSStyleSheet()
      sheet.replaceSync(css)
    }
    root.adoptedStyleSheets = [sheet]
  } else {
    const style = document.createElement('style')
    style.textContent = css
    ;(root as ShadowRoot).append(style)
  }
}
