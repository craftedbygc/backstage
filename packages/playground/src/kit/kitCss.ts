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
/* The part of the page Studio's floating panels leave free. The shell sets the
   --pg-top, -right, -bottom and -left insets on the root element. */
.pg-area {
  position: absolute;
  inset: var(--pg-top, 0) var(--pg-right, 0) var(--pg-bottom, 0) var(--pg-left, 0);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px;
  box-sizing: border-box;
  pointer-events: none;
  transition: inset 180ms cubic-bezier(0.2, 0, 0, 1);
}
.pg-caption {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  position: relative;
  z-index: 2;
}
.pg-caption h1 {
  margin: 0;
  font: 600 14px/20px var(--pg-font);
}
.pg-caption p {
  max-width: 62ch;
  margin: 2px 0 0;
  color: var(--pg-text-2);
  font: 400 12px/18px var(--pg-font);
}
.pg-shell[data-canvas] .pg-caption :is(h1, p) {
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.7);
}
.pg-caption a {
  color: inherit;
  pointer-events: auto;
}
.pg-caption h1 a {
  color: var(--pg-text-2);
  font-weight: 500;
  text-decoration: none;
}
.pg-caption h1 a:hover {
  color: var(--pg-text);
}
.pg-caption h1 a::after {
  content: '/';
  margin: 0 6px;
  color: var(--pg-text-3);
}
.pg-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  pointer-events: auto;
}
.pg-actions:empty {
  display: none;
}
.pg-stage {
  position: relative;
  flex: 1;
  min-height: 0;
}
.pg-frame {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%) scale(var(--pg-scale, 1));
  pointer-events: auto;
}
.pg-canvas {
  position: absolute;
  inset: 0;
}
@media (prefers-reduced-motion: reduce) {
  .pg-area { transition: none; }
}
`

/** Adds a `<style>` to the page. */
export function addCss(css: string): void {
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
}

export const demoCss = kitCss + shellCss
