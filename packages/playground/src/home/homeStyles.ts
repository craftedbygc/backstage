/** Styles of the index page, on top of `kitCss` (which says why it's a string). */
export const homeCss = `
html { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
a:focus-visible, input:focus-visible { outline: 2px solid var(--pg-accent); outline-offset: 2px; }

.bar {
  position: sticky; top: 0; z-index: 2;
  display: grid; grid-template-columns: 1fr auto 1fr; gap: 8px;
  padding: 12px; pointer-events: none;
}
.capsule {
  display: flex; align-items: center; gap: 2px;
  height: 40px; padding: 0 6px; box-sizing: border-box;
  border-radius: var(--pg-r-pane); background: var(--pg-panel);
  box-shadow: var(--pg-edge), 0 8px 24px rgba(0, 0, 0, 0.45);
  pointer-events: auto;
}
.capsule:first-child { justify-self: start; }
.capsule:last-child { grid-column: 3; justify-self: end; }
.capsule a {
  padding: 4px 10px; border-radius: var(--pg-r);
  color: var(--pg-text-2); font: 500 12px/20px var(--pg-font);
  text-decoration: none; white-space: nowrap; transition: background 140ms, color 140ms;
}
.capsule a:hover { background: var(--pg-control); color: var(--pg-text); }
.brand { padding-left: 8px; font: 600 13px/20px var(--pg-font); }
.version { padding: 0 8px; color: var(--pg-text-3); font: 400 11px/16px var(--pg-mono); white-space: nowrap; }

.home { max-width: 1240px; margin: 0 auto; padding: 48px 24px 96px; }
.intro { display: flex; align-items: flex-end; justify-content: space-between; gap: 32px; }
.home h1 { margin: 0; font: 600 44px/48px var(--pg-font); letter-spacing: -0.035em; }
.intro p { max-width: 52ch; margin: 8px 0 0; color: var(--pg-text-2); font-size: 14px; line-height: 21px; }

.search { position: relative; flex: none; width: 260px; }
.search svg { position: absolute; left: 11px; top: 10px; fill: none; stroke: var(--pg-text-3); stroke-width: 1.4; stroke-linecap: round; }
.search input {
  width: 100%; height: 34px; padding: 0 36px 0 32px; box-sizing: border-box;
  border: 0; border-radius: var(--pg-r); background: var(--pg-field);
  box-shadow: inset 0 0 0 1px var(--pg-line);
  color: var(--pg-text); font: 400 13px/20px var(--pg-font);
}
.search input::placeholder { color: var(--pg-text-3); }
.search input::-webkit-search-cancel-button { display: none; }
.search kbd {
  position: absolute; right: 8px; top: 8px; width: 18px; height: 18px;
  border-radius: 5px; background: var(--pg-control);
  color: var(--pg-text-3); font: 400 11px/18px var(--pg-mono); text-align: center;
}

.home section { scroll-margin-top: 72px; margin-top: 48px; }
.home h2 { margin: 0 0 14px; font: 600 15px/20px var(--pg-font); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }

/* Larger cards, two in a row. */
@media (min-width: 861px) {
  .grid[data-feature] { grid-template-columns: 1fr 1fr; }
}

.card {
  position: relative; display: flex; flex-direction: column;
  padding: 6px; border-radius: 14px; background: var(--pg-panel);
  box-shadow: var(--pg-edge); transition: background 160ms;
}
.card:hover { background: #1c1c1f; }
.preview { overflow: hidden; border-radius: 9px; background: var(--pg-tray); aspect-ratio: 2; }
.preview img { display: block; width: 100%; height: 100%; object-fit: cover; transition: scale 400ms cubic-bezier(0.2, 0, 0, 1); }
.card:hover .preview img { scale: 1.025; }
@media (prefers-reduced-motion: reduce) { .card:hover .preview img { scale: 1; } }
.card-text { position: relative; padding: 12px 10px; }
.card h3 { margin: 0; padding-right: 48px; font: 600 14px/20px var(--pg-font); }
/* The whole card opens the demo, so its link covers the text and the picture. */
.card > a { position: absolute; inset: 0; z-index: 1; border-radius: inherit; }
.card p { margin: 3px 0 0; color: var(--pg-text-2); font: 400 13px/19px var(--pg-font); text-wrap: pretty; }
.docs {
  position: absolute; right: 0; top: 10px; z-index: 2;
  padding: 2px 8px; border-radius: 6px; color: var(--pg-text-3);
  font: 500 12px/18px var(--pg-font); text-decoration: none;
}
.docs:hover { background: var(--pg-control); color: var(--pg-text); }
.grid[data-compact] .card-text { padding: 8px 10px; }
.grid[data-compact] h3 { padding: 0; }
.none { margin-top: 48px; color: var(--pg-text-2); }

@media (max-width: 860px) {
  .jumps { display: none; }
  .intro { flex-direction: column; align-items: stretch; gap: 20px; }
  .search { width: auto; }
  .home { padding: 28px 16px 64px; }
}
`
