import geist from '../../../../backstage/studio/src/styles/fonts/Geist-Variable.woff2?url'
import geistMono from '../../../../backstage/studio/src/styles/fonts/GeistMono-Variable.woff2?url'
import {paletteCss} from './palette'

/**
 * Styles shared by the index page and every demo. Strings rather than `.css`
 * files keep the playground build free of CSS assets (the build check that
 * Studio's CSS stays in its shadow root looks for none).
 */
export const kitCss = `
@font-face {
  font-family: 'Geist';
  src: url(${geist}) format('woff2');
  font-weight: 100 900;
  font-display: swap;
}
@font-face {
  font-family: 'Geist Mono';
  src: url(${geistMono}) format('woff2');
  font-weight: 100 900;
  font-display: swap;
}
${paletteCss}
* {
  scrollbar-width: thin;
  scrollbar-color: #3a3a3f transparent;
}
html, body {
  margin: 0;
  height: 100%;
  background: var(--pg-tray);
  color: var(--pg-text);
  font: 400 13px/20px var(--pg-font);
  -webkit-font-smoothing: antialiased;
}
.pg-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--pg-r);
  background: var(--pg-control);
  box-shadow: var(--pg-edge);
  color: var(--pg-text);
  font: 500 12px/16px var(--pg-font);
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: background 140ms;
}
.pg-btn:hover {
  background: var(--pg-control-hover);
}
.pg-btn[data-primary] {
  background: var(--pg-accent);
  color: var(--pg-accent-ink);
}
.pg-btn[data-primary]:hover {
  background: #f3e9dc;
}
.pg-btn[aria-pressed='true'] {
  background: rgba(234, 221, 205, 0.13);
  color: var(--pg-accent);
}
.pg-btn[hidden] { display: none; }
.pg-btn:disabled {
  opacity: 0.4;
  pointer-events: none;
}
:is(.pg-btn, .pg-shell a, .pg-focus):focus-visible {
  outline: 2px solid var(--pg-accent);
  outline-offset: 2px;
}
.pg-card {
  border-radius: var(--pg-r-pane);
  background: var(--pg-panel);
  box-shadow: var(--pg-edge), 0 8px 24px rgba(0, 0, 0, 0.35);
}
.pg-code, .pg-shell code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--pg-control);
  color: var(--pg-text);
  font: 400 11.5px/16px var(--pg-mono);
}
.pg-label {
  color: var(--pg-text-3);
  font: 500 11px/16px var(--pg-font);
}
`

const shellCss = `
.pg-shell {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.pg-page {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.pg-page canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
/* The part of the page Studio's floating panels leave free, above the caption.
   The shell sets the --pg-top, -right, -bottom and -left insets on :root. */
/* These lie over the page: only what is in them takes the pointer. */
:is(.pg-stage, .pg-breakout) { pointer-events: none; }
:is(.pg-stage, .pg-breakout) > * { pointer-events: auto; }
.pg-stage {
  position: absolute;
  inset: var(--pg-top, 0px) var(--pg-right, 0px) calc(var(--pg-bottom, 0px) + var(--pg-caption, 72px)) var(--pg-left, 0px);
  container: stage / size;
}
/* Like the stage, but it reaches under the panels by --pg-breakout. */
.pg-breakout {
  --in: calc(1 - var(--pg-breakout, 0.5));
  position: absolute;
  inset:
    calc(var(--pg-top, 0px) * var(--in))
    calc(var(--pg-right, 0px) * var(--in))
    calc((var(--pg-bottom, 0px) + var(--pg-caption, 72px)) * var(--in))
    calc(var(--pg-left, 0px) * var(--in));
  container: breakout / size;
}
.pg-frame {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%) scale(var(--pg-scale, 1));
}
.pg-caption {
  position: absolute;
  left: calc(var(--pg-left, 0px) + 10px);
  right: calc(var(--pg-right, 0px) + 10px);
  bottom: calc(var(--pg-bottom, 0px) + 10px);
  z-index: 5;
  container: pg-caption / inline-size;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 52px;
  max-width: 1080px;
  margin: 0 auto;
  padding: 7px 10px 7px 6px;
  box-sizing: border-box;
  border-radius: var(--pg-r-pane);
  background: var(--pg-panel);
  box-shadow: var(--pg-edge), 0 8px 24px rgba(0, 0, 0, 0.35);
  color: var(--pg-text);
}
.pg-shell[data-ready] :is(.pg-stage, .pg-breakout, .pg-caption) {
  transition: inset 260ms cubic-bezier(0.2, 0, 0, 1);
}
.pg-back {
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: var(--pg-r);
  color: var(--pg-text-2);
}
.pg-back:hover {
  background: var(--pg-control);
  color: var(--pg-text);
}
.pg-caption-text {
  flex: 1;
  min-width: 0;
}
.pg-caption h1 {
  margin: 0;
  font: 600 13px/18px var(--pg-font);
}
.pg-caption p {
  margin: 0;
  color: var(--pg-text-2);
  font: 400 12px/17px var(--pg-font);
  text-wrap: pretty;
}
.pg-caption strong {
  color: var(--pg-text);
  font-weight: 500;
}
.pg-caption a {
  color: var(--pg-text);
  text-underline-offset: 2px;
}
.pg-actions {
  display: flex;
  flex: none;
  gap: 6px;
  margin-left: 14px;
}
/* Its own width, not the window's: docked panels can leave little of a wide one. */
@container pg-caption (max-width: 560px) {
  .pg-caption-text p { display: none; }
}
@container pg-caption (max-width: 480px) {
  .pg-caption-text { display: none; }
  .pg-actions { flex: 1; min-width: 0; margin: 0; overflow-x: auto; scrollbar-width: none; }
  .pg-btn { flex: none; }
  .pg-btn:first-child { margin-left: auto; }
}
/* In a docs page, which has its own caption. */
.pg-shell[data-embed] { --pg-caption: 0px; }
.pg-shell[data-embed] .pg-caption { display: none; }
@media (prefers-reduced-motion: reduce) {
  .pg-shell[data-ready] :is(.pg-stage, .pg-breakout, .pg-caption) { transition: none; }
}
`

/** Adds a `<style>` to the page. */
export function addCss(css: string): void {
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
}

export const demoCss = kitCss + shellCss
